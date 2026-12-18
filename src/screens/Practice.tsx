import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { WritingPractice, WritingPracticeRef } from '../WritingPractice';
import { getLettersByCategory, LetterData } from '../letters';
import { ConfettiCanvas } from '../components/ConfettiCanvas';
import { PracticeHistorySidebar } from '../components/PracticeHistorySidebar';
import { StrokeReplayModal } from '../components/StrokeReplayModal';
import {
  ClassroomTest,
  CompletedLetterRecord,
  formatStudentDisplayName,
  InProgressAttempt,
  normalizeStudentName,
  PracticeCategory,
  PracticeSessionExport,
  RecordedStroke,
  StudentIdentity,
  StudentSubmission,
  SyncStatus,
} from '../types/practiceHistory';
import {
  buildStudentExportFilename,
  flushPendingSubmissions,
  generateDeviceSessionId,
  normalizeTestCode,
  parsePracticeImportPayload,
  resolveTestByCode,
  upsertStudentSubmission,
} from '../services/classroomService';
import { isFirebaseConfigured } from '../services/firebaseClient';
import './Practice.css';

const ACTIVE_SESSION_META_KEY = 'graphy-iedu:active-student-meta:v2';

interface ActiveStudentSession {
  deviceSessionId: string;
  student: StudentIdentity;
  mode: 'classroom' | 'free';
  testCode: string | null;
  test: ClassroomTest | null;
}

function getRecordsStorageKey(testCode: string | null, deviceSessionId: string): string {
  return `graphy-iedu:practice:${testCode || 'libre'}:${deviceSessionId}`;
}

function loadActiveSessionMeta(): ActiveStudentSession | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_SESSION_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveStudentSession;
    if (!parsed || typeof parsed.deviceSessionId !== 'string' || !parsed.student) return null;
    return parsed;
  } catch {
    return null;
  }
}

