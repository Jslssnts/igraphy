import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { QRCodeSVG } from 'qrcode.react';
import { StrokeReplayModal } from '../components/StrokeReplayModal';
import {
  ClassBatchExport,
  ClassroomTest,
  CompletedLetterRecord,
  formatStudentDisplayName,
  PracticeCategory,
  StudentSubmission,
} from '../types/practiceHistory';
import {
  createClassroomTest,
  parsePracticeImportPayload,
  registerTeacherWithEmail,
  setTestActiveStatus,
  signInTeacherWithEmail,
  signInTeacherWithGoogle,
  signOutTeacher,
  subscribeTeacherAuth,
  subscribeTeacherTests,
  subscribeTestSubmissions,
} from '../services/classroomService';
import { isFirebaseConfigured } from '../services/firebaseClient';
import './TeacherDashboard.css';

export const TeacherDashboard: React.FC = () => {
  const firebaseEnabled = isFirebaseConfigured();

  // Auth state
  const [teacherUser, setTeacherUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(!firebaseEnabled);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [teacherNameInput, setTeacherNameInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Tests & submissions
  const [tests, setTests] = useState<ClassroomTest[]>([]);
  const [selectedTestCode, setSelectedTestCode] = useState<string | null>(null);
  const [cloudSubmissions, setCloudSubmissions] = useState<StudentSubmission[]>([]);
  const [importedSubmissions, setImportedSubmissions] = useState<StudentSubmission[]>([]);

  // Create test form
  const [newTestTitle, setNewTestTitle] = useState('');
  const [newTestCategory, setNewTestCategory] = useState<PracticeCategory>('print-lowercase');
  const [newTestPrefix, setNewTestPrefix] = useState('AULA');
  const [creatingTest, setCreatingTest] = useState(false);

  // Filters & UI state
  const [searchQuery, setSearchQuery] = useState('');
  const [letterFilter, setLetterFilter] = useState('ALL');
  const [accuracyFilter, setAccuracyFilter] = useState<'all' | 'low' | 'high'>('all');
  const [isDragOver, setIsDragOver] = useState(false);
  const [notice, setNotice] = useState<{ text: string; kind: 'info' | 'success' | 'error' } | null>(
    null
  );
  const [replayTarget, setReplayTarget] = useState<{
    record: CompletedLetterRecord;
    studentName: string;
    testTitle?: string;
  } | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!firebaseEnabled) {
      setAuthReady(true);
      return;
    }
    const unsub = subscribeTeacherAuth((user) => {
      setTeacherUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, [firebaseEnabled]);

  useEffect(() => {
    if (!firebaseEnabled || !teacherUser) {
      setTests([]);
      return;
    }
    const unsub = subscribeTeacherTests(
      teacherUser.uid,
      (list) => {
        setTests(list);
        setSelectedTestCode((prev) => {
          if (prev && list.some((t) => t.code === prev)) return prev;
          return list[0]?.code ?? null;
        });
      },
      () => {
        setNotice({ text: 'No se pudieron cargar tus pruebas desde Firestore.', kind: 'error' });
      }
    );
    return () => unsub();
  }, [firebaseEnabled, teacherUser]);

  useEffect(() => {
    if (!firebaseEnabled || !teacherUser || !selectedTestCode) {
      setCloudSubmissions([]);
      return;
    }
    const unsub = subscribeTestSubmissions(
      selectedTestCode,
      teacherUser.uid,
      (subs) => setCloudSubmissions(subs),
      () => {
        setNotice({
          text: 'Error al escuchar las entregas de esta prueba.',
          kind: 'error',
        });
      }
    );
    return () => unsub();
  }, [firebaseEnabled, teacherUser, selectedTestCode]);

  const selectedTest = useMemo(
    () => tests.find((t) => t.code === selectedTestCode) ?? null,
    [tests, selectedTestCode]
  );

  // Combinar entregas en la nube con entregas importadas por JSON (aisladas por prueba)
  const mergedSubmissions = useMemo(() => {
    const map = new Map<string, StudentSubmission>();
    for (const sub of cloudSubmissions) {
      map.set(sub.deviceSessionId, sub);
    }
    for (const sub of importedSubmissions) {
      if (!selectedTest || sub.testCode === selectedTest.code || sub.testCode === 'LOCAL') {
        if (!map.has(sub.deviceSessionId)) {
          map.set(sub.deviceSessionId, sub);
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const cmp = a.student.normalizedFullName.localeCompare(b.student.normalizedFullName);
      return cmp !== 0 ? cmp : b.updatedAt - a.updatedAt;
    });
  }, [cloudSubmissions, importedSubmissions, selectedTest]);

  const availableLetters = useMemo(() => {
    const chars = new Set<string>();
    for (const sub of mergedSubmissions) {
      for (const r of sub.records) chars.add(r.char);
    }
    return Array.from(chars).sort();
  }, [mergedSubmissions]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    return mergedSubmissions.filter((sub) => {
      if (q && !sub.student.normalizedFullName.includes(q)) return false;
      if (letterFilter !== 'ALL' && !sub.records.some((r) => r.char === letterFilter)) {
        return false;
      }
      if (accuracyFilter !== 'all' && sub.records.length > 0) {
        const avg = sub.records.reduce((s, r) => s + r.accuracy, 0) / sub.records.length;
        if (accuracyFilter === 'low' && avg >= 75) return false;
        if (accuracyFilter === 'high' && avg < 75) return false;
      }
      return true;
    });
  }, [mergedSubmissions, searchQuery, letterFilter, accuracyFilter]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setNotice(null);
    try {
      if (authMode === 'login') {
        await signInTeacherWithEmail(emailInput, passwordInput);
      } else {
        await registerTeacherWithEmail(emailInput, passwordInput, teacherNameInput);
      }
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : 'No se pudo iniciar sesión.',
        kind: 'error',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setNotice(null);
    try {
      await signInTeacherWithGoogle();
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : 'Error al iniciar sesión con Google.',
        kind: 'error',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCreateTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherUser || !newTestTitle.trim()) return;
    setCreatingTest(true);
    setNotice(null);
    try {
      const created = await createClassroomTest({
        teacherId: teacherUser.uid,
        teacherName: teacherUser.displayName || teacherUser.email || 'Docente',
        title: newTestTitle,
        category: newTestCategory,
        codePrefix: newTestPrefix,
      });
      setSelectedTestCode(created.code);
      setNewTestTitle('');
      setNotice({
        text: `Prueba "${created.title}" creada con código ${created.code}.`,
        kind: 'success',
      });
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : 'No se pudo crear la prueba.',
        kind: 'error',
      });
    } finally {
      setCreatingTest(false);
    }
  };

  const handleToggleTestStatus = async () => {
    if (!selectedTest) return;
    try {
      await setTestActiveStatus(selectedTest.code, !selectedTest.isActive);
      setNotice({
        text: !selectedTest.isActive
          ? `Prueba ${selectedTest.code} reactivada.`
          : `Prueba ${selectedTest.code} cerrada para nuevas entregas.`,
        kind: 'info',
      });
    } catch {
      setNotice({ text: 'No se pudo actualizar el estado de la prueba.', kind: 'error' });
    }
  };

  const getDirectShareUrl = (code: string) => {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}#/?prueba=${encodeURIComponent(code)}`;
  };

  const handleCopyShareUrl = async (code: string) => {
    const url = getDirectShareUrl(code);
    try {
      await navigator.clipboard.writeText(url);
      setNotice({ text: 'Enlace directo para tablets copiado al portapapeles.', kind: 'success' });
    } catch {
      setNotice({ text: `Enlace: ${url}`, kind: 'info' });
    }
  };

  const handleImportFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;

    let addedSubs = 0;
    let skippedForeign = 0;
    let invalidFiles = 0;
    const newlyParsed: StudentSubmission[] = [];

    for (const file of list) {
      try {
        const text = await file.text();
        const json = JSON.parse(text);
        const parsed = parsePracticeImportPayload(json);
        if (!parsed) {
          invalidFiles++;
          continue;
        }

        // Aislamiento entre clases/docentes al importar
        if (
          selectedTest &&
          parsed.testCode &&
          parsed.testCode !== 'LOCAL' &&
          parsed.testCode !== selectedTest.code
        ) {
          skippedForeign++;
          continue;
        }
        if (
          teacherUser &&
          parsed.teacherId &&
          parsed.teacherId !== 'local' &&
          parsed.teacherId !== teacherUser.uid
        ) {
          skippedForeign++;
          continue;
        }

        for (const sub of parsed.submissions) {
          newlyParsed.push(sub);
          addedSubs++;
        }
      } catch {
        invalidFiles++;
      }
    }

    if (newlyParsed.length > 0) {
      setImportedSubmissions((prev) => {
        const map = new Map(prev.map((s) => [s.deviceSessionId, s]));
        for (const sub of newlyParsed) {
          map.set(sub.deviceSessionId, sub);
        }
        return Array.from(map.values());
      });
    }

    const parts: string[] = [];
    if (addedSubs > 0) parts.push(`${addedSubs} sesión(es) importada(s)`);
    if (skippedForeign > 0) {
      parts.push(`${skippedForeign} archivo(s) omitido(s) por pertenecer a otra clase o docente`);
    }
    if (invalidFiles > 0) parts.push(`${invalidFiles} archivo(s) inválido(s)`);

    setNotice({
      text: parts.join(' · ') || 'No se importaron sesiones.',
      kind: addedSubs > 0 ? 'success' : 'error',
    });
  };

  const handleExportClassBatch = () => {
    if (mergedSubmissions.length === 0) return;

    const fallbackTest: ClassroomTest = selectedTest ?? {
      id: 'LOCAL',
      code: 'LOCAL',
      teacherId: teacherUser?.uid || 'local',
      teacherName: teacherUser?.displayName || 'Docente',
      title: 'Sesión de aula importada',
      category: 'print-lowercase',
      isActive: true,
      createdAt: Date.now(),
    };

    const payload: ClassBatchExport = {
      version: 2,
      exportedAt: Date.now(),
      teacherId: teacherUser?.uid || 'local',
      test: fallbackTest,
      submissions: mergedSubmissions,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `graphy-iedu-clase-${fallbackTest.code}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    setNotice({
      text: `Exportada la clase completa (${mergedSubmissions.length} alumnos).`,
      kind: 'success',
    });
  };

  if (!authReady) {
    return (
      <div className="teacher-page">
        <div className="teacher-auth-card">
          <p className="teacher-subtitle">Comprobando sesión docente...</p>
        </div>
      </div>
    );
  }

  // Login docente cuando Firebase está configurado y no hay usuario autenticado
  if (firebaseEnabled && !teacherUser) {
    return (
      <div className="teacher-page">
        <div className="teacher-auth-card">
          <h1 className="teacher-title">Panel Docente</h1>
          <p className="teacher-subtitle">
            Inicia sesión para gestionar tus pruebas de clase y ver únicamente los trazos de tus alumnos.
          </p>

          {notice && <div className={`teacher-notice ${notice.kind}`}>{notice.text}</div>}

          <div className="teacher-auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'login'}
              className={`teacher-auth-tab ${authMode === 'login' ? 'active' : ''}`}
              onClick={() => setAuthMode('login')}
            >
              Entrar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'register'}
              className={`teacher-auth-tab ${authMode === 'register' ? 'active' : ''}`}
              onClick={() => setAuthMode('register')}
            >
              Crear cuenta docente
            </button>
          </div>

          <form className="teacher-form" onSubmit={handleAuthSubmit}>
            {authMode === 'register' && (
              <label className="teacher-label">
                Nombre del docente
                <input
                  type="text"
                  className="teacher-input"
                  value={teacherNameInput}
                  onChange={(e) => setTeacherNameInput(e.target.value)}
                  placeholder="Ej. Prof. Carmen Ruiz"
                  required
                />
              </label>
            )}
            <label className="teacher-label">
              Correo electrónico
              <input
                type="email"
                className="teacher-input"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="docente@colegio.es"
                required
              />
            </label>
            <label className="teacher-label">
              Contraseña
              <input
                type="password"
                className="teacher-input"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                minLength={6}
                required
              />
            </label>
            <button type="submit" className="teacher-btn primary" disabled={authBusy}>
              {authBusy
                ? 'Conectando...'
                : authMode === 'login'
                  ? 'Iniciar sesión'
                  : 'Registrarme como docente'}
            </button>
          </form>

          <button
            type="button"
            className="teacher-btn"
            onClick={handleGoogleSignIn}
            disabled={authBusy}
          >
            Continuar con Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="teacher-page">
      <div className="teacher-shell">
        <div className="teacher-topbar">
          <div>
            <h1 className="teacher-title">Panel Docente · Sesiones de Aula</h1>
            <p className="teacher-subtitle">
              {firebaseEnabled && teacherUser
                ? `Sesión aislada de ${teacherUser.displayName || teacherUser.email}`
                : 'Modo local sin Firebase: importa archivos .json de tus alumnos para revisarlos aquí'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="teacher-btn"
              onClick={handleExportClassBatch}
              disabled={mergedSubmissions.length === 0}
            >
              ⬇ Exportar toda la clase
            </button>
            {firebaseEnabled && teacherUser && (
              <button type="button" className="teacher-btn danger" onClick={() => void signOutTeacher()}>
                Cerrar sesión
              </button>
            )}
          </div>
        </div>

        {!firebaseEnabled && (
          <div className="teacher-notice">
            Firebase no está configurado en <code>.env</code>. Puedes seguir usando el modo 100 % offline
            importando múltiples archivos <code>.json</code> exportados desde las tablets de los alumnos.
          </div>
        )}

        {notice && (
          <div className={`teacher-notice ${notice.kind}`} role="status">
            {notice.text}
          </div>
        )}

        <div className="teacher-grid">
          {/* Columna izquierda: Pruebas del docente */}
          <aside className="teacher-card" aria-label="Pruebas de clase">
            <h2 className="teacher-card-title">Mis pruebas de clase</h2>

            {firebaseEnabled && teacherUser ? (
              <>
                <form className="teacher-form" onSubmit={handleCreateTest}>
                  <label className="teacher-label">
                    Nombre de la prueba / clase
                    <input
                      type="text"
                      className="teacher-input"
                      value={newTestTitle}
                      onChange={(e) => setNewTestTitle(e.target.value)}
                      placeholder="Ej. 1ºA - Minúsculas"
                      maxLength={120}
                      required
                    />
                  </label>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: '0.5rem' }}>
                    <label className="teacher-label">
                      Categoría
                      <select
                        className="teacher-select"
                        value={newTestCategory}
                        onChange={(e) => setNewTestCategory(e.target.value as PracticeCategory)}
                      >
                        <option value="print-lowercase">Minúsculas</option>
                        <option value="print-uppercase">Mayúsculas</option>
                      </select>
                    </label>
                    <label className="teacher-label">
                      Prefijo
                      <input
                        type="text"
                        className="teacher-input"
                        value={newTestPrefix}
                        onChange={(e) => setNewTestPrefix(e.target.value)}
                        maxLength={5}
                        placeholder="1A"
                      />
                    </label>
                  </div>

                  <button type="submit" className="teacher-btn primary" disabled={creatingTest}>
                    {creatingTest ? 'Creando...' : '+ Crear nueva prueba'}
                  </button>
                </form>

                {tests.length === 0 ? (
                  <p className="teacher-subtitle">
                    Todavía no has creado pruebas. Crea una arriba para obtener tu código y QR de aula.
                  </p>
                ) : (
                  <ul className="teacher-tests-list">
                    {tests.map((test) => (
                      <li key={test.code}>
                        <button
                          type="button"
                          className={`teacher-test-item ${test.code === selectedTestCode ? 'active' : ''}`}
                          onClick={() => setSelectedTestCode(test.code)}
                        >
                          <div className="teacher-test-row">
                            <strong style={{ fontSize: '0.9rem', color: '#0f172a' }}>{test.title}</strong>
                            <span className={`teacher-status-dot ${test.isActive ? 'open' : 'closed'}`}>
                              {test.isActive ? 'Activa' : 'Cerrada'}
                            </span>
                          </div>
                          <div className="teacher-test-row">
                            <span className="teacher-code-badge">{test.code}</span>
                            <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                              {test.category === 'print-uppercase' ? 'Mayúsculas' : 'Minúsculas'}
                            </span>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="teacher-subtitle">
                Cuando configures las variables <code>VITE_FIREBASE_*</code>, aquí aparecerán tus pruebas en la
                nube con códigos QR y recepción automática en tiempo real.
              </p>
            )}
          </aside>

          {/* Columna derecha: QR + Importación + Alumnos y Reproducciones */}
          <section className="teacher-card" aria-label="Entregas de alumnos">
            {selectedTest && (
              <div className="teacher-qr-panel">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b' }}>
                    Código para tablets ({selectedTest.title})
                  </span>
                  <div className="teacher-big-code">{selectedTest.code}</div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
                    <button
                      type="button"
                      className="teacher-btn primary"
                      onClick={() => void handleCopyShareUrl(selectedTest.code)}
                    >
                      Copiar enlace directo
                    </button>
                    <button
                      type="button"
                      className="teacher-btn"
                      onClick={handleToggleTestStatus}
                    >
                      {selectedTest.isActive ? 'Cerrar prueba' : 'Reactivar prueba'}
                    </button>
                  </div>
                </div>

                <div className="teacher-qr-box" title="Escanea con las tablets de clase">
                  <QRCodeSVG value={getDirectShareUrl(selectedTest.code)} size={116} />
                </div>
              </div>
            )}

            {/* Zona de importación múltiple de JSONs de tablets */}
            <div
              className={`teacher-dropzone ${isDragOver ? 'drag-over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                if (e.dataTransfer.files?.length) {
                  void handleImportFiles(e.dataTransfer.files);
                }
              }}
            >
              <div>
                <strong style={{ fontSize: '0.86rem', color: '#1e293b' }}>
                  Importar reproducciones desde archivos (.json)
                </strong>
                <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Arrastra aquí varios archivos de tus alumnos o selecciónalos de golpe.
                </div>
              </div>
              <button
                type="button"
                className="teacher-btn"
                onClick={() => importInputRef.current?.click()}
              >
                ⬆ Importar archivos .json
              </button>
              <input
                ref={importInputRef}
                type="file"
                multiple
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleImportFiles(e.target.files);
                  }
                  e.target.value = '';
                }}
              />
            </div>

            {/* Buscador y filtros */}
            <div className="teacher-filters">
              <input
                type="search"
                className="teacher-input"
                style={{ flex: 1, minWidth: '200px' }}
                placeholder="Buscar alumno por nombre o apellidos..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <select
                className="teacher-select"
                value={letterFilter}
                onChange={(e) => setLetterFilter(e.target.value)}
                aria-label="Filtrar por letra"
              >
                <option value="ALL">Todas las letras</option>
                {availableLetters.map((ch) => (
                  <option key={ch} value={ch}>
                    Letra "{ch}"
                  </option>
                ))}
              </select>
              <select
                className="teacher-select"
                value={accuracyFilter}
                onChange={(e) => setAccuracyFilter(e.target.value as 'all' | 'low' | 'high')}
                aria-label="Filtrar por precisión"
              >
                <option value="all">Cualquier precisión</option>
                <option value="high">Alta (≥ 75 %)</option>
                <option value="low">A reforzar (&lt; 75 %)</option>
              </select>
            </div>

            {/* Listado de alumnos */}
            {filteredSubmissions.length === 0 ? (
              <p className="teacher-subtitle" style={{ padding: '1rem 0', textAlign: 'center' }}>
                {mergedSubmissions.length === 0
                  ? 'Aún no hay entregas de alumnos en esta vista.'
                  : 'Ningún alumno coincide con los filtros actuales.'}
              </p>
            ) : (
              <div className="student-submission-list">
                {filteredSubmissions.map((sub) => {
                  const displayName = formatStudentDisplayName(sub.student);
                  const avgAccuracy =
                    sub.records.length > 0
                      ? Math.round(
                          sub.records.reduce((acc, r) => acc + r.accuracy, 0) / sub.records.length
                        )
                      : 0;
                  const totalErrors =
                    sub.records.reduce(
                      (acc, r) => acc + r.strokes.filter((s) => s.status === 'error').length,
                      0
                    ) +
                    (sub.inProgressAttempts?.reduce(
                      (acc, a) => acc + a.strokes.filter((s) => s.status === 'error').length,
                      0
                    ) ?? 0);

                  return (
                    <article key={sub.deviceSessionId} className="student-submission-card">
                      <div className="student-submission-header">
                        <div>
                          <div className="student-submission-name">
                            {sub.student.lastName}, {sub.student.firstName}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            Última actividad:{' '}
                            {new Date(sub.updatedAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>

                        <div className="student-submission-stats">
                          <span className="stat-pill">
                            {sub.records.length}{' '}
                            {sub.records.length === 1 ? 'letra' : 'letras'}
                          </span>
                          <span className={`stat-pill ${avgAccuracy >= 75 ? 'good' : 'warn'}`}>
                            {avgAccuracy}% media
                          </span>
                          {totalErrors > 0 && (
                            <span className="stat-pill err">
                              {totalErrors} {totalErrors === 1 ? 'error' : 'errores'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="student-letters-grid">
                        {sub.records.map((rec) => {
                          const errs = rec.strokes.filter((s) => s.status === 'error').length;
                          return (
                            <button
                              key={rec.id}
                              type="button"
                              className="student-letter-chip"
                              onClick={() =>
                                setReplayTarget({
                                  record: rec,
                                  studentName: displayName,
                                  testTitle: selectedTest?.title,
                                })
                              }
                              title={`Reproducir letra "${rec.char}" de ${displayName}`}
                            >
                              <span className="student-letter-char">{rec.char}</span>
                              <span>{rec.accuracy}%</span>
                              {errs > 0 && <span className="student-letter-err">({errs} err)</span>}
                              <span aria-hidden="true">▶</span>
                            </button>
                          );
                        })}

                        {sub.inProgressAttempts?.map((attempt) => {
                          const errs = attempt.strokes.filter((s) => s.status === 'error').length;
                          const syntheticRecord: CompletedLetterRecord = {
                            id: `partial-${sub.deviceSessionId}-${attempt.char}`,
                            char: attempt.char,
                            category: attempt.category,
                            accuracy: 0,
                            completedAt: attempt.updatedAt,
                            durationMs:
                              attempt.strokes[attempt.strokes.length - 1]?.points.slice(-1)[0]?.t ||
                              300,
                            strokes: attempt.strokes,
                          };
                          return (
                            <button
                              key={syntheticRecord.id}
                              type="button"
                              className="student-letter-chip partial"
                              onClick={() =>
                                setReplayTarget({
                                  record: syntheticRecord,
                                  studentName: displayName,
                                  testTitle: selectedTest?.title,
                                })
                              }
                              title={`Ver intentos en curso de "${attempt.char}"`}
                            >
                              <span className="student-letter-char">{attempt.char}</span>
                              <span>En curso</span>
                              {errs > 0 && <span className="student-letter-err">({errs} err)</span>}
                            </button>
                          );
                        })}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      <StrokeReplayModal
        record={replayTarget?.record ?? null}
        studentName={replayTarget?.studentName}
        testTitle={replayTarget?.testTitle}
        onClose={() => setReplayTarget(null)}
      />
    </div>
  );
};

export default TeacherDashboard;
