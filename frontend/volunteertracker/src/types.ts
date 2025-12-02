export interface VolunteerEntry {
  id: string;
  studentId: string;
  studentName: string;
  organization: string;
  description: string;
  hours: number;
  date: string;
  status: 'pending' | 'approved' | 'rejected';
  verifiedBy?: string;
  notes?: string;
}

export interface StudentStats {
  totalHours: number;
  pendingHours: number;
  approvedHours: number;
  rejectedHours?: number;
  rejectedEntries: number;
}

export type UserRole = 'student' | 'teacher' | 'school';