function loadSessionRecords(testCode: string | null, deviceSessionId: string): CompletedLetterRecord[] {
  try {
    const raw = window.localStorage.getItem(getRecordsStorageKey(testCode, deviceSessionId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const PracticeScreen: React.FC = () => {
  const [searchParams] = useSearchParams();
  const urlCode =
    searchParams.get('prueba') ||
    (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('prueba') : null);

  const [activeSession, setActiveSession] = useState<ActiveStudentSession | null>(() => {
    const saved = loadActiveSessionMeta();
    // Si llega por QR con un código distinto al guardado, pedir confirmación/identificación en esa prueba
    if (urlCode && saved && normalizeTestCode(urlCode) !== saved.testCode) {
      return null;
    }
    return saved;
  });

  // Formulario de bienvenida / identificación
  const [formMode, setFormMode] = useState<'classroom' | 'free'>(urlCode ? 'classroom' : 'classroom');
  const [firstNameInput, setFirstNameInput] = useState<string>('');
  const [lastNameInput, setLastNameInput] = useState<string>('');
  const [testCodeInput, setTestCodeInput] = useState<string>(urlCode ? normalizeTestCode(urlCode) : '');
  const [resolvedTestPreview, setResolvedTestPreview] = useState<ClassroomTest | null>(null);
  const [lookupMessage, setLookupMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const [isLookingUpTest, setIsLookingUpTest] = useState<boolean>(false);

  // Estado de práctica
  const [selectedCategory, setSelectedCategory] = useState<PracticeCategory>(
    activeSession?.test?.category || 'print-lowercase'
  );
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [confettiBurst, setConfettiBurst] = useState<number>(0);
  const [toast, setToast] = useState<{ text: string; type: 'error' | 'success' } | null>(null);
  const [accuracy, setAccuracy] = useState<number>(100);
  const [isLetterCompleted, setIsLetterCompleted] = useState<boolean>(false);

  const [historyRecords, setHistoryRecords] = useState<CompletedLetterRecord[]>(() =>
    activeSession ? loadSessionRecords(activeSession.testCode, activeSession.deviceSessionId) : []
  );
  const [inProgressAttempts, setInProgressAttempts] = useState<InProgressAttempt[]>([]);
  const [replayRecord, setReplayRecord] = useState<CompletedLetterRecord | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    isFirebaseConfigured() && activeSession?.mode === 'classroom' ? 'idle' : 'local-only'
  );

  const practiceRef = useRef<WritingPracticeRef>(null);
  const toastTimeoutRef = useRef<number | null>(null);

  const currentLetters: LetterData[] = getLettersByCategory(selectedCategory);
  const currentLetter = currentLetters[currentIndex];

  const showToast = useCallback((text: string, type: 'error' | 'success') => {
    setToast({ text, type });
    if (toastTimeoutRef.current) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  // Resolver automáticamente código de prueba si viene en la URL (?prueba=...)
  useEffect(() => {
    if (!urlCode || activeSession) return;
    const clean = normalizeTestCode(urlCode);
    if (!clean) return;
    setTestCodeInput(clean);
    setFormMode('classroom');

    if (!isFirebaseConfigured()) {
      setLookupMessage({
        text: `Código "${clean}" detectado (modo local sin conexión a la nube).`,
      });
      return;
    }

    let cancelled = false;
    setIsLookingUpTest(true);
    resolveTestByCode(clean).then((res) => {
      if (cancelled) return;
      setIsLookingUpTest(false);
      if (res.ok) {
        setResolvedTestPreview(res.test);
        setLookupMessage({
          text: `Prueba encontrada: "${res.test.title}" (${res.test.teacherName})`,
        });
      } else if (res.reason === 'inactive') {
        setResolvedTestPreview(null);
        setLookupMessage({ text: 'Esta prueba ya ha sido cerrada por el docente.', isError: true });
      } else if (res.reason === 'not-found') {
        setResolvedTestPreview(null);
        setLookupMessage({ text: `No existe ninguna prueba con el código "${clean}".`, isError: true });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [urlCode, activeSession]);

  // Guardar metadatos e historial aislado en localStorage
  useEffect(() => {
    if (!activeSession) return;
    try {
      window.localStorage.setItem(ACTIVE_SESSION_META_KEY, JSON.stringify(activeSession));
      window.localStorage.setItem(
        getRecordsStorageKey(activeSession.testCode, activeSession.deviceSessionId),
        JSON.stringify(historyRecords)
      );
    } catch {
      // Ignorar errores de cuota
    }
  }, [activeSession, historyRecords]);

  // Reintento automático cuando vuelve la conexión en tablets
  useEffect(() => {
    const handleOnline = () => {
      void flushPendingSubmissions().then((count) => {
        if (count > 0) {
          setSyncStatus('synced');
          showToast('Conexión recuperada: práctica enviada al docente.', 'success');
        }
      });
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [showToast]);

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) {
        window.clearTimeout(toastTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setCurrentIndex(0);
    setToast(null);
    setIsLetterCompleted(false);
    setAccuracy(100);
  }, [selectedCategory]);

  const syncSubmissionToClass = useCallback(
    async (
      session: ActiveStudentSession,
      recordsToSync: CompletedLetterRecord[],
      partialAttempts: InProgressAttempt[]
    ) => {
      if (session.mode !== 'classroom' || !session.testCode || !session.test) {
        setSyncStatus('local-only');
        return;
      }
      if (!isFirebaseConfigured()) {
        setSyncStatus('local-only');
        return;
      }

      setSyncStatus('syncing');
      const now = Date.now();
      const submission: StudentSubmission = {
        id: session.deviceSessionId,
        testId: session.test.id,
        testCode: session.test.code,
        teacherId: session.test.teacherId,
        student: session.student,
        records: recordsToSync,
        ...(partialAttempts.length > 0 ? { inProgressAttempts: partialAttempts } : {}),
        submittedAt: recordsToSync[0]?.completedAt || now,
        updatedAt: now,
        deviceSessionId: session.deviceSessionId,
      };

      const status = await upsertStudentSubmission(submission);
      setSyncStatus(status);
    },
    []
  );

  const handleLookupCode = async () => {
    const clean = normalizeTestCode(testCodeInput);
    if (!clean) {
      setLookupMessage({ text: 'Introduce un código de prueba válido.', isError: true });
      return;
    }
    if (!isFirebaseConfigured()) {
      setResolvedTestPreview(null);
      setLookupMessage({
        text: `Modo local sin nube: se usará el código "${clean}" al exportar el archivo.`,
      });
      return;
    }

    setIsLookingUpTest(true);
    const res = await resolveTestByCode(clean);
    setIsLookingUpTest(false);

    if (res.ok) {
      setResolvedTestPreview(res.test);
      setLookupMessage({
        text: `Prueba encontrada: "${res.test.title}" · ${res.test.teacherName}`,
      });
    } else if (res.reason === 'inactive') {
      setResolvedTestPreview(null);
      setLookupMessage({ text: 'Esta prueba está cerrada por el docente.', isError: true });
    } else if (res.reason === 'not-found') {
      setResolvedTestPreview(null);
      setLookupMessage({ text: `No se encontró el código "${clean}". Revísalo con tu docente.`, isError: true });
    } else {
      setResolvedTestPreview(null);
      setLookupMessage({
        text: 'No se pudo comprobar el código ahora. Comprueba la conexión o usa el modo libre.',
        isError: true,
      });
    }
  };

  const handleStartStudentSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const firstName = firstNameInput.trim();
    const lastName = lastNameInput.trim();

    if (formMode === 'classroom' && (!firstName || !lastName)) {
      setLookupMessage({ text: 'Por favor, escribe tu nombre y apellidos para empezar.', isError: true });
      return;
    }

    const effectiveFirst = firstName || 'Práctica';
    const effectiveLast = lastName || 'Libre';
    const student: StudentIdentity = {
      firstName: effectiveFirst,
      lastName: effectiveLast,
      normalizedFullName: normalizeStudentName(effectiveFirst, effectiveLast),
    };

    const deviceSessionId = generateDeviceSessionId();

    if (formMode === 'free') {
      const nextSession: ActiveStudentSession = {
        deviceSessionId,
        student,
        mode: 'free',
        testCode: null,
        test: null,
      };
      setActiveSession(nextSession);
      setHistoryRecords([]);
      setInProgressAttempts([]);
      setSyncStatus('local-only');
      return;
    }

    const cleanCode = normalizeTestCode(testCodeInput);
    if (!cleanCode) {
      setLookupMessage({ text: 'Introduce el código de prueba que te dio tu docente.', isError: true });
      return;
    }

    let resolvedTest: ClassroomTest | null =
      resolvedTestPreview && resolvedTestPreview.code === cleanCode ? resolvedTestPreview : null;

    if (!resolvedTest && isFirebaseConfigured()) {
      setIsLookingUpTest(true);
      const res = await resolveTestByCode(cleanCode);
      setIsLookingUpTest(false);
      if (!res.ok) {
        setLookupMessage({
          text:
            res.reason === 'inactive'
              ? 'Esta prueba ya está cerrada.'
              : `No se encontró ninguna prueba activa con el código "${cleanCode}".`,
          isError: true,
        });
        return;
      }
      resolvedTest = res.test;
    }

    const nextSession: ActiveStudentSession = {
      deviceSessionId,
      student,
      mode: 'classroom',
      testCode: cleanCode,
      test: resolvedTest,
    };

    setActiveSession(nextSession);
    if (resolvedTest?.category) {
      setSelectedCategory(resolvedTest.category);
    }
    setHistoryRecords([]);
    setInProgressAttempts([]);
    setCurrentIndex(0);
    setSyncStatus(isFirebaseConfigured() && resolvedTest ? 'idle' : 'local-only');
  };

  const handleSwitchStudent = () => {
    setActiveSession(null);
    setHistoryRecords([]);
    setInProgressAttempts([]);
    setReplayRecord(null);
    setToast(null);
    setIsLetterCompleted(false);
    setAccuracy(100);
    setFirstNameInput('');
    setLastNameInput('');
    try {
      window.localStorage.removeItem(ACTIVE_SESSION_META_KEY);
    } catch {
      // Ignorar
    }
  };

  const handleStrokeError = () => {
    showToast('Te has salido del trazo!', 'error');
  };

  const handleAttemptUpdate = (attemptedStrokes: RecordedStroke[]) => {
    if (!currentLetter) return;
    setInProgressAttempts((prev) => {
      const filtered = prev.filter((item) => item.char !== currentLetter.char);
      if (attemptedStrokes.length === 0) return filtered;
      return [
        ...filtered,
        {
          char: currentLetter.char,
          category: selectedCategory,
          strokes: attemptedStrokes,
          updatedAt: Date.now(),
        },
      ];
    });
  };

  const handleComplete = (
    finalAccuracy: number,
    recordedStrokes: RecordedStroke[],
    durationMs: number
  ) => {
    setAccuracy(finalAccuracy);
    setIsLetterCompleted(true);
    setConfettiBurst((n) => n + 1);

    if (!currentLetter) return;

    const newRecord: CompletedLetterRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      char: currentLetter.char,
      category: selectedCategory,
      accuracy: finalAccuracy,
      completedAt: Date.now(),
      durationMs,
      strokes: recordedStrokes,
    };

    const nextRecords = [...historyRecords, newRecord];
    const nextInProgress = inProgressAttempts.filter((a) => a.char !== currentLetter.char);

    setHistoryRecords(nextRecords);
    setInProgressAttempts(nextInProgress);

    if (activeSession) {
      void syncSubmissionToClass(activeSession, nextRecords, nextInProgress);
    }
  };

  const handleManualSync = () => {
    if (!activeSession) return;
    void syncSubmissionToClass(activeSession, historyRecords, inProgressAttempts);
  };

  const handleExportSession = () => {
    if (historyRecords.length === 0 && inProgressAttempts.length === 0) return;

    const payload: PracticeSessionExport = {
      version: 2,
      exportedAt: Date.now(),
      ...(activeSession?.test ? { testId: activeSession.test.id, testTitle: activeSession.test.title, teacherId: activeSession.test.teacherId } : {}),
      ...(activeSession?.testCode ? { testCode: activeSession.testCode } : {}),
      ...(activeSession?.student ? { student: activeSession.student } : {}),
      ...(activeSession?.deviceSessionId ? { deviceSessionId: activeSession.deviceSessionId } : {}),
      records: historyRecords,
      ...(inProgressAttempts.length > 0 ? { inProgressAttempts } : {}),
    };

    const json = JSON.stringify(payload, null, 2);
    const filename = buildStudentExportFilename(activeSession?.student, activeSession?.testCode);

    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    showToast(`Sesión exportada (${historyRecords.length} letras)`, 'success');
  };

  const handleImportSession = async (file: File) => {
    try {
      const text = await file.text();
      const parsedJson = JSON.parse(text);
      const parsed = parsePracticeImportPayload(parsedJson);
      if (!parsed || parsed.records.length === 0) {
        showToast('El archivo no contiene reproducciones de sesión válidas.', 'error');
        return;
      }

      const existingIds = new Set(historyRecords.map((r) => r.id));
      const newRecords = parsed.records.filter((r) => !existingIds.has(r.id));

      if (newRecords.length === 0) {
        showToast('Todas las reproducciones del archivo ya estaban cargadas.', 'success');
        return;
      }

      setHistoryRecords((prev) => [...prev, ...newRecords]);
      showToast(`Importadas ${newRecords.length} reproducciones`, 'success');
    } catch {
      showToast('Error al leer el archivo JSON de sesión.', 'error');
    }
  };

  const handleResetSession = () => {
    setHistoryRecords([]);
    setInProgressAttempts([]);
    setReplayRecord(null);
    setToast(null);
    setIsLetterCompleted(false);
    setAccuracy(100);
    if (activeSession) {
      try {
        window.localStorage.removeItem(
          getRecordsStorageKey(activeSession.testCode, activeSession.deviceSessionId)
        );
      } catch {
        // Ignorar
      }
    }
    practiceRef.current?.reset();
  };

  const handleNext = () => {
    setToast(null);
    setIsLetterCompleted(false);
    setAccuracy(100);
    setCurrentIndex((prev) => (prev + 1) % currentLetters.length);
  };

  const handlePrev = () => {
    setToast(null);
    setIsLetterCompleted(false);
    setAccuracy(100);
    setCurrentIndex((prev) => (prev - 1 + currentLetters.length) % currentLetters.length);
  };

  const handleClear = () => {
    setToast(null);
    setIsLetterCompleted(false);
    setAccuracy(100);
    practiceRef.current?.reset();
  };

  // Pantalla de identificación del alumno antes de trazar
  if (!activeSession) {
    return (
      <div className="practice-onboarding-page">
        <form className="practice-onboarding-card" onSubmit={handleStartStudentSession}>
          <div className="onboarding-badge">Modo Aula · Tablets</div>
          <h1 className="onboarding-title">¡Hola! Vamos a practicar las letras</h1>
          <p className="onboarding-subtitle">
            Escribe tu nombre y apellidos para que tu profesor/a pueda ver tus trazos.
          </p>

          <div className="onboarding-mode-tabs" role="tablist" aria-label="Modo de práctica">
            <button
              type="button"
              role="tab"
              aria-selected={formMode === 'classroom'}
              className={`onboarding-tab ${formMode === 'classroom' ? 'active' : ''}`}
              onClick={() => {
                setFormMode('classroom');
                setLookupMessage(null);
              }}
            >
              Con código de clase
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={formMode === 'free'}
              className={`onboarding-tab ${formMode === 'free' ? 'active' : ''}`}
              onClick={() => {
                setFormMode('free');
                setLookupMessage(null);
              }}
            >
              Práctica libre (sin código)
            </button>
          </div>

          {formMode === 'classroom' && (
            <div className="onboarding-code-box">
              <label className="onboarding-label" htmlFor="student-test-code">
                Código de prueba del docente
              </label>
              <div className="onboarding-code-row">
                <input
                  id="student-test-code"
                  type="text"
                  className="onboarding-input code"
                  value={testCodeInput}
                  onChange={(e) => {
                    setTestCodeInput(normalizeTestCode(e.target.value));
                    setResolvedTestPreview(null);
                  }}
                  placeholder="Ej. AULA-7K2M9"
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="onboarding-check-btn"
                  onClick={handleLookupCode}
                  disabled={isLookingUpTest}
                >
                  {isLookingUpTest ? 'Buscando...' : 'Comprobar'}
                </button>
              </div>
              {lookupMessage && (
                <p
                  className={`onboarding-lookup-msg ${lookupMessage.isError ? 'error' : 'ok'}`}
                  role="status"
                >
                  {lookupMessage.text}
                </p>
              )}
            </div>
          )}

          <div className="onboarding-fields-grid">
            <label className="onboarding-label">
              Nombre {formMode === 'classroom' ? '*' : '(opcional)'}
              <input
                type="text"
                className="onboarding-input"
                value={firstNameInput}
                onChange={(e) => setFirstNameInput(e.target.value)}
                placeholder="Ej. Lucía"
                maxLength={60}
                required={formMode === 'classroom'}
              />
            </label>

            <label className="onboarding-label">
              Apellidos {formMode === 'classroom' ? '*' : '(opcional)'}
              <input
                type="text"
                className="onboarding-input"
                value={lastNameInput}
                onChange={(e) => setLastNameInput(e.target.value)}
                placeholder="Ej. García Pérez"
                maxLength={80}
                required={formMode === 'classroom'}
              />
            </label>
          </div>

          <button type="submit" className="onboarding-submit-btn" disabled={isLookingUpTest}>
            Empezar a practicar →
          </button>
        </form>
      </div>
    );
  }

  if (!currentLetter) {
    return null;
  }

  const accuracyStatusClass =
    accuracy >= 80 ? 'high' : accuracy >= 50 ? 'medium' : 'low';
  const studentDisplayName = formatStudentDisplayName(activeSession.student);
  const categoryLockedByTest = Boolean(activeSession.test);

  return (
    <div className="practice-screen">
      <ConfettiCanvas burstTrigger={confettiBurst} />

      <header className="practice-header">
        <div className="category-selector">
          <button
            type="button"
            className={`category-btn ${selectedCategory === 'print-lowercase' ? 'active' : ''}`}
            onClick={() => !categoryLockedByTest && setSelectedCategory('print-lowercase')}
            disabled={categoryLockedByTest && selectedCategory !== 'print-lowercase'}
          >
            Minúsculas
          </button>
          <button
            type="button"
            className={`category-btn ${selectedCategory === 'print-uppercase' ? 'active' : ''}`}
            onClick={() => !categoryLockedByTest && setSelectedCategory('print-uppercase')}
            disabled={categoryLockedByTest && selectedCategory !== 'print-uppercase'}
          >
            Mayúsculas
          </button>

          <div className="student-chip" title={activeSession.test?.title || 'Sesión activa'}>
            <span className="student-chip-name">{studentDisplayName}</span>
            {activeSession.testCode && (
              <span className="student-chip-code">{activeSession.testCode}</span>
            )}
            <button
              type="button"
              className="student-switch-btn"
              onClick={handleSwitchStudent}
              title="Cerrar turno de este alumno para que practique otro en esta tablet"
            >
              Cambiar de alumno
            </button>
          </div>
        </div>

        <div className="practice-controls">
          {activeSession.mode === 'classroom' && isFirebaseConfigured() && (
            <button
              type="button"
              className="control-btn sync"
              onClick={handleManualSync}
              disabled={syncStatus === 'syncing' || (historyRecords.length === 0 && inProgressAttempts.length === 0)}
              title="Enviar manualmente todos los trazos actuales a tu docente"
            >
              {syncStatus === 'syncing' ? 'Enviando...' : 'Enviar al docente'}
            </button>
          )}
          <button
            type="button"
            className={`control-btn ${showGuides ? 'active' : ''}`}
            onClick={() => setShowGuides(!showGuides)}
          >
            {showGuides ? 'Ocultar guías' : 'Mostrar guías'}
          </button>
          <button type="button" className="control-btn" onClick={handleClear}>
            Borrar
          </button>
          <button
            type="button"
            className="control-btn danger"
            onClick={handleResetSession}
            title="Borrar el historial guardado y reiniciar la sesión"
          >
            Reiniciar sesión
          </button>
        </div>
      </header>

      <div className="practice-body">
        <PracticeHistorySidebar
          records={historyRecords}
          selectedRecordId={replayRecord?.id ?? null}
          studentName={studentDisplayName}
          testCode={activeSession.testCode}
          syncStatus={syncStatus}
          onSelectRecord={(rec) => setReplayRecord(rec)}
          onExportSession={handleExportSession}
          onImportSession={handleImportSession}
        />

        <main className="practice-main">
          <div
            className={`accuracy-badge ${accuracyStatusClass} ${isLetterCompleted ? 'completed' : ''}`}
            aria-live="polite"
          >
            <span className="accuracy-label">
              {isLetterCompleted ? 'Precisión conseguida' : 'Precisión'}
            </span>
            <span className="accuracy-value">{accuracy}%</span>
          </div>

          <button type="button" className="nav-arrow prev" onClick={handlePrev} aria-label="Letra anterior">
            &#8592;
          </button>

          <div className="canvas-center-wrapper">
            <WritingPractice
              ref={practiceRef}
              letter={currentLetter}
              showGuides={showGuides}
              onComplete={handleComplete}
              onStrokeError={handleStrokeError}
              onAttemptUpdate={handleAttemptUpdate}
              onAccuracyChange={(newAcc) => {
                setAccuracy(newAcc);
              }}
            />
          </div>

          <button type="button" className="nav-arrow next" onClick={handleNext} aria-label="Siguiente letra">
            &#8594;
          </button>
        </main>
      </div>

      <footer className="practice-footer">
        <div className="letter-strip">
          {currentLetters.map((item, idx) => (
            <button
              type="button"
              key={item.char}
              className={`strip-item ${idx === currentIndex ? 'active' : ''}`}
              onClick={() => {
                setToast(null);
                setIsLetterCompleted(false);
                setAccuracy(100);
                setCurrentIndex(idx);
              }}
            >
              {item.char}
            </button>
          ))}
        </div>
      </footer>

      {toast && (
        <div
          className={toast.type === 'error' ? 'error-toast' : 'success-toast'}
          role={toast.type === 'error' ? 'alert' : 'status'}
        >
          {toast.text}
        </div>
      )}

      <StrokeReplayModal
        record={replayRecord}
        studentName={studentDisplayName}
        testTitle={activeSession.test?.title}
        onClose={() => setReplayRecord(null)}
      />
    </div>
  );
};

export const Practice = PracticeScreen;
export default PracticeScreen;
