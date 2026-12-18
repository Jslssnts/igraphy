import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from './firebaseClient';
import {
  ClassBatchExport,
  ClassroomTest,
  CompletedLetterRecord,
  InProgressAttempt,
  normalizeStudentName,
  PracticeCategory,
  PracticeSessionExport,
  RecordedPoint,
  RecordedStroke,
  StudentIdentity,
  StudentSubmission,
  SyncStatus,
} from '../types/practiceHistory';

const PENDING_SYNC_KEY = 'graphy-iedu:pending-sync:v1';
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function normalizeTestCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export function generateTestCode(prefix = 'AULA'): string {
  const cleanPrefix =
    prefix
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 5) || 'AULA';
  let suffix = '';
  for (let i = 0; i < 5; i++) {
    suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return `${cleanPrefix}-${suffix}`;
}

export function generateDeviceSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

// --- Autenticación docente ---

export function subscribeTeacherAuth(callback: (user: User | null) => void): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function signInTeacherWithEmail(email: string, password: string): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase no está configurado');
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function registerTeacherWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase no está configurado');
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = displayName.trim();
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName });
  }
  return cred.user;
}

export async function signInTeacherWithGoogle(): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase no está configurado');
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutTeacher(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  await signOut(auth);
}

// --- Pruebas de aula (Docente) ---

export async function createClassroomTest(params: {
  teacherId: string;
  teacherName: string;
  title: string;
  category: PracticeCategory;
  letters?: string[];
  codePrefix?: string;
}): Promise<ClassroomTest> {
  const db = getFirebaseDb();
  if (!db) throw new Error('Firebase no está configurado');

  let code = generateTestCode(params.codePrefix);
  // Evitar colisión accidental de código entre docentes
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await getDoc(doc(db, 'tests', code));
    if (!existing.exists()) break;
    code = generateTestCode(params.codePrefix);
  }

  const newTest: ClassroomTest = {
    id: code,
    code,
    teacherId: params.teacherId,
    teacherName: params.teacherName.trim() || 'Docente',
    title: params.title.trim(),
    category: params.category,
    ...(params.letters && params.letters.length > 0 ? { letters: params.letters } : {}),
    isActive: true,
    createdAt: Date.now(),
  };

  await setDoc(doc(db, 'tests', code), newTest);
  return newTest;
}

