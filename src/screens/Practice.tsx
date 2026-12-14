import React, { useState } from 'react';
import { LETTERS, LetterData } from '../letters';
import { WritingPractice } from '../WritingPractice';
import { ConfettiCanvas } from '../components/ConfettiCanvas';
import './Practice.css';

export const PracticeScreen: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<LetterData['category']>('print-uppercase');
  const filteredLetters = LETTERS.filter((l) => l.category === selectedCategory);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showOutline, setShowOutline] = useState(true);
  const [showPdfReference, setShowPdfReference] = useState(true);
  const [showConfetti, setShowConfetti] = useState(false);

  const currentLetter = filteredLetters[currentIndex] || filteredLetters[0];

  const handleCategoryChange = (cat: LetterData['category']) => {
    setSelectedCategory(cat);
    setCurrentIndex(0);
    setShowConfetti(false);
  };

  const handleNext = () => {
    setShowConfetti(false);
    setCurrentIndex((prev) => (prev + 1) % filteredLetters.length);
  };

  const handlePrev = () => {
    setShowConfetti(false);
    setCurrentIndex((prev) => (prev - 1 + filteredLetters.length) % filteredLetters.length);
  };

  const handleComplete = () => {
    setShowConfetti(true);
  };

  return (
    <div className="practice-screen">
      {showConfetti && <ConfettiCanvas />}

      <header className="practice-header">
        <div className="category-tabs">
          <button
            className={selectedCategory === 'print-uppercase' ? 'active' : ''}
            onClick={() => handleCategoryChange('print-uppercase')}
          >
            Mayúsculas Imprenta
          </button>
          <button
            className={selectedCategory === 'print-lowercase' ? 'active' : ''}
            onClick={() => handleCategoryChange('print-lowercase')}
          >
            Minúsculas Imprenta
          </button>
          <button
            className={selectedCategory === 'uppercase' ? 'active' : ''}
            onClick={() => handleCategoryChange('uppercase')}
          >
            Mayúsculas Ligada
          </button>
          <button
            className={selectedCategory === 'lowercase' ? 'active' : ''}
            onClick={() => handleCategoryChange('lowercase')}
          >
            Minúsculas Ligada
          </button>
        </div>

        {/* Controles de visualización del contorno y de la página PDF */}
        <div className="practice-toggles" style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
          <button
            type="button"
            onClick={() => setShowOutline((prev) => !prev)}
            className={`toggle-btn ${showOutline ? 'active' : ''}`}
            style={{
              padding: '8px 14px',
              borderRadius: '10px',
              border: '2px solid #222',
              backgroundColor: showOutline ? '#222' : '#fff',
              color: showOutline ? '#fff' : '#222',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {showOutline ? 'Ocultar contorno' : 'Mostrar contorno'}
          </button>

          {currentLetter?.pdfPage && (
            <button
              type="button"
              onClick={() => setShowPdfReference((prev) => !prev)}
              className={`toggle-btn ${showPdfReference ? 'active' : ''}`}
              style={{
                padding: '8px 14px',
                borderRadius: '10px',
                border: '2px solid #222',
                backgroundColor: showPdfReference ? '#222' : '#fff',
                color: showPdfReference ? '#fff' : '#222',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {showPdfReference ? 'Ocultar página PDF' : 'Mostrar página PDF'}
            </button>
          )}
        </div>
      </header>

      <main className="practice-main">
        <button className="nav-arrow" onClick={handlePrev} aria-label="Letra anterior">
          ◀
        </button>

        {currentLetter && (
          <WritingPractice
            letter={currentLetter}
            showOutline={showOutline}
            showPdfReference={showPdfReference}
            onComplete={handleComplete}
          />
        )}

        <button className="nav-arrow" onClick={handleNext} aria-label="Siguiente letra">
          ▶
        </button>
      </main>

      <footer className="letter-selector-bar">
        {filteredLetters.map((item, idx) => (
          <button
            key={item.char}
            onClick={() => {
              setCurrentIndex(idx);
              setShowConfetti(false);
            }}
            className={idx === currentIndex ? 'active' : ''}
            style={{
              backgroundColor: idx === currentIndex ? item.bgColor || '#222' : undefined,
            }}
          >
            {item.char}
          </button>
        ))}
      </footer>
    </div>
  );
};

export const Practice = PracticeScreen;
export default PracticeScreen;