'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';

export default function SignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [gradeLevel, setGradeLevel] = useState(''); // keep as string for controlled input
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isCheckingEmail, setIsCheckingEmail] = useState(false);
  const [emailInUse, setEmailInUse] = useState<boolean | null>(null);
  const [emailIsEdu, setEmailIsEdu] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const isEduEmail = (value: string) => {
    if (!value) return false;
    return value.trim().toLowerCase().endsWith('.edu');
  };

  const checkEmail = async (emailToCheck: string) => {
    const trimmed = (emailToCheck || '').trim();
    const edu = isEduEmail(trimmed);
    setEmailIsEdu(edu);

    if (!trimmed) {
      setEmailInUse(null);
      return false;
    }

    // If it's not an .edu, skip backend check and return false (not in use)
    if (!edu) {
      setEmailInUse(null);
      return false;
    }

    setIsCheckingEmail(true);
    setEmailInUse(null);

    try {
      const resp = await fetch(`/api/check-email?email=${encodeURIComponent(trimmed)}`, {
        method: 'GET',
      });

      if (!resp.ok) {
        console.warn('Email check response not OK', resp.status);
        setEmailInUse(null);
        return false;
      }
      const data = await resp.json();
      if (data?.in_use) {
        setEmailInUse(true);
        return true;
      } else {
        setEmailInUse(false);
        return false;
      }
    } catch (err) {
      console.error('Error checking email', err);
      setEmailInUse(null);
      return false;
    } finally {
      setIsCheckingEmail(false);
    }
  };

  const handleEmailBlur = async () => {
    await checkEmail(email.trim());
  };

  const validateGrade = (value: string) => {
    if (!value) return true; // optional
    const n = Number(value);
    return Number.isInteger(n) && n >= 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    // Basic validation
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    if (!validateGrade(gradeLevel)) {
      setError('Grade level must be a non-negative integer');
      return;
    }

    const trimmedEmail = email.trim();
    if (!isEduEmail(trimmedEmail)) {
      setError('Email must end with .edu');
      return;
    }

    setIsLoading(true);

    try {
      // Ensure email isn't already in use on the backend
      const inUse = await checkEmail(trimmedEmail);
      if (inUse) {
        setError('Email already used');
        setIsLoading(false);
        return;
      }

      // Build payload including new fields
      const payload: Record<string, any> = {
        email: trimmedEmail,
        password,
        first_name: firstName.trim() || undefined,
        last_name: lastName.trim() || undefined,
        phone: phone.trim() || undefined,
      };

      const gradeNum = gradeLevel.trim() === '' ? null : Number(gradeLevel.trim());
      if (gradeNum !== null) payload.grade_level = gradeNum;

      // POST to Django backend at /api/create-account/ using relative routing
      const resp = await fetch('/api/create-account/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const body = await resp.json().catch(() => ({}));

      if (resp.status === 201 || resp.ok) {
        // Success: backend created the account
        setSuccessMessage('Account created successfully.');
        setError(null);
        // Optionally, navigate to login after short delay
        setTimeout(() => {
          router.push('/login');
        }, 900);
        setIsLoading(false);
        return;
      }

      // Handle client/server errors returned by backend
      const backendError =
        body?.error ||
        body?.detail ||
        (typeof body === 'string' && body) ||
        `Signup failed (${resp.status})`;

      setError(String(backendError));
      setIsLoading(false);
      return;
    } catch (err: any) {
      console.error('Signup request failed', err);
      setError(err?.message ?? 'Signup failed due to network error');
      setIsLoading(false);
      return;
    }
  };

  const toggleShowPassword = () => setShowPassword((s) => !s);

  return (
    <div
      className="min-h-screen flex items-center justify-center p-8"
      style={{ background: 'linear-gradient(135deg, #861F41 0%, #E5751F 50%, #861F41 100%)' }}
    >
      <div className="max-w-md w-full">
        <div className="bg-white p-8 rounded-xl shadow-2xl border-4 border-white">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-bold mb-2" style={{ color: '#861F41' }}>Create account</h1>
            <p style={{ color: '#75787b' }}>Sign up with your email and choose a secure password</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: '#000000' }}>Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  const v = e.target.value;
                  setEmail(v);
                  setEmailInUse(null);
                  setEmailIsEdu(isEduEmail(v));
                }}
                onBlur={handleEmailBlur}
                required
                className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-white"
                placeholder="you@example.edu"
                aria-describedby="email-status"
              />
              <div
                id="email-status"
                className="text-xs mt-1"
                style={{
                  color:
                    isCheckingEmail ? '#75787b' :
                    emailInUse ? '#b91c1c' :
                    emailIsEdu === false ? '#b91c1c' :
                    emailInUse === false ? '#16a34a' :
                    '#75787b',
                }}
              >
                {isCheckingEmail && 'Checking email...'}
                {!isCheckingEmail && emailIsEdu === false && 'Email must end with .edu'}
                {!isCheckingEmail && emailInUse === true && 'Email already used'}
                {!isCheckingEmail && emailInUse === false && 'Email available'}
                {!isCheckingEmail && emailInUse === null && emailIsEdu === null && 'Enter your .edu email'}
              </div>
            </div>

            {/* First & Last name */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#000000' }}>First name</label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-white"
                  placeholder="First name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#000000' }}>Last name</label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-white"
                  placeholder="Last name"
                />
              </div>
            </div>

            {/* Grade level & Phone */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#000000' }}>Grade level</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={gradeLevel}
                  onChange={(e) => setGradeLevel(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-white"
                  placeholder="e.g. 10"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#000000' }}>Phone</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-white"
                  placeholder="(555) 555-5555"
                />
              </div>
            </div>

            {/* Password field with inline toggle button */}
            <div className="relative">
              <label className="block text-sm font-medium mb-1" style={{ color: '#000000' }}>Password</label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full pr-12 px-4 py-3 border border-gray-300 rounded-lg bg-white"
                placeholder="Choose a strong password"
                aria-describedby="password-requirements"
                aria-invalid={Boolean(error && error.toLowerCase().includes('password'))}
              />
              <button
                type="button"
                onClick={toggleShowPassword}
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center h-9 w-9 rounded-md transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#E5751F] text-[#861F41] bg-white hover:bg-gray-50 shadow-sm"
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18" />
                    <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M10.58 10.58A3 3 0 0 0 13.42 13.42" />
                    <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M8.53 5.43C9.74 5.15 10.86 5 12 5c5 0 8.5 5 8.5 7s-3.5 7-8.5 7c-1.14 0-2.26-.15-3.47-.43" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M1.5 12s3.5-7 10.5-7 10.5 7 10.5 7-3.5 7-10.5 7S1.5 12 1.5 12z" />
                    <circle cx="12" cy="12" r="3" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
              <div id="password-requirements" className="text-xs mt-1" style={{ color: '#75787b' }}>
                Minimum 8 characters
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: '#000000' }}>Confirm password</label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-white"
                placeholder="Re-type your password"
              />
            </div>

            {error && (
              <div className="text-sm text-red-600">
                {error}
              </div>
            )}

            {successMessage && (
              <div className="text-sm text-green-700">
                {successMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading || isCheckingEmail || emailInUse === true}
              aria-busy={isLoading}
              className={`w-full text-white py-3 px-4 rounded-lg font-medium transition-transform duration-200 transform focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#861F41] ${
                isLoading
                  ? 'bg-[#a85972] cursor-not-allowed opacity-80'
                  : 'bg-[#861F41] hover:bg-[#6a1933] hover:shadow-lg hover:-translate-y-1'
              }`}
            >
              {isLoading ? 'Creating account...' : 'Create account'}
            </button>

            <div className="pt-2 flex items-center justify-between">
              <div />
              <button
                type="button"
                onClick={() => router.push('/')}
                className="text-sm text-gray-600 underline hover:text-gray-800"
              >
                Back to sign in
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}