export function subscribeTeacherTests(
  teacherId: string,
  onData: (tests: ClassroomTest[]) => void,
  onError?: (err: Error) => void
): () => void {
  const db = getFirebaseDb();
  if (!db) {
    onData([]);
    return () => {};
  }

  const q = query(collection(db, 'tests'), where('teacherId', '==', teacherId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: ClassroomTest[] = snapshot.docs.map((d) => d.data() as ClassroomTest);
      list.sort((a, b) => b.createdAt - a.createdAt);
      onData(list);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function setTestActiveStatus(testCode: string, isActive: boolean): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error('Firebase no está configurado');
  await updateDoc(doc(db, 'tests', normalizeTestCode(testCode)), { isActive });
}

export function subscribeTestSubmissions(
  testCode: string,
  teacherId: string,
  onData: (submissions: StudentSubmission[]) => void,
  onError?: (err: Error) => void
): () => void {
  const db = getFirebaseDb();
  if (!db) {
    onData([]);
    return () => {};
  }

  const normalized = normalizeTestCode(testCode);
  const q = query(
    collection(db, 'tests', normalized, 'submissions'),
    where('teacherId', '==', teacherId)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: StudentSubmission[] = snapshot.docs.map((d) => d.data() as StudentSubmission);
      list.sort((a, b) => {
        const cmp = a.student.normalizedFullName.localeCompare(b.student.normalizedFullName);
        return cmp !== 0 ? cmp : b.updatedAt - a.updatedAt;
      });
      onData(list);
    },
    (err) => {
      onError?.(err);
    }
  );
}

// --- Resolución y envío desde Tablets (Alumnos) ---

export type ResolveTestResult =
  | { ok: true; test: ClassroomTest }
  | { ok: false; reason: 'no-firebase' | 'not-found' | 'inactive' | 'error' };

export async function resolveTestByCode(rawCode: string): Promise<ResolveTestResult> {
  if (!isFirebaseConfigured()) {
    return { ok: false, reason: 'no-firebase' };
  }
  const db = getFirebaseDb();
  if (!db) return { ok: false, reason: 'no-firebase' };

  const code = normalizeTestCode(rawCode);
  if (!code) return { ok: false, reason: 'not-found' };

  try {
    const snap = await getDoc(doc(db, 'tests', code));
    if (!snap.exists()) {
      return { ok: false, reason: 'not-found' };
    }
    const test = snap.data() as ClassroomTest;
    if (!test.isActive) {
      return { ok: false, reason: 'inactive' };
    }
    return { ok: true, test };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

function loadPendingQueue(): Record<string, StudentSubmission> {
  try {
    const raw = window.localStorage.getItem(PENDING_SYNC_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, StudentSubmission>) : {};
  } catch {
    return {};
  }
}

function savePendingQueue(queue: Record<string, StudentSubmission>): void {
  try {
    if (Object.keys(queue).length === 0) {
      window.localStorage.removeItem(PENDING_SYNC_KEY);
    } else {
      window.localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(queue));
    }
  } catch {
    // Ignorar errores de almacenamiento
  }
}

function enqueuePendingSubmission(submission: StudentSubmission): void {
  const queue = loadPendingQueue();
  queue[`${submission.testCode}::${submission.deviceSessionId}`] = submission;
  savePendingQueue(queue);
}

function removePendingSubmission(testCode: string, deviceSessionId: string): void {
  const queue = loadPendingQueue();
  delete queue[`${testCode}::${deviceSessionId}`];
  savePendingQueue(queue);
}

export async function upsertStudentSubmission(
  submission: StudentSubmission
): Promise<SyncStatus> {
  if (!isFirebaseConfigured()) {
    return 'local-only';
  }
  const db = getFirebaseDb();
  if (!db) return 'local-only';

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueuePendingSubmission(submission);
    return 'pending-offline';
  }

  try {
    const ref = doc(db, 'tests', submission.testCode, 'submissions', submission.deviceSessionId);
    await setDoc(ref, submission);
    removePendingSubmission(submission.testCode, submission.deviceSessionId);
    return 'synced';
  } catch {
    enqueuePendingSubmission(submission);
    return 'pending-offline';
  }
}

export async function flushPendingSubmissions(): Promise<number> {
  if (!isFirebaseConfigured()) return 0;
  const db = getFirebaseDb();
  if (!db) return 0;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;

  const queue = loadPendingQueue();
  const entries = Object.entries(queue);
  if (entries.length === 0) return 0;

  let flushed = 0;
  for (const [key, submission] of entries) {
    try {
      const ref = doc(db, 'tests', submission.testCode, 'submissions', submission.deviceSessionId);
      await setDoc(ref, submission);
      delete queue[key];
      flushed++;
    } catch {
      // Mantener en cola para el siguiente intento
    }
  }
  savePendingQueue(queue);
  return flushed;
}

// --- Validación y exportación/importación JSON (v1, v2 y lote de clase) ---

function isValidRecordedPoint(pt: unknown): pt is RecordedPoint {
  if (!pt || typeof pt !== 'object') return false;
  const p = pt as Record<string, unknown>;
  return (
    typeof p.x === 'number' &&
    Number.isFinite(p.x) &&
    typeof p.y === 'number' &&
    Number.isFinite(p.y) &&
    typeof p.t === 'number' &&
    Number.isFinite(p.t)
  );
}

function isValidRecordedStroke(stroke: unknown): stroke is RecordedStroke {
  if (!stroke || typeof stroke !== 'object') return false;
  const s = stroke as Record<string, unknown>;
  if (!Array.isArray(s.points) || !s.points.every(isValidRecordedPoint)) return false;
  if (s.status !== undefined && s.status !== 'completed' && s.status !== 'error') return false;
  if (
    s.strokeIndex !== undefined &&
    (typeof s.strokeIndex !== 'number' || !Number.isFinite(s.strokeIndex))
  ) {
    return false;
  }
  return true;
}

export function validateCompletedRecordsList(candidateList: unknown): CompletedLetterRecord[] | null {
  if (!Array.isArray(candidateList)) return null;

  const valid: CompletedLetterRecord[] = [];
  for (const item of candidateList) {
    if (!item || typeof item !== 'object') return null;
    const rec = item as Record<string, unknown>;
    if (typeof rec.char !== 'string' || rec.char.length === 0) return null;
    if (typeof rec.accuracy !== 'number' || !Number.isFinite(rec.accuracy)) return null;
    if (typeof rec.durationMs !== 'number' || !Number.isFinite(rec.durationMs) || rec.durationMs < 0) {
      return null;
    }
    if (!Array.isArray(rec.strokes) || !rec.strokes.every(isValidRecordedStroke)) return null;

    const category: PracticeCategory =
      rec.category === 'print-uppercase' ? 'print-uppercase' : 'print-lowercase';
    const completedAt =
      typeof rec.completedAt === 'number' && Number.isFinite(rec.completedAt)
        ? rec.completedAt
        : Date.now();
    const id =
      typeof rec.id === 'string' && rec.id.length > 0
        ? rec.id
        : `${completedAt}-${Math.random().toString(36).slice(2, 7)}`;

    valid.push({
      id,
      char: rec.char,
      category,
      accuracy: Math.max(0, Math.min(100, Math.round(rec.accuracy))),
      completedAt,
      durationMs: rec.durationMs,
      strokes: rec.strokes.map((st) => ({
        points: st.points.map((pt) => ({ x: pt.x, y: pt.y, t: pt.t })),
        ...(st.status ? { status: st.status } : {}),
        ...(typeof st.strokeIndex === 'number' ? { strokeIndex: st.strokeIndex } : {}),
        ...(st.reason ? { reason: st.reason } : {}),
      })),
    });
  }
  return valid;
}

function validateStudentIdentity(raw: unknown): StudentIdentity | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const s = raw as Record<string, unknown>;
  if (typeof s.firstName !== 'string' || typeof s.lastName !== 'string') return undefined;
  const firstName = s.firstName.trim();
  const lastName = s.lastName.trim();
  if (!firstName && !lastName) return undefined;
  return {
    firstName,
    lastName,
    normalizedFullName:
      typeof s.normalizedFullName === 'string' && s.normalizedFullName
        ? s.normalizedFullName
        : normalizeStudentName(firstName, lastName),
  };
}

