import React, { useState, useRef, useEffect, useMemo } from 'react';
import WritingPractice from '../WritingPractice';
import { Letters } from '../letters';
import { ConfettiCanvas } from '../components/ConfettiCanvas';
import './Practice.css';

export type LetterType = 'uppercase' | 'lowercase' | 'print' | 'printlower';
type PracticePhase = 'setup' | 'playing' | 'finished';

const LETTER_TYPE_OPTIONS: { value: LetterType; label: string }[] = [
  { value: 'uppercase', label: 'Mayúsculas (uppercase)' },
  { value: 'lowercase', label: 'Minúsculas (lowercase)' },
  { value: 'print', label: 'Imprenta mayúscula (print)' },
  { value: 'printlower', label: 'Imprenta minúscula (printlower)' },
];

const UPPER_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const LOWER_ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');

function getAlphabetForType(type: LetterType): string[] {
  const base = type === 'uppercase' || type === 'print' ? UPPER_ALPHABET : LOWER_ALPHABET;
  const group = Letters[type] as Record<string, unknown>;
  return base.filter((ch) => Boolean(group?.[ch]));
}

export const PracticeScreen = () => {
  const [letterType, setLetterType] = useState<LetterType>('uppercase');
  const [phase, setPhase] = useState<PracticePhase>('setup');
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [burstTrigger, setBurstTrigger] = useState<number>(0);
  const [confettiCount, setConfettiCount] = useState<number>(95);
  const [feedback, setFeedback] = useState<{ text: string; warning?: boolean }>({ text: '' });

  const advanceTimerRef = useRef<number | null>(null);
  const advancingRef = useRef<boolean>(false);

  const alphabet = useMemo(() => getAlphabetForType(letterType), [letterType]);
  const currentLetter = alphabet[currentIndex] ?? alphabet[0] ?? 'A';

  const clearPendingAdvance = () => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    advancingRef.current = false;
  };

  useEffect(() => {
    return () => clearPendingAdvance();
  }, []);

  const handleStart = () => {
    clearPendingAdvance();
    setCurrentIndex(0);
    setFeedback({ text: '' });
    setPhase('playing');
  };

  const handleBackToSetup = () => {
    clearPendingAdvance();
    setFeedback({ text: '' });
    setPhase('setup');
  };

  const handleCompleteLetter = () => {
    if (advancingRef.current) return;
    advancingRef.current = true;

    const isLast = currentIndex + 1 >= alphabet.length;
    setConfettiCount(isLast ? 150 : 95);
    setBurstTrigger((n) => n + 1);

    if (isLast) {
      setFeedback({ text: `¡Genial! Has completado la "${currentLetter}" y todo el abecedario.` });
      advanceTimerRef.current = window.setTimeout(() => {
        advancingRef.current = false;
        advanceTimerRef.current = null;
        setPhase('finished');
      }, 650);
    } else {
      const nextLetter = alphabet[currentIndex + 1];
      setFeedback({ text: `¡Muy bien! Pasando a la "${nextLetter}"...` });
      advanceTimerRef.current = window.setTimeout(() => {
        advancingRef.current = false;
        advanceTimerRef.current = null;
        setCurrentIndex((idx) => idx + 1);
        setFeedback({ text: '' });
      }, 500);
    }
  };

  const progressPct =
    alphabet.length > 0 ? Math.round(((currentIndex + (phase === 'finished' ? 1 : 0)) / alphabet.length) * 100) : 0;

  return (
    <div className="practice-page">
      <ConfettiCanvas burstTrigger={burstTrigger} particleCount={confettiCount} />

      <div className="practice-container">
        {phase === 'setup' && (
          <section className="practice-card practice-setup-card" aria-label="Configurar práctica">
            <h1 className="practice-title">Modo Práctica</h1>
            <p className="practice-subtitle">
              Elige el tipo de letra que quieres practicar. Recorrerás todas las letras desde la{' '}
              <strong>A</strong> hasta la <strong>Z</strong> pasando automáticamente al acertar cada una.
            </p>

            <label className="practice-field">
              Tipo de letra (letterType):
              <select
                className="practice-select"
                value={letterType}
                onChange={(e) => setLetterType(e.target.value as LetterType)}
              >
                {LETTER_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '0.25rem' }}>
              <button
                type="button"
                className="practice-btn practice-btn-primary"
                onClick={handleStart}
              >
                Iniciar
              </button>
            </div>
          </section>
        )}

        {phase === 'playing' && (
          <>
            <div className="practice-topbar">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <span className="practice-letter-badge" aria-label={`Letra actual ${currentLetter}`}>
                  {currentLetter}
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1rem', color: '#0f172a' }}>
                    Letra {currentLetter} ({currentIndex + 1} de {alphabet.length})
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
                    {LETTER_TYPE_OPTIONS.find((o) => o.value === letterType)?.label}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button type="button" className="practice-btn" onClick={handleStart}>
                  ↺ Reiniciar A–Z
                </button>
                <button type="button" className="practice-btn" onClick={handleBackToSetup}>
                  Cambiar tipo
                </button>
              </div>

              <div className="practice-progress-track" aria-label="Progreso del abecedario">
                <div className="practice-progress-fill" style={{ width: `${progressPct}%` }} />
              </div>

              <div className="practice-alphabet-strip" aria-hidden="true">
                {alphabet.map((ch, idx) => (
                  <span
                    key={ch}
                    className="practice-alpha-pill"
                    data-state={idx < currentIndex ? 'done' : idx === currentIndex ? 'current' : 'pending'}
                  >
                    {ch}
                  </span>
                ))}
              </div>
            </div>

            <div className="practice-canvas-card">
              <p className="practice-feedback" role="status" data-warning={feedback.warning || undefined}>
                {feedback.text}
              </p>

              <WritingPractice
                key={`${letterType}-${currentLetter}`}
                letter={currentLetter}
                showDirectionArrows={true}
                withPathNumbers={true}
                letterType={letterType}
                onComplete={handleCompleteLetter}
                onStartLetterInWrongPosition={() =>
                  setFeedback({ text: 'Empieza desde el círculo verde marcado con el número 1.', warning: true })
                }
                onLetterPathFailed={() =>
                  setFeedback({ text: 'Te saliste del trazo, inténtalo de nuevo.', warning: true })
                }
                letterGuideLine="upper"
              />
            </div>
          </>
        )}

        {phase === 'finished' && (
          <section className="practice-card practice-setup-card" aria-label="Práctica completada">
            <h1 className="practice-title">¡Abecedario completado!</h1>
            <p className="practice-subtitle">
              Has trazado correctamente todas las letras desde la <strong>{alphabet[0]}</strong> hasta la{' '}
              <strong>{alphabet[alphabet.length - 1]}</strong> en{' '}
              <strong>{LETTER_TYPE_OPTIONS.find((o) => o.value === letterType)?.label}</strong>.
            </p>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="practice-btn practice-btn-primary"
                onClick={handleStart}
              >
                Volver a practicar (A–Z)
              </button>
              <button type="button" className="practice-btn" onClick={handleBackToSetup}>
                Elegir otro tipo
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
