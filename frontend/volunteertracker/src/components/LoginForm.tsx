'use client';

import React, { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';

export default function LoginForm({ onSuccess }: { onSuccess?: () => void }) {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      await login(email.trim(), password);
      setIsLoading(false);
      onSuccess?.();
    } catch (err: any) {
      setIsLoading(false);
      setError(err?.message ?? 'Login failed');
    }
  };

  const goToSignup = () => {
    // Navigate to the signup file route at /signup
    router.push('/signup');
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-8" style={{ background: 'linear-gradient(135deg, #861F41 0%, #E5751F 50%, #861F41 100%)' }}>
      <div className="max-w-md w-full">
        <div className="bg-white p-8 rounded-xl shadow-2xl border-4 border-white">
          <div className="text-center mb-6">
            <div className="text-5xl mb-4">🔐</div>
            <h1 className="text-2xl font-bold mb-2" style={{ color: '#861F41' }}>Sign in</h1>
            <p style={{ color: '#75787b' }}>Please sign in with your email and password</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: '#000000' }}>Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-white"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: '#000000' }}>Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-white"
                placeholder="Your password"
              />
            </div>

            {error && (
              <div className="text-sm text-red-600">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              aria-busy={isLoading}
              className={`w-full text-white py-3 px-4 rounded-lg font-medium transition-transform duration-200 transform focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#861F41] ${
                isLoading
                  ? 'bg-[#a85972] cursor-not-allowed opacity-80'
                  : 'bg-[#861F41] hover:bg-[#6a1933] hover:shadow-lg hover:-translate-y-1'
              }`}
            >
              {isLoading ? 'Signing in...' : 'Sign In'}
            </button>

            {/* Signup routing button */}
            <div className="pt-2 text-center">
              <span className="text-sm mr-2" style={{ color: '#75787b' }}>Don't have an account?</span>
              <button
                type="button"
                onClick={goToSignup}
                disabled={isLoading}
                className={`inline-block text-sm font-medium py-2 px-4 rounded-lg transition-transform duration-200 transform focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#E5751F] ${
                  isLoading
                    ? 'bg-[#f0b7a0] cursor-not-allowed opacity-80'
                    : 'bg-[#E5751F] hover:bg-[#cf621a] hover:shadow-md hover:-translate-y-0.5'
                }`}
                style={{ color: '#fff', border: 'none' }}
              >
                Create account
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}