function validateInProgressAttempts(raw: unknown): InProgressAttempt[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const valid: InProgressAttempt[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.char !== 'string' || !obj.char) continue;
    if (!Array.isArray(obj.strokes) || !obj.strokes.every(isValidRecordedStroke)) continue;
    valid.push({
      char: obj.char,
      category: obj.category === 'print-uppercase' ? 'print-uppercase' : 'print-lowercase',
      strokes: obj.strokes.map((st) => ({
        points: st.points.map((pt) => ({ x: pt.x, y: pt.y, t: pt.t })),
        ...(st.status ? { status: st.status } : {}),
        ...(typeof st.strokeIndex === 'number' ? { strokeIndex: st.strokeIndex } : {}),
        ...(st.reason ? { reason: st.reason } : {}),
      })),
      updatedAt:
        typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
          ? obj.updatedAt
          : Date.now(),
    });
  }
  return valid.length > 0 ? valid : undefined;
}

export interface ParsedSessionImport {
  kind: 'single-student' | 'class-batch';
  submissions: StudentSubmission[];
  records: CompletedLetterRecord[];
  testCode?: string;
  teacherId?: string;
  testTitle?: string;
}

export function parsePracticeImportPayload(raw: unknown): ParsedSessionImport | null {
  if (!raw || typeof raw !== 'object') return null;

  // Caso 1: Exportación de lote completo de clase (ClassBatchExport)
  if (!Array.isArray(raw) && 'submissions' in raw && Array.isArray((raw as ClassBatchExport).submissions)) {
    const batch = raw as Partial<ClassBatchExport>;
    const validSubs: StudentSubmission[] = [];
    for (const sub of batch.submissions || []) {
      if (!sub || typeof sub !== 'object') continue;
      const records = validateCompletedRecordsList(sub.records);
      const student = validateStudentIdentity(sub.student);
      if (!records || !student) continue;
      const testCode = typeof sub.testCode === 'string' ? sub.testCode : batch.test?.code || 'LOCAL';
      const teacherId = typeof sub.teacherId === 'string' ? sub.teacherId : batch.teacherId || 'local';
      const deviceSessionId =
        typeof sub.deviceSessionId === 'string' && sub.deviceSessionId
          ? sub.deviceSessionId
          : typeof sub.id === 'string' && sub.id
            ? sub.id
            : generateDeviceSessionId();
      validSubs.push({
        id: deviceSessionId,
        testId: typeof sub.testId === 'string' ? sub.testId : testCode,
        testCode,
        teacherId,
        student,
        records,
        ...(validateInProgressAttempts(sub.inProgressAttempts)
          ? { inProgressAttempts: validateInProgressAttempts(sub.inProgressAttempts) }
          : {}),
        submittedAt: typeof sub.submittedAt === 'number' ? sub.submittedAt : Date.now(),
        updatedAt: typeof sub.updatedAt === 'number' ? sub.updatedAt : Date.now(),
        deviceSessionId,
      });
    }
    if (validSubs.length === 0) return null;
    return {
      kind: 'class-batch',
      submissions: validSubs,
      records: validSubs.flatMap((s) => s.records),
      testCode: batch.test?.code,
      teacherId: batch.teacherId,
      testTitle: batch.test?.title,
    };
  }

  // Caso 2: Exportación individual v1, v2 o array directo
  const obj = !Array.isArray(raw) ? (raw as Partial<PracticeSessionExport>) : null;
  const candidateList = obj && 'records' in obj ? obj.records : raw;
  const records = validateCompletedRecordsList(candidateList);
  const inProgressAttempts = obj ? validateInProgressAttempts(obj.inProgressAttempts) : undefined;

  if (!records || (records.length === 0 && !inProgressAttempts)) {
    return null;
  }

  const student = obj ? validateStudentIdentity(obj.student) : undefined;
  const testCode = obj && typeof obj.testCode === 'string' ? normalizeTestCode(obj.testCode) : undefined;
  const teacherId = obj && typeof obj.teacherId === 'string' ? obj.teacherId : undefined;
  const testTitle = obj && typeof obj.testTitle === 'string' ? obj.testTitle : undefined;
  const deviceSessionId =
    obj && typeof obj.deviceSessionId === 'string' && obj.deviceSessionId
      ? obj.deviceSessionId
      : generateDeviceSessionId();

  const effectiveStudent: StudentIdentity = student ?? {
    firstName: 'Alumno',
    lastName: 'Importado',
    normalizedFullName: 'importado, alumno',
  };

  const now = Date.now();
  const submission: StudentSubmission = {
    id: deviceSessionId,
    testId: obj && typeof obj.testId === 'string' ? obj.testId : testCode || 'LOCAL',
    testCode: testCode || 'LOCAL',
    teacherId: teacherId || 'local',
    student: effectiveStudent,
    records,
    ...(inProgressAttempts ? { inProgressAttempts } : {}),
    submittedAt: records[0]?.completedAt || now,
    updatedAt: records[records.length - 1]?.completedAt || now,
    deviceSessionId,
  };

  return {
    kind: 'single-student',
    submissions: [submission],
    records,
    testCode,
    teacherId,
    testTitle,
  };
}

export function buildStudentExportFilename(
  student?: StudentIdentity | null,
  testCode?: string | null
): string {
  const safe = (str: string) =>
    str
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');

  const codePart = testCode ? safe(testCode) : new Date().toISOString().slice(0, 10);
  const namePart = student
    ? safe(`${student.lastName}_${student.firstName}`) || 'alumno'
    : 'sesion';
  return `graphy-iedu-${codePart}-${namePart}.json`;
}
