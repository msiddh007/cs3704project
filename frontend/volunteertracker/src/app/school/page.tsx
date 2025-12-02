<<<<<<< HEAD
'use client';

import { useEffect, useState } from 'react';
import { VolunteerEntry } from '@/types';

interface StudentSummary {
  id: string;
  name: string;
  totalHours: number;
  approvedHours: number;
  pendingHours: number;
}

export default function SchoolDashboard() {
  const [entries, setEntries] = useState<VolunteerEntry[]>([]);
  const [view, setView] = useState<'overview' | 'students' | 'entries'>('overview');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Normalizer to match the shape the UI expects (same logic as TeacherDashboard)
  const normalizeEntry = (raw: any): VolunteerEntry => {
    return {
      id: String(raw.id ?? raw.log_id ?? raw.pk ?? raw.uuid ?? ''),
      studentId: raw.studentId ?? raw.student_id ?? raw.student ?? '',
      studentName: raw.studentName ?? raw.student_name ?? raw.student_display ?? '',
      organization: raw.organization ?? raw.org ?? '',
      description: raw.description ?? raw.details ?? '',
      hours: Number(raw.hours ?? raw.hour_count ?? 0),
      date: raw.date ?? raw.created_at ?? '',
      status: (raw.status ?? raw.verification_status ?? 'pending'),
      notes: raw.notes ?? '',
      verifiedBy: raw.verified_by ?? raw.verifiedBy ?? '',
    };
  };

  const fetchEntries = async () => {
    setLoading(true);
    setError(null);

    try {
      const resp = await fetch('/api/teacher/entries', {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
      });

      if (!resp.ok) {
        const body = await resp.json().catch(() => ({ message: 'Unknown error' }));
        throw new Error(body?.detail ?? body?.error ?? body?.message ?? `Status ${resp.status}`);
      }

      const data = await resp.json();
      if (!Array.isArray(data)) {
        throw new Error('Unexpected response format from server; expected an array');
      }

      setEntries(data.map(normalizeEntry));
    } catch (err: any) {
      console.error('Failed to load volunteer entries:', err);
      setError(err?.message ?? String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEntries();
  }, []);

  // Utility to detect "rejected" token inside notes (case-insensitive)
  const notesContainRejected = (entry: VolunteerEntry) =>
    (entry.notes || '').toString().toLowerCase().includes('rejected');

  // Helper to format hours with exactly two decimals (prevents rounding surprises)
  const formatHours = (n: number) => {
    const num = Number(n) || 0;
    return Number.isFinite(num) ? num.toFixed(2) : '0.00';
  };

  // Calculate statistics (treat notes-marked rejected as rejected, not pending)
  const totalStudents = new Set(entries.map(e => e.studentId)).size;
  const totalHours = entries.reduce((sum, e) => sum + (Number(e.hours) || 0), 0);
  const pendingEntries = entries.filter(e => e.status === 'pending' && !notesContainRejected(e)).length;
  const approvedEntries = entries.filter(e => e.status === 'approved').length;
  const rejectedEntries = entries.filter(e => e.status === 'rejected' || notesContainRejected(e)).length;

  // Generate student summaries
  const studentSummaries: StudentSummary[] = Array.from(
    new Set(entries.map(e => e.studentId))
  ).map((studentId: string) => {
    const studentEntries = entries.filter(e => e.studentId === studentId);
    const total = studentEntries.reduce((sum, e) => sum + (Number(e.hours) || 0), 0);
    const approved = studentEntries.filter(e => e.status === 'approved').reduce((sum, e) => sum + (Number(e.hours) || 0), 0);
    const pending = studentEntries.filter(e => e.status === 'pending' && !notesContainRejected(e)).reduce((sum, e) => sum + (Number(e.hours) || 0), 0);
    return {
      id: studentId,
      name: studentEntries[0]?.studentName ?? 'Unknown',
      totalHours: total,
      approvedHours: approved,
      pendingHours: pending,
    };
  }).sort((a, b) => b.approvedHours - a.approvedHours);

  // Small helper to safely format dates
  const formatDate = (d: string) => {
    try {
      if (!d) return '';
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return d; // fallback to raw
      return dt.toLocaleDateString();
    } catch {
      return d;
    }
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#fef0f5', width: '100vw', position: 'absolute', left: 0, top: 0, overflowX: 'hidden' }}>
      <div className="max-w-7xl mx-auto p-6">
        <h1 className="text-3xl font-bold mb-8" style={{ color: '#861F41' }}>School Admin Dashboard</h1>

        {/* Refresh / Loading / Error */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <button
              onClick={fetchEntries}
              className="px-3 py-1 rounded-md bg-gray-200 hover:bg-gray-300"
            >
              Refresh
            </button>
          </div>
          <div>
            {loading && <span className="text-sm text-gray-600">Loading entries...</span>}
            {error && <span className="text-sm text-red-600 ml-4">Error: {error}</span>}
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <div className="p-4 rounded-lg shadow-md" style={{ backgroundColor: '#861F41' }}>
            <div className="text-sm text-white">Total Students</div>
            <div className="text-2xl font-bold text-white">{totalStudents}</div>
          </div>
          <div className="bg-green-600 p-4 rounded-lg shadow-md">
            <div className="text-sm text-white">Total Hours</div>
            <div className="text-2xl font-bold text-white">{formatHours(totalHours)}</div>
          </div>
          <div className="p-4 rounded-lg shadow-md" style={{ backgroundColor: '#E5751F' }}>
            <div className="text-sm text-white">Pending Review</div>
            <div className="text-2xl font-bold text-white">{pendingEntries}</div>
          </div>
          <div className="p-4 rounded-lg shadow-md" style={{ backgroundColor: '#75787b' }}>
            <div className="text-sm text-white">Approved Entries</div>
            <div className="text-2xl font-bold text-white">{approvedEntries}</div>
          </div>
        </div>

        {/* View Tabs */}
        <div className="flex gap-2 mb-6">
          {(['overview', 'students', 'entries'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setView(tab)}
              className={`px-4 py-2 rounded-md font-medium transition-colors ${
                view === tab
                  ? 'text-white'
                  : 'bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600'
              }`}
              style={view === tab ? { backgroundColor: '#861F41' } : {}}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        {/* Overview */}
        {view === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-lg shadow-lg" style={{ backgroundColor: '#ffffff', borderLeft: '4px solid #861F41' }}>
              <h2 className="text-xl font-semibold mb-4" style={{ color: '#861F41' }}>Top Volunteers</h2>
              <div className="space-y-3">
                {studentSummaries.slice(0, 5).map((student, index) => (
                  <div key={student.id} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="text-lg font-bold" style={{ color: '#75787b' }}>#{index + 1}</span>
                      <span className="font-medium" style={{ color: '#000000' }}>{student.name}</span>
                    </div>
                    <span className="font-semibold" style={{ color: '#861F41' }}>
                      {formatHours(student.approvedHours)} hours
                    </span>
                  </div>
                ))}
                {studentSummaries.length === 0 && <div className="text-sm text-gray-600">No volunteers yet.</div>}
              </div>
            </div>

            <div className="p-6 rounded-lg shadow-lg" style={{ backgroundColor: '#ffffff', borderLeft: '4px solid #E5751F' }}>
              <h2 className="text-xl font-semibold mb-4" style={{ color: '#E5751F' }}>Recent Activity</h2>
              <div className="space-y-3">
                {entries.slice(0, 5).map((entry) => (
                  <div key={entry.id} className="border-l-4 pl-3 py-1" style={{ borderColor: '#E5751F' }}>
                    <div className="font-medium" style={{ color: '#000000' }}>{entry.studentName}</div>
                    <div className="text-sm" style={{ color: '#000000' }}>
                      {formatHours(entry.hours)} hours at {entry.organization}
                    </div>
                    <div className="text-xs" style={{ color: '#75787b' }}>
                      {formatDate(entry.date)}
                    </div>
                  </div>
                ))}
                {entries.length === 0 && <div className="text-sm text-gray-600">No recent activity.</div>}
              </div>
            </div>
          </div>
        )}

        {/* Students View */}
        {view === 'students' && (
          <div className="rounded-lg shadow-lg overflow-hidden" style={{ backgroundColor: '#ffffff' }}>
            <table className="w-full">
              <thead style={{ backgroundColor: '#861F41' }}>
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">
                    Student Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">
                    Total Hours
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">
                    Approved Hours
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">
                    Pending Hours
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {studentSummaries.map((student) => (
                  <tr key={student.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap font-medium" style={{ color: '#000000' }}>{student.name}</td>
                    <td className="px-6 py-4 whitespace-nowrap" style={{ color: '#000000' }}>{formatHours(student.totalHours)}</td>
                    <td className="px-6 py-4 whitespace-nowrap" style={{ color: '#22c55e' }}>
                      {formatHours(student.approvedHours)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap" style={{ color: '#eab308' }}>
                      {formatHours(student.pendingHours)}
                    </td>
                  </tr>
                ))}
                {studentSummaries.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-6 py-4 text-center text-sm text-gray-600">No students found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Entries View */}
        {view === 'entries' && (
          <div className="rounded-lg shadow-lg overflow-hidden" style={{ backgroundColor: '#ffffff' }}>
            <table className="w-full">
              <thead style={{ backgroundColor: '#E5751F' }}>
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">
                    Student
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">
                    Organization
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">
                    Hours
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">
                    Date
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-white uppercase tracking-wider">
                    Verified By
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {entries.map((entry) => {
                  const effectiveStatus = notesContainRejected(entry) ? 'rejected' : entry.status;
                  return (
                    <tr key={entry.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap font-medium" style={{ color: '#000000' }}>{entry.studentName}</td>
                      <td className="px-6 py-4 whitespace-nowrap" style={{ color: '#000000' }}>{entry.organization}</td>
                      <td className="px-6 py-4 whitespace-nowrap" style={{ color: '#000000' }}>{formatHours(entry.hours)}</td>
                      <td className="px-6 py-4 whitespace-nowrap" style={{ color: '#000000' }}>
                        {formatDate(entry.date)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          effectiveStatus === 'approved' ? 'bg-green-500 text-white' :
                          effectiveStatus === 'rejected' ? 'bg-red-500 text-white' :
                          'bg-yellow-500 text-white'
                        }`}>
                          {effectiveStatus.charAt(0).toUpperCase() + effectiveStatus.slice(1)}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm" style={{ color: '#000000' }}>
                        {entry.verifiedBy || '-'}
                      </td>
                    </tr>
                  );
                })}
                {entries.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-4 text-center text-sm text-gray-600">No entries found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
=======
// app/school/page.tsx
import SchoolDashboard from "@/components/SchoolDashboard";

export default function SchoolPage() {
  return <SchoolDashboard />;
>>>>>>> 0a5557bd48ad2ad72ac238f6826341ca32dcb372
}