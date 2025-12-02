'use client';

import { useState } from 'react';

interface StudentLoginProps {
  onLoginSuccess: (studentData: { id: string; name: string; email: string }) => void;
  onBack: () => void;
}

export default function StudentLogin({ onLoginSuccess, onBack }: StudentLoginProps) {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    // Simulate API call delay
    setTimeout(() => {
      // For demo purposes, accept any email/password combination
      // In production, this would make an API call to validate credentials
      if (formData.email && formData.password) {
        // Mock successful login
        const studentData = {
          id: `student-${Date.now()}`,
          name: formData.email.split('@')[0], // Use email prefix as name
          email: formData.email,
        };
        onLoginSuccess(studentData);
      } else {
        setError('Please enter both email and password');
      }
      setIsLoading(false);
    }, 800);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-8 dark:from-gray-900 dark:to-gray-800" style={{ background: 'linear-gradient(135deg, #861F41 0%, #E5751F 50%, #861F41 100%)' }}>
      <div className="max-w-md w-full">
        <div className="bg-white p-8 rounded-xl shadow-2xl border-4 border-white">
          <div className="text-center mb-8">
            <div className="text-5xl mb-4">🎓</div>
            <h1 className="text-3xl font-bold mb-2 dark:text-white" style={{ color: '#861F41' }}>
              Student Login
            </h1>
            <p className="dark:text-gray-400" style={{ color: '#75787b' }}>
              Sign in to track your volunteer hours
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: '#000000' }}>
                Email Address
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:border-transparent"
                style={{ color: '#000000', '--tw-ring-color': '#861F41' } as React.CSSProperties}
                placeholder="student@example.com"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: '#000000' }}>
                Password
              </label>
              <input
                type="password"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:border-transparent"
                style={{ color: '#000000', '--tw-ring-color': '#861F41' } as React.CSSProperties}
                placeholder="Enter your password"
                required
              />
            </div>

            {error && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 px-4 py-3 rounded-lg">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full text-white py-3 px-4 rounded-lg font-medium transition-colors duration-200"
              style={{ backgroundColor: isLoading ? '#a85972' : '#861F41' }}
              onMouseEnter={(e) => !isLoading && (e.currentTarget.style.backgroundColor = '#6b1834')}
              onMouseLeave={(e) => !isLoading && (e.currentTarget.style.backgroundColor = '#861F41')}
            >
              {isLoading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-6 text-center">
            <button
              onClick={onBack}
              className="text-sm hover:underline"
              style={{ color: '#861F41' }}
            >
              Back to role selection
            </button>
          </div>

          <div className="mt-6 pt-6 border-t border-gray-200">
            <p className="text-xs text-center" style={{ color: '#75787b' }}>
              Demo Mode: Use any email and password to login
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
