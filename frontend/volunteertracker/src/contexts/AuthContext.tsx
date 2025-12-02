'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

type User = {
  id: string;
  name?: string;
  email?: string;
  role?: string;
};

type AuthContextValue = {
  isAuthenticated: boolean;
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (u: User | null) => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function getCookie(name: string) {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp('(^|; )' + name + '=([^;]*)'));
  return match ? decodeURIComponent(match[2]) : null;
}

export const AuthProvider: React.FC<React.PropsWithChildren<{}>> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [initialChecked, setInitialChecked] = useState<boolean>(false);
  const router = useRouter();

  // On mount, attempt to fetch current session from backend
  useEffect(() => {
    (async () => {
      try {
        const resp = await fetch('/api/auth/session', {
          method: 'GET',
          credentials: 'same-origin',
        });
        if (resp.ok) {
          const data = await resp.json().catch(() => null);
          if (data && data.user) {
            setUser(data.user);
            setIsAuthenticated(true);
          }
        } else {
          // not authenticated
          setUser(null);
          setIsAuthenticated(false);
        }
      } catch (e) {
        console.warn('Session check failed', e);
      } finally {
        setInitialChecked(true);
      }
    })();
  }, []);

  const login = async (email: string, password: string) => {
    const resp = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ email, password }),
    });

    if (!resp.ok) {
      const body = await resp.json().catch(() => ({ message: 'Login failed' }));
      throw new Error(body?.detail ?? body?.error ?? body?.message ?? `Status ${resp.status}`);
    }

    const payload = await resp.json().catch(() => ({}));
    if (payload && payload.user) {
      setUser(payload.user);
      setIsAuthenticated(true);
    } else {
      setIsAuthenticated(true);
      setUser(null);
    }
  };

  const logout = async () => {
    // update UI immediately so logout feels instant
    setUser(null);
    setIsAuthenticated(false);

    try {
      const csrf = getCookie('csrftoken') || getCookie('csrf') || '';
      const resp = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRFToken': csrf } : {}),
        },
        body: JSON.stringify({}), // some backends expect a body for POST logout
      });

      if (!resp.ok) {
        // log server error; UI already cleared
        const txt = await resp.text().catch(() => '');
        console.warn('Logout failed on server', resp.status, txt);
      }
    } catch (e) {
      console.warn('Logout network error', e);
    } finally {
      // Optionally redirect to landing/login page
      try {
        router?.push?.('/'); // adjust path to your login/home page
      } catch {}
    }
  };

  return (
    <AuthContext.Provider value={{ isAuthenticated, user, login, logout, setUser }}>
      {/* Delay rendering children until initial session check completes to avoid flicker */}
      {initialChecked ? children : null}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};