<<<<<<< HEAD
'use client';

import { use } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import LoginForm from '@/components/LoginForm';

export default function HomeRoleSelection() {
  const router = useRouter();
  const { isAuthenticated, user, logout } = useAuth();

  if (!isAuthenticated) {
    return <LoginForm />;
  }

  const roleHint = (user?.role ?? '').toString().toLowerCase();
  const isStudent = roleHint === 'student';
  const isSupervisor = roleHint === 'supervisor';
  const showAll = !isStudent && !isSupervisor;

  return (
    <div className="min-h-screen flex items-center justify-center p-8" style={{ background: 'linear-gradient(135deg, #861F41 0%, #E5751F 50%, #861F41 100%)' }}>
      <div className="max-w-5xl w-full px-4">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-4xl font-bold mb-1 text-white drop-shadow-lg">Volunteer Hour Tracker</h1>
            <p className="text-sm text-white drop-shadow">Signed in as {user?.email ?? user?.name ?? 'Unknown'}</p>
          </div>
          <div>
            <button
              onClick={() => void logout()}
              className="px-3 py-1 rounded-md bg-white hover:bg-gray-100"
            >
              Sign out
            </button>
          </div>
        </div>

        <div className="text-center mb-6">
          <p className="text-xl text-white drop-shadow">Select a role to continue</p>
=======
// app/page.tsx
import Link from "next/link";

export default function Home() {
  return (
    <div className="min-h-screen flex items-center justify-center p-8" style={{ background: 'linear-gradient(135deg, #861F41 0%, #E5751F 50%, #861F41 100%)' }}>
      <div className="max-w-4xl w-full">
        {/* Page header */}
        <div className="text-center mb-12">
          <h1 className="text-5xl font-bold mb-4 text-white drop-shadow-lg">
            Volunteer Hour Tracker
          </h1>
          <p className="text-xl text-white drop-shadow">
            Track and manage volunteer hours for students, teachers, and schools
          </p>
        </div>

        {/* Role selection cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Student option */}
          <Link
            href="/student"
            className="group bg-white p-8 rounded-xl shadow-2xl hover:shadow-2xl transition-all duration-300 hover:-translate-y-2 border-4 border-white hover:border-[#E5751F]"
          >
            <div className="text-4xl mb-4">🎓</div>
            <h2 className="text-2xl font-bold mb-2" style={{ color: '#861F41' }}>Student</h2>
            <p style={{ color: '#75787b' }}>
              Log your volunteer hours and track your progress
            </p>
            <div className="mt-4 font-medium group-hover:translate-x-1 transition-transform inline-block" style={{ color: '#E5751F' }}>
              Enter →
            </div>
          </Link>

          {/* Teacher option */}
          <Link
            href="/teacher"
            className="group bg-white p-8 rounded-xl shadow-2xl hover:shadow-2xl transition-all duration-300 hover:-translate-y-2 border-4 border-white hover:border-[#861F41]"
          >
            <div className="text-4xl mb-4">👨🏫</div>
            <h2 className="text-2xl font-bold mb-2" style={{ color: '#E5751F' }}>Teacher</h2>
            <p style={{ color: '#75787b' }}>
              Review and approve student volunteer entries
            </p>
            <div className="mt-4 font-medium group-hover:translate-x-1 transition-transform inline-block" style={{ color: '#861F41' }}>
              Enter →
            </div>
          </Link>

          {/* School Admin option */}
          <Link
            href="/school"
            className="group bg-white p-8 rounded-xl shadow-2xl hover:shadow-2xl transition-all duration-300 hover:-translate-y-2 border-4 border-white hover:border-[#E5751F]"
          >
            <div className="text-4xl mb-4">🏫</div>
            <h2 className="text-2xl font-bold mb-2" style={{ color: '#75787b' }}>School Admin</h2>
            <p style={{ color: '#75787b' }}>
              View analytics and manage school-wide volunteer data
            </p>
            <div className="mt-4 font-medium group-hover:translate-x-1 transition-transform inline-block" style={{ color: '#861F41' }}>
              Enter →
            </div>
          </Link>
>>>>>>> 0a5557bd48ad2ad72ac238f6826341ca32dcb372
        </div>

        {/* Navigate to pages instead of rendering components */}
        <div className="flex flex-wrap justify-center gap-6">
          {(isStudent || showAll) && (
            <button
              onClick={() => router.push('/student')}
              className="group bg-white p-8 rounded-xl shadow-2xl transition-all border-4 border-white hover:border-[#E5751F] w-72 text-center"
            >
              <div className="text-4xl mb-4">🎓</div>
              <h2 className="text-2xl font-bold mb-2" style={{ color: '#861F41' }}>Student</h2>
              <p style={{ color: '#75787b' }}>Log your volunteer hours and track your progress</p>
              <div className="mt-4 font-medium inline-block" style={{ color: '#E5751F' }}>Enter →</div>
            </button>
          )}

          {(isSupervisor || showAll) && (
            <>
              <button
                onClick={() => router.push('/teacher')}
                className="group bg-white p-8 rounded-xl shadow-2xl transition-all border-4 border-white hover:border-[#861F41] w-72 text-center"
              >
                <div className="text-4xl mb-4">👨🏫</div>
                <h2 className="text-2xl font-bold mb-2" style={{ color: '#E5751F' }}>Teacher</h2>
                <p style={{ color: '#75787b' }}>Review and approve student volunteer entries</p>
                <div className="mt-4 font-medium inline-block" style={{ color: '#861F41' }}>Enter →</div>
              </button>

              <button
                onClick={() => router.push('/school')}
                className="group bg-white p-8 rounded-xl shadow-2xl transition-all border-4 border-white hover:border-[#E5751F] w-72 text-center"
              >
                <div className="text-4xl mb-4">🏫</div>
                <h2 className="text-2xl font-bold mb-2" style={{ color: '#75787b' }}>School Admin</h2>
                <p style={{ color: '#75787b' }}>View analytics and manage school-wide volunteer data</p>
                <div className="mt-4 font-medium inline-block" style={{ color: '#861F41' }}>Enter →</div>
              </button>
            </>
          )}
        </div>

        <div className="mt-8 text-center text-sm text-white">
          <p>You are authenticated as <strong style={{ textTransform: 'capitalize' }}>{roleHint || 'user'}</strong>. Choose a role to continue.</p>
        </div>
      </div>
    </div>
  );
}