import React, { useState, useEffect, useRef } from 'react';
import { WritingPractice, WritingPracticeRef } from '../WritingPractice';
import { getLettersByCategory, LetterData } from '../letters';
import { ConfettiCanvas } from '../components/ConfettiCanvas';
import { PracticeHistorySidebar } from '../components/PracticeHistorySidebar';
import { StrokeReplayModal } from '../components/StrokeReplayModal';
import {
  CompletedLetterRecord,
  PracticeSessionExport,
  RecordedPoint,
  RecordedStroke,
} from '../types/practiceHistory';
import './Practice.css';

const HISTORY_STORAGE_KEY = 'graphy-iedu:practice-history:v1';

function loadSavedHistory(): CompletedLetterRecord[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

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
  if (s.strokeIndex !== undefined && (typeof s.strokeIndex !== 'number' || !Number.isFinite(s.strokeIndex))) {
    return false;
  }
  return true;
}

function parseImportedRecords(raw: unknown): CompletedLetterRecord[] | null {
  let candidateList: unknown = raw;
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && 'records' in raw) {
    candidateList = (raw as { records: unknown }).records;
  }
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

    const category =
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

export const PracticeScreen: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<'print-lowercase' | 'print-uppercase'>('print-lowercase');
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [confettiBurst, setConfettiBurst] = useState<number>(0);
  const [toast, setToast] = useState<{ text: string; type: 'error' | 'success' } | null>(null);
  const [accuracy, setAccuracy] = useState<number>(100);
  const [isLetterCompleted, setIsLetterCompleted] = useState<boolean>(false);

  // Historial de sesión persistente y grabación seleccionada para reproducción
  const [historyRecords, setHistoryRecords] = useState<CompletedLetterRecord[]>(loadSavedHistory);
  const [replayRecord, setReplayRecord] = useState<CompletedLetterRecord | null>(null);

  const practiceRef = useRef<WritingPracticeRef>(null);
  const toastTimeoutRef = useRef<number | null>(null);

  const currentLetters: LetterData[] = getLettersByCategory(selectedCategory);
  const currentLetter = currentLetters[currentIndex];

  const showToast = (text: string, type: 'error' | 'success') => {
    setToast({ text, type });
    if (toastTimeoutRef.current) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3000);
  };

  // Guardar historial en localStorage cada vez que se añade, importa o limpia
  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(historyRecords));
    } catch {
      // Ignorar errores de almacenamiento
    }
  }, [historyRecords]);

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

  const handleStrokeError = () => {
    showToast('Te has salido del trazo!', 'error');
  };

  const handleComplete = (
    finalAccuracy: number,
    recordedStrokes: RecordedStroke[],
    durationMs: number
  ) => {
    setAccuracy(finalAccuracy);
    setIsLetterCompleted(true);
    setConfettiBurst((n) => n + 1);

    if (currentLetter) {
      const newRecord: CompletedLetterRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        char: currentLetter.char,
        category: selectedCategory,
        accuracy: finalAccuracy,
        completedAt: Date.now(),
        durationMs,
        strokes: recordedStrokes,
      };
      setHistoryRecords((prev) => [...prev, newRecord]);
    }
  };

  const handleExportSession = () => {
    if (historyRecords.length === 0) return;
    const payload: PracticeSessionExport = {
      version: 1,
      exportedAt: Date.now(),
      records: historyRecords,
    };
    const json = JSON.stringify(payload, null, 2);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `graphy-iedu-sesion-${dateStamp}.json`;

    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    showToast(`Sesión exportada (${historyRecords.length} ${historyRecords.length === 1 ? 'letra' : 'letras'})`, 'success');
  };

  const handleImportSession = async (file: File) => {
    try {
      const text = await file.text();
      const parsedJson = JSON.parse(text);
      const imported = parseImportedRecords(parsedJson);
      if (!imported || imported.length === 0) {
        showToast('El archivo no contiene reproducciones de sesión válidas.', 'error');
        return;
      }

      const existingIds = new Set(historyRecords.map((r) => r.id));
      const newRecords = imported.filter((r) => !existingIds.has(r.id));

      if (newRecords.length === 0) {
        showToast('Todas las reproducciones del archivo ya estaban en la sesión.', 'success');
        return;
      }

      setHistoryRecords((prev) => [...prev, ...newRecords]);
      showToast(
        `Importadas ${newRecords.length} ${newRecords.length === 1 ? 'reproducción' : 'reproducciones'}`,
        'success'
      );
    } catch {
      showToast('Error al leer el archivo JSON de sesión.', 'error');
    }
  };

  const handleResetSession = () => {
    setHistoryRecords([]);
    setReplayRecord(null);
    setToast(null);
    setIsLetterCompleted(false);
    setAccuracy(100);
    try {
      window.localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Ignorar errores de almacenamiento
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

  if (!currentLetter) {
    return null;
  }

  const accuracyStatusClass =
    accuracy >= 80 ? 'high' : accuracy >= 50 ? 'medium' : 'low';

  return (
    <div className="practice-screen">
      <ConfettiCanvas burstTrigger={confettiBurst} />

      <header className="practice-header">
        <div className="category-selector">
          <button
            type="button"
            className={`category-btn ${selectedCategory === 'print-lowercase' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('print-lowercase')}
          >
            Minúsculas
          </button>
          <button
            type="button"
            className={`category-btn ${selectedCategory === 'print-uppercase' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('print-uppercase')}
          >
            Mayúsculas
          </button>
        </div>

        <div className="practice-controls">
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
        onClose={() => setReplayRecord(null)}
      />
    </div>
  );
};

export const Practice = PracticeScreen;
export default PracticeScreen;
