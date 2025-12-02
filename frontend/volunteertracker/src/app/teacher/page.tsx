<<<<<<< HEAD
'use client';

import React, { useEffect, useState } from 'react';
import { VolunteerEntry } from '@/types';

export default function TeacherDashboard() {
  const [entries, setEntries] = useState<VolunteerEntry[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [notes, setNotes] = useState<{ [key: string]: string }>({});
  const [processing, setProcessing] = useState<{ [key: string]: boolean }>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const teacherName = 'Teacher Name'; // or fetch from user context

  // Normalize server entry to the VolunteerEntry shape expected by the UI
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
        credentials: 'same-origin', // include cookies if using session auth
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

  // Helper to update a single entry in the entries state
  const updateEntry = (entryId: string, patch: Partial<VolunteerEntry>) => {
    setEntries(prev =>
      prev.map(e => (e.id === entryId ? { ...e, ...patch } : e))
    );
  };

  const handleApprove = async (entryId: string) => {
    if (processing[entryId]) return;
    setProcessing(prev => ({ ...prev, [entryId]: true }));

    try {
      const resp = await fetch('/api/teacher/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ log_id: entryId, status: 'approved' }),
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ message: 'Unknown error' }));
        console.error('Approve failed:', err);
        // Optionally show UI error / toast
        return;
      }

      // On success, update UI
      updateEntry(entryId, {
        status: 'approved',
        verifiedBy: teacherName,
        notes: notes[entryId] || '', // keep any note that was added locally (optional)
      });
      setNotes(prev => ({ ...prev, [entryId]: '' }));
    } catch (err) {
      console.error('Network error when approving:', err);
      // Optionally show UI error / toast
    } finally {
      setProcessing(prev => ({ ...prev, [entryId]: false }));
    }
  };

  const handleReject = async (entryId: string) => {
    if (processing[entryId]) return;
    setProcessing(prev => ({ ...prev, [entryId]: true }));

    const noteText = notes[entryId] ?? 'Entry rejected';

    try {
      const resp = await fetch('/api/teacher/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ log_id: entryId, status: 'rejected', notes: noteText }),
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ message: 'Unknown error' }));
        console.error('Reject failed:', err);
        // Optionally show UI error / toast
        return;
      }

      // On success, update UI. The Django side will append "rejected " to notes field in DB.
      updateEntry(entryId, {
        status: 'rejected',
        verifiedBy: teacherName,
        notes: noteText || 'Entry rejected',
      });
      setNotes(prev => ({ ...prev, [entryId]: '' }));
    } catch (err) {
      console.error('Network error when rejecting:', err);
      // Optionally show UI error / toast
    } finally {
      setProcessing(prev => ({ ...prev, [entryId]: false }));
    }
  };

  // Utility to detect "rejected" token inside notes (case-insensitive)
  const notesContainRejected = (entry: VolunteerEntry) =>
    (entry.notes || '').toLowerCase().includes('rejected');

  const filteredEntries = entries.filter(entry => {
    if (filter === 'all') return true;
    if (filter === 'rejected') {
      // Consider an entry rejected either if its status === 'rejected' OR its notes contain "rejected"
      return entry.status === 'rejected' || notesContainRejected(entry);
    }
    // pending/approved filters still follow the explicit status (pending should exclude notes-marked-as-rejected)
    if (filter === 'pending') {
      return entry.status === 'pending' && !notesContainRejected(entry);
    }
    return entry.status === filter;
  });

  const stats = {
    // Align counts with the filtering logic:
    pending: entries.filter(e => e.status === 'pending' && !notesContainRejected(e)).length,
    approved: entries.filter(e => e.status === 'approved').length,
    rejected: entries.filter(e => e.status === 'rejected' || notesContainRejected(e)).length,
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#fef5ee', width: '100vw', position: 'absolute', left: 0, top: 0, overflowX: 'hidden' }}>
      <div className="max-w-6xl mx-auto p-6">
        <h1 className="text-3xl font-bold mb-8" style={{ color: '#E5751F' }}>Teacher Dashboard</h1>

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
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <div className="p-4 rounded-lg shadow-md" style={{ backgroundColor: '#E5751F' }}>
            <div className="text-sm text-white">Pending Review</div>
            <div className="text-2xl font-bold text-white">{stats.pending}</div>
          </div>
          <div className="bg-green-600 p-4 rounded-lg shadow-md">
            <div className="text-sm text-white">Approved</div>
            <div className="text-2xl font-bold text-white">{stats.approved}</div>
          </div>
          <div className="bg-red-600 p-4 rounded-lg shadow-md">
            <div className="text-sm text-white">Rejected</div>
            <div className="text-2xl font-bold text-white">{stats.rejected}</div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex gap-2 mb-6">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
            <button
              key={status}
              onClick={() => setFilter(status)}
              className={`px-4 py-2 rounded-md font-medium transition-colors ${
                filter === status
                  ? 'text-white'
                  : 'bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600'
              }`}
              style={filter === status ? { backgroundColor: '#E5751F' } : {}}
            >
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </button>
          ))}
        </div>

        {/* Entries List */}
        <div className="space-y-4">
          {filteredEntries.length === 0 ? (
            <div className="p-6 rounded-lg shadow-lg text-center" style={{ backgroundColor: '#ffffff', color: '#000000' }}>
              No {filter !== 'all' && filter} entries to display
            </div>
          ) : (
            filteredEntries.map((entry) => {
              // compute an effectiveStatus for display and for deciding which controls to show
              const effectiveStatus = notesContainRejected(entry) ? 'rejected' : entry.status;

              return (
                <div key={entry.id} className="p-6 rounded-lg shadow-lg" style={{ backgroundColor: '#ffffff', borderLeft: '4px solid #E5751F' }}>
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h3 className="text-lg font-semibold" style={{ color: '#000000' }}>{entry.studentName}</h3>
                      <p className="text-sm" style={{ color: '#000000' }}>
                        {entry.organization} • {entry.hours} hours • {entry.date ? new Date(entry.date).toLocaleDateString() : ''}
                      </p>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                      effectiveStatus === 'approved' ? 'bg-green-500 text-white' :
                      effectiveStatus === 'rejected' ? 'bg-red-500 text-white' :
                      'bg-yellow-500 text-white'
                    }`}>
                      {effectiveStatus.charAt(0).toUpperCase() + effectiveStatus.slice(1)}
                    </span>
                  </div>

                  <p className="mb-4" style={{ color: '#000000' }}>{entry.description}</p>

                  {effectiveStatus === 'pending' && (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-sm font-medium mb-1" style={{ color: '#000000' }}>Add Note (Optional)</label>
                        <textarea
                          value={notes[entry.id] || ''}
                          onChange={(e) => setNotes({ ...notes, [entry.id]: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white"
                          style={{ color: '#000000' }}
                          rows={2}
                          placeholder="Add any comments or feedback..."
                        />
                      </div>
                      <div className="flex gap-3">
                        <button
                          onClick={() => handleApprove(entry.id)}
                          className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-md font-medium"
                          disabled={!!processing[entry.id]}
                        >
                          {processing[entry.id] ? 'Approving...' : 'Approve'}
                        </button>
                        <button
                          onClick={() => handleReject(entry.id)}
                          className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md font-medium"
                          disabled={!!processing[entry.id]}
                        >
                          {processing[entry.id] ? 'Rejecting...' : 'Reject'}
                        </button>
                      </div>
                    </div>
                  )}

                  {effectiveStatus !== 'pending' && entry.notes && (
                    <div className="mt-4 p-3 bg-gray-50 rounded-md">
                      <p className="text-sm" style={{ color: '#000000' }}>
                        <span className="font-medium">Note:</span> {entry.notes}
                      </p>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
=======
// app/teacher/page.tsx
import TeacherDashboard from "@/components/TeacherDashboard";

export default function TeacherPage() {
  return <TeacherDashboard />;
>>>>>>> 0a5557bd48ad2ad72ac238f6826341ca32dcb372
}