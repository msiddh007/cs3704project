<<<<<<< HEAD
'use client';

import { useState, useMemo, useEffect } from 'react';
import { VolunteerEntry, StudentStats } from '@/types';
import { useAuth } from '@/contexts/AuthContext';

export default function StudentDashboard() {
  const { isAuthenticated, user } = useAuth();

  const [entries, setEntries] = useState<VolunteerEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Helper to normalize incoming raw entry objects into the VolunteerEntry shape
  const normalize = (raw: any): VolunteerEntry => ({
    id: String(raw.id ?? raw.log_id ?? raw.pk ?? ''),
    studentId: String(raw.student_id ?? raw.studentId ?? raw.student ?? ''),
    studentName: raw.studentName ?? raw.student_name ?? raw.student_display ?? '',
    organization: raw.organization ?? raw.activity ?? '',
    description: raw.description ?? raw.activity ?? '',
    hours: Number(raw.hours ?? raw.hour_count ?? 0),
    date: raw.date ?? raw.created_at ?? '',
    status: raw.status ?? raw.verification_status ?? (raw.verified ? 'approved' : 'pending'),
    notes: raw.notes ?? '',
    verifiedBy: raw.verifiedBy ?? raw.verified_by ?? '',
  });

  useEffect(() => {
    if (!isAuthenticated) {
      setEntries([]);
      setLoading(false);
      return;
    }

    let mounted = true;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        const resp = await fetch('/api/teacher/entries', {
          method: 'GET',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
        });

        if (!resp.ok) {
          if (resp.status === 204) {
            if (mounted) setEntries([]);
            return;
          }
          const body = await resp.text().catch(() => '');
          throw new Error(body || `Status ${resp.status}`);
        }

        const data = await resp.json();
        if (!Array.isArray(data)) throw new Error('Unexpected response format');
        if (mounted) setEntries(data.map(normalize));
      } catch (err: any) {
        if (mounted) setError(err?.message ?? String(err));
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => { mounted = false; };
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <div className="max-w-md w-full bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-2" style={{ color: '#861F41' }}>Sign in required</h2>
          <p style={{ color: '#75787b' }}>Please sign in to view and log your volunteer hours.</p>
        </div>
      </div>
    );
  }

  // Filter entries to only those that belong to the logged-in user
  const studentEntries = useMemo(() => {
    if (!user) return [];
    return entries.filter(e => String(e.studentId) === String(user.id));
  }, [entries, user]);

  // Utility to detect "rejected" token inside notes (case-insensitive)
  const notesContainRejected = (entry: VolunteerEntry) =>
    (entry.notes || '').toString().toLowerCase().includes('rejected');

  const formatHours = (n: number) => {
    const num = Number(n) || 0;
    return Number.isFinite(num) ? num.toFixed(2) : '0.00';
  };

  // Compute stats. Pending should exclude notes-marked-as-rejected entries.
  const stats: StudentStats = {
    totalHours: studentEntries.reduce((s, e) => s + (Number(e.hours) || 0), 0),
    pendingHours: studentEntries.filter(e => e.status === 'pending' && !notesContainRejected(e)).reduce((s, e) => s + (Number(e.hours) || 0), 0),
    approvedHours: studentEntries.filter(e => e.status === 'approved').reduce((s, e) => s + (Number(e.hours) || 0), 0),
    // keep rejectedEntries as count for compatibility with the existing type
    rejectedEntries: studentEntries.filter(e => e.status === 'rejected' || notesContainRejected(e)).length,
  };

  // Also compute rejectedHours so the rejected card shows hours (consistent with other cards)
  const rejectedHours = studentEntries
    .filter(e => e.status === 'rejected' || notesContainRejected(e))
    .reduce((s, e) => s + (Number(e.hours) || 0), 0);

  // Called when EntryForm submits — posts to backend and appends returned entry to state
  const handleAddEntry = async (payload: { organization: string; description: string; hours: number; date: string }) => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const resp = await fetch('/api/student/entries', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const text = await resp.text().catch(() => '');
      let body: any = null;
      try { body = text ? JSON.parse(text) : null; } catch { body = text; }

      if (!resp.ok) {
        const msg = body?.error ?? body?.detail ?? body ?? `Status ${resp.status}`;
        throw new Error(msg);
      }

      const created = body;
      setEntries(prev => [...prev, normalize(created)]);
    } catch (err: any) {
      setError(err?.message ?? String(err));
    } finally {
      setSubmitting(false);
    }
  };

  // Export the logged-in student's entries to CSV
  const exportCsv = () => {
    if (!studentEntries || studentEntries.length === 0) {
      // nothing to export
      return;
    }

    const headers = ['id', 'student_id', 'studentName', 'organization', 'description', 'hours', 'date', 'status', 'notes', 'verifiedBy'];
    const rows = studentEntries.map(e => ([
      e.id,
      e.studentId,
      e.studentName,
      e.organization,
      e.description,
      typeof e.hours === 'number' ? e.hours.toString() : `${e.hours}`,
      e.date,
      e.status,
      e.notes ?? '',
      e.verifiedBy ?? ''
    ]));

    const csvContent = [
      headers.join(','),
      ...rows.map(r => r.map(cell => {
        // Escape quotes and wrap cells containing special chars in quotes
        const cellStr = (cell ?? '').toString().replace(/"/g, '""');
        if (cellStr.includes(',') || cellStr.includes('"') || cellStr.includes('\n')) {
          return `"${cellStr}"`;
        }
        return cellStr;
      }).join(','))
    ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const filename = `volunteer-entries-${user?.id ?? 'student'}-${new Date().toISOString().slice(0,10)}.csv`;

    if ((navigator as any).msSaveBlob) { // IE10+
      (navigator as any).msSaveBlob(blob, filename);
    } else {
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#fef5f0', width: '100vw', position: 'absolute', left: 0, top: 0, overflowX: 'hidden' }}>
      <div className="max-w-6xl mx-auto p-6">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold" style={{ color: '#861F41' }}>
              {user?.name ? `${user.name}'s Dashboard` : 'Student Dashboard'}
            </h1>
            <div className="text-sm mt-1" style={{ color: '#75787b' }}>
              {user?.email ?? ''}
            </div>
          </div>
        </div>

        {loading && <div className="mb-4 text-sm" style={{ color: '#75787b' }}>Loading your hours...</div>}
        {error && <div className="mb-4 text-sm text-red-600">Error: {error}</div>}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <div className="p-4 rounded-lg shadow-md" style={{ backgroundColor: '#861F41' }}>
            <div className="text-sm" style={{ color: '#ffffff' }}>Total Hours</div>
            <div className="text-2xl font-bold" style={{ color: '#ffffff' }}>{formatHours(stats.totalHours)}</div>
          </div>
          <div className="p-4 rounded-lg shadow-md" style={{ backgroundColor: '#E5751F' }}>
            <div className="text-sm" style={{ color: '#ffffff' }}>Pending</div>
            <div className="text-2xl font-bold" style={{ color: '#ffffff' }}>{formatHours(stats.pendingHours)}</div>
          </div>
          <div className="bg-green-600 p-4 rounded-lg shadow-md">
            <div className="text-sm text-white">Approved</div>
            <div className="text-2xl font-bold text-white">{formatHours(stats.approvedHours)}</div>
          </div>
          <div className="bg-red-600 p-4 rounded-lg shadow-md">
            <div className="text-sm text-white">Rejected</div>
            <div className="text-2xl font-bold text-white">{formatHours(rejectedHours)}</div>
            <div className="text-xs text-white mt-1">{stats.rejectedEntries} entries</div>
          </div>
        </div>

        {/* Export CSV button placed above the add-entry form */}
        <div className="mb-6 flex items-center gap-3">
          <button
            onClick={exportCsv}
            disabled={!studentEntries || studentEntries.length === 0}
            className="px-4 py-2 rounded-md text-white font-medium transition-colors"
            style={{ backgroundColor: studentEntries && studentEntries.length > 0 ? '#22c55e' : '#9ca3af' }}
            onMouseEnter={(e) => { if (studentEntries && studentEntries.length > 0) e.currentTarget.style.backgroundColor = '#16a34a'; }}
            onMouseLeave={(e) => { if (studentEntries && studentEntries.length > 0) e.currentTarget.style.backgroundColor = '#22c55e'; }}
          >
            Export CSV
          </button>
          <div className="text-sm" style={{ color: '#75787b' }}>
            Download a CSV of your volunteer entries.
          </div>
        </div>

        <EntryForm onAdd={handleAddEntry} submitting={submitting} />

        <div className="p-6 rounded-lg shadow-lg" style={{ backgroundColor: '#ffffff', borderLeft: '4px solid #E5751F' }}>
          <h2 className="text-xl font-semibold mb-4" style={{ color: '#E5751F' }}>My Volunteer Entries</h2>

          {studentEntries.length === 0 ? (
            <p style={{ color: '#000000' }}>You have no volunteer entries yet.</p>
          ) : (
            <div className="space-y-3">
              {studentEntries.map((entry) => {
                const effectiveStatus = notesContainRejected(entry) ? 'rejected' : entry.status;
                return (
                  <div key={entry.id} className="border border-gray-200 p-4 rounded-md">
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <h3 className="font-semibold" style={{ color: '#000000' }}>{entry.organization}</h3>
                        <p className="text-sm" style={{ color: '#000000' }}>{entry.description}</p>
                      </div>
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                        effectiveStatus === 'approved' ? 'bg-green-500 text-white' :
                        effectiveStatus === 'rejected' ? 'bg-red-500 text-white' :
                        'bg-yellow-500 text-white'
                      }`}>
                        {effectiveStatus.charAt(0).toUpperCase() + effectiveStatus.slice(1)}
                      </span>
                    </div>
                    <div className="flex gap-4 text-sm" style={{ color: '#000000' }}>
                      <span>{formatHours(entry.hours)} hours</span>
                      <span>{new Date(entry.date).toLocaleDateString()}</span>
                    </div>
                    {entry.notes && (
                      <p className="mt-2 text-sm italic" style={{ color: '#000000' }}>
                        Note: {entry.notes}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Small inline component for adding a new entry (keeps the page self-contained).
 * This is client-side only and appends to local state; server-side saving is not included here.
 */
function EntryForm({ onAdd, submitting }: { onAdd: (payload: { organization: string; description: string; hours: number; date: string }) => Promise<void>, submitting?: boolean }) {
  const [organization, setOrganization] = useState('');
  const [description, setDescription] = useState('');
  const [hours, setHours] = useState('');
  const [date, setDate] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!organization.trim() || !description.trim() || !hours || !date) {
      setLocalError('All fields are required');
      return;
    }

    const hoursNum = Number(hours);
    if (!Number.isFinite(hoursNum) || hoursNum <= 0) {
      setLocalError('Hours must be a positive number');
      return;
    }

    try {
      await onAdd({
        organization: organization.trim(),
        description: description.trim(),
        hours: hoursNum,
        date,
      });
      // clear form on success
      setOrganization('');
      setDescription('');
      setHours('');
      setDate('');
    } catch (err) {
      setLocalError((err as any)?.message ?? 'Failed to submit entry');
    }
  };

  return (
    <div className="p-6 rounded-lg shadow-lg mb-8" style={{ backgroundColor: '#ffffff', borderLeft: '4px solid #861F41' }}>
      <h2 className="text-xl font-semibold mb-4" style={{ color: '#861F41' }}>Log Volunteer Hours</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1" style={{ color: '#000000' }}>Organization</label>
          <input value={organization} onChange={(e) => setOrganization(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white" required />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1" style={{ color: '#000000' }}>Description</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white" rows={3} required />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: '#000000' }}>Hours</label>
            <input type="number" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white" required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: '#000000' }}>Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white" required />
          </div>
        </div>

        {localError && <div className="text-sm text-red-600">{localError}</div>}

        <div>
          <button type="submit" disabled={submitting} className="flex-1 text-white py-2 px-4 rounded-md font-medium transition-colors" style={{ backgroundColor: submitting ? '#a85972' : '#861F41' }}>
            {submitting ? 'Submitting...' : 'Submit Entry'}
          </button>
        </div>
      </form>
    </div>
  );
}