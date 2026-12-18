import React, { useRef, useEffect, useState, useMemo } from 'react';
import { getLetterByChar } from '../letters';
import { CompletedLetterRecord } from '../types/practiceHistory';
import './StrokeReplayModal.css';

interface StrokeReplayModalProps {
    record: CompletedLetterRecord | null;
    onClose: () => void;
}

const CANVAS_SIZE = 420;
const STROKE_WIDTH = 34;

export const StrokeReplayModal: React.FC<StrokeReplayModalProps> = ({ record, onClose }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [isPlaying, setIsPlaying] = useState<boolean>(true);
    const [currentTimeMs, setCurrentTimeMs] = useState<number>(0);
    const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);

    const totalDuration = useMemo(() => {
        if (!record) return 0;
        return Math.max(record.durationMs, 300);
    }, [record]);

    // Reiniciar al seleccionar una nueva grabación
    useEffect(() => {
        if (!record) return;
        setCurrentTimeMs(0);
        setIsPlaying(true);
    }, [record]);

    // Bucle de animación temporal (requestAnimationFrame)
    useEffect(() => {
        if (!record || !isPlaying) return;

        let animationFrameId: number;
        let lastTimestamp = performance.now();

        const tick = (now: number) => {
            const delta = (now - lastTimestamp) * playbackSpeed;
            lastTimestamp = now;

            setCurrentTimeMs((prev) => {
                const next = prev + delta;
                if (next >= totalDuration) {
                    setIsPlaying(false);
                    return totalDuration;
                }
                return next;
            });

            animationFrameId = requestAnimationFrame(tick);
        };

        animationFrameId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(animationFrameId);
    }, [record, isPlaying, playbackSpeed, totalDuration]);

    // Renderizado de la letra guía y de los trazos grabados hasta `currentTimeMs`
    useEffect(() => {
        if (!record) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

        // 1. Pauta caligráfica
        ctx.save();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        [CANVAS_SIZE * 0.2, CANVAS_SIZE * 0.5, CANVAS_SIZE * 0.8].forEach((y) => {
            ctx.beginPath();
            ctx.moveTo(20, y);
            ctx.lineTo(CANVAS_SIZE - 20, y);
            ctx.stroke();
        });
        ctx.restore();

        // 2. Silueta base de la letra de referencia
        const letterDef = getLetterByChar(record.char);
        if (letterDef) {
            letterDef.traces.forEach((trace) => {
                ctx.save();
                ctx.strokeStyle = '#e2e8f0';
                ctx.lineWidth = STROKE_WIDTH;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.stroke(new Path2D(trace.d));
                ctx.restore();
            });
        }

        // 3. Trazos del usuario reproducidos hasta `currentTimeMs`
        let penPosition: { x: number; y: number } | null = null;

        record.strokes.forEach((stroke) => {
            const visiblePoints = stroke.points.filter((pt) => pt.t <= currentTimeMs);
            if (visiblePoints.length === 0) return;

            penPosition = visiblePoints[visiblePoints.length - 1];

            ctx.save();
            ctx.strokeStyle = '#16a34a';
            ctx.lineWidth = STROKE_WIDTH;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(visiblePoints[0].x, visiblePoints[0].y);
            for (let i = 1; i < visiblePoints.length; i++) {
                ctx.lineTo(visiblePoints[i].x, visiblePoints[i].y);
            }
            ctx.stroke();
            ctx.restore();
        });

        // 4. Puntero virtual indicando dónde estaba el lápiz/dedo en ese instante
        if (penPosition && currentTimeMs < totalDuration) {
            const { x, y } = penPosition;
            ctx.save();
            ctx.fillStyle = '#2563eb';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(x, y, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }
    }, [record, currentTimeMs, totalDuration]);

    if (!record) return null;

    const handleTogglePlay = () => {
        if (currentTimeMs >= totalDuration) {
            setCurrentTimeMs(0);
            setIsPlaying(true);
        } else {
            setIsPlaying((prev) => !prev);
        }
    };

    return (
        <div className="replay-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label={`Reproducción de ${record.char}`}>
            <div className="replay-modal" onClick={(e) => e.stopPropagation()}>
                <header className="replay-header">
                    <div>
                        <h3 className="replay-title">
                            Reproducción de letra "{record.char}"
                        </h3>
                        <span className="replay-subtitle">
                            Precisión conseguida: <strong>{record.accuracy}%</strong> · Duración: {(totalDuration / 1000).toFixed(1)}s
                        </span>
                    </div>
                    <button type="button" className="replay-close-btn" onClick={onClose} aria-label="Cerrar reproducción">
                        ✕
                    </button>
                </header>

                <div className="replay-canvas-box">
                    <canvas ref={canvasRef} width={CANVAS_SIZE} height={CANVAS_SIZE} className="replay-canvas" />
                </div>

                <div className="replay-controls">
                    <button type="button" className="replay-btn primary" onClick={handleTogglePlay}>
                        {isPlaying ? '⏸ Pausar' : currentTimeMs >= totalDuration ? '↺ Repetir' : '▶ Reproducir'}
                    </button>

                    <input
                        type="range"
                        min={0}
                        max={totalDuration}
                        value={Math.min(currentTimeMs, totalDuration)}
                        onChange={(e) => {
                            setIsPlaying(false);
                            setCurrentTimeMs(Number(e.target.value));
                        }}
                        className="replay-scrubber"
                        aria-label="Progreso de reproducción"
                    />

                    <div className="replay-speed-group">
                        {[0.5, 1, 2].map((speed) => (
                            <button
                                key={speed}
                                type="button"
                                className={`speed-btn ${playbackSpeed === speed ? 'active' : ''}`}
                                onClick={() => setPlaybackSpeed(speed)}
                            >
                                {speed}x
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default StrokeReplayModal;