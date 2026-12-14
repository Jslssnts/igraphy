import React, { useState, useEffect, useRef } from 'react';
import { WritingPractice, WritingPracticeRef } from '../WritingPractice';
import { getLettersByCategory, LetterData } from '../letters';
import { ConfettiCanvas } from '../components/ConfettiCanvas';
import './Practice.css';

export const PracticeScreen: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<'print-lowercase' | 'print-uppercase'>('print-lowercase');
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [showConfetti, setShowConfetti] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [accuracy, setAccuracy] = useState<number>(100);
  const [isLetterCompleted, setIsLetterCompleted] = useState<boolean>(false);

  const practiceRef = useRef<WritingPracticeRef>(null);
  const toastTimeoutRef = useRef<number | null>(null);

  const currentLetters: LetterData[] = getLettersByCategory(selectedCategory);
  const currentLetter = currentLetters[currentIndex];

  useEffect(() => {
    setCurrentIndex(0);
    setShowConfetti(false);
    setToastMessage(null);
    setIsLetterCompleted(false);
    setAccuracy(100);
  }, [selectedCategory]);

  // Callback preparado para reproducir el sonido de error y mostrar la caja emergente
  const handleStrokeError = () => {
    // TODO: Reproducir aquí el sonido de error (ej: new Audio('/error.mp3').play())

    setToastMessage('Te has salido del trazo!');
    if (toastTimeoutRef.current) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  const handleComplete = (finalAccuracy?: number) => {
    if (typeof finalAccuracy === 'number') {
      setAccuracy(finalAccuracy);
    }
    setIsLetterCompleted(true);
    setShowConfetti(true);
  };

  const handleNext = () => {
    setShowConfetti(false);
    setToastMessage(null);
    setIsLetterCompleted(false);
    setAccuracy(100);
    setCurrentIndex((prev) => (prev + 1) % currentLetters.length);
  };

  const handlePrev = () => {
    setShowConfetti(false);
    setToastMessage(null);
    setIsLetterCompleted(false);
    setAccuracy(100);
    setCurrentIndex((prev) => (prev - 1 + currentLetters.length) % currentLetters.length);
  };

  const handleClear = () => {
    setShowConfetti(false);
    setToastMessage(null);
    setIsLetterCompleted(false);
    setAccuracy(100);
    practiceRef.current?.reset();
  };

  if (!currentLetter) {
    return null;
  }

  // Color dinámico según el nivel de precisión
  const accuracyStatusClass =
    accuracy >= 80 ? 'high' : accuracy >= 50 ? 'medium' : 'low';

  return (
    <div className="practice-screen">
      {showConfetti && <ConfettiCanvas />}

      <header className="practice-header">
        <div className="category-selector">
          <button
            className={`category-btn ${selectedCategory === 'print-lowercase' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('print-lowercase')}
          >
            Minúsculas
          </button>
          <button
            className={`category-btn ${selectedCategory === 'print-uppercase' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('print-uppercase')}
          >
            Mayúsculas
          </button>
        </div>

        <div className="practice-controls">
          <button
            className={`control-btn ${showGuides ? 'active' : ''}`}
            onClick={() => setShowGuides(!showGuides)}
          >
            {showGuides ? 'Ocultar guías' : 'Mostrar guías'}
          </button>
          <button className="control-btn" onClick={handleClear}>
            Borrar
          </button>
        </div>
      </header>

      <main className="practice-main">
        {/* Caja flotante arriba a la derecha con el % de precisión */}
        <div
          className={`accuracy-badge ${accuracyStatusClass} ${isLetterCompleted ? 'completed' : ''}`}
          aria-live="polite"
        >
          <span className="accuracy-label">
            {isLetterCompleted ? 'Precisión conseguida' : 'Precisión'}
          </span>
          <span className="accuracy-value">{accuracy}%</span>
        </div>

        <button className="nav-arrow prev" onClick={handlePrev} aria-label="Letra anterior">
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

        <button className="nav-arrow next" onClick={handleNext} aria-label="Siguiente letra">
          &#8594;
        </button>
      </main>

      <footer className="practice-footer">
        <div className="letter-strip">
          {currentLetters.map((item, idx) => (
            <button
              key={item.char}
              className={`strip-item ${idx === currentIndex ? 'active' : ''}`}
              onClick={() => {
                setShowConfetti(false);
                setToastMessage(null);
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

      {toastMessage && (
        <div className="error-toast" role="alert">
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export const Practice = PracticeScreen;
export default PracticeScreen;