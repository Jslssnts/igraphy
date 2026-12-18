export interface RecordedPoint {
  x: number;
  y: number;
  t: number; // Milisegundos transcurridos desde el inicio de la grabación de la letra
}

export type RecordedStrokeStatus = 'completed' | 'error';

export type RecordedStrokeErrorReason = 'deviation' | 'incomplete' | 'wrong-start';

export interface RecordedStroke {
  points: RecordedPoint[];
  status?: RecordedStrokeStatus;
  strokeIndex?: number;
  reason?: RecordedStrokeErrorReason;
}

export interface StudentIdentity {
  firstName: string;
  lastName: string;
  normalizedFullName: string; // "apellidos, nombre" en minúsculas y sin tildes
}

export type PracticeCategory = 'print-lowercase' | 'print-uppercase';

export interface CompletedLetterRecord {
  id: string;
  char: string;
  category: PracticeCategory;
  accuracy: number;
  completedAt: number; // Timestamp Date.now()
  durationMs: number;
  strokes: RecordedStroke[];
}

export interface InProgressAttempt {
  char: string;
  category: PracticeCategory;
  strokes: RecordedStroke[];
  updatedAt: number;
}

export interface ClassroomTest {
  id: string; // Coincide con `code` en Firestore (/tests/{code})
  code: string;
  teacherId: string;
  teacherName: string;
  title: string;
  category: PracticeCategory;
  letters?: string[];
  isActive: boolean;
  createdAt: number;
}

export interface StudentSubmission {
  id: string; // Coincide con `deviceSessionId`
  testId: string;
  testCode: string;
  teacherId: string;
  student: StudentIdentity;
  records: CompletedLetterRecord[];
  inProgressAttempts?: InProgressAttempt[];
  submittedAt: number;
  updatedAt: number;
  deviceSessionId: string;
}

export interface PracticeSessionExport {
  version: 1 | 2;
  exportedAt: number;
  testId?: string;
  testCode?: string;
  teacherId?: string;
  testTitle?: string;
  student?: StudentIdentity;
  deviceSessionId?: string;
  records: CompletedLetterRecord[];
  inProgressAttempts?: InProgressAttempt[];
}

export interface ClassBatchExport {
  version: 2;
  exportedAt: number;
  teacherId: string;
  test: ClassroomTest;
  submissions: StudentSubmission[];
}

export type SyncStatus = 'local-only' | 'idle' | 'syncing' | 'synced' | 'pending-offline' | 'error';

export function normalizeStudentName(firstName: string, lastName: string): string {
  const clean = (s: string) =>
    s
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ');
  return `${clean(lastName)}, ${clean(firstName)}`;
}

export function formatStudentDisplayName(student?: StudentIdentity | null): string {
  if (!student) return 'Alumno anónimo';
  const full = `${student.firstName.trim()} ${student.lastName.trim()}`.trim();
  return full || 'Alumno anónimo';
}
