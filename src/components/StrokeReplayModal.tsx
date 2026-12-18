import React, { useRef, useEffect, useState, useMemo } from 'react';
import { getLetterByChar } from '../letters';
import { CompletedLetterRecord } from '../types/practiceHistory';
import './StrokeReplayModal.css';

interface StrokeReplayModalProps {
    record: CompletedLetterRecord | null;
    studentName?: string;
    testTitle?: string;
    onClose: () => void;
}

const CANVAS_SIZE = 420;
const STROKE_WIDTH = 34;

export const StrokeReplayModal: React.FC<StrokeReplayModalProps> = ({
    record,
    studentName,
    testTitle,
    onClose,
}) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [isPlaying, setIsPlaying] = useState<boolean>(true);
    const [currentTimeMs, setCurrentTimeMs] = useState<number>(0);
    const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
    const [showErrors, setShowErrors] = useState<boolean>(true);

    const { totalDuration, completedCount, errorCount } = useMemo(() => {
        if (!record) return { totalDuration: 0, completedCount: 0, errorCount: 0 };
        let maxT = record.durationMs || 0;
        let completed = 0;
        let errors = 0;
        for (const stroke of record.strokes) {
            if (stroke.status === 'error') errors++;
            else completed++;
            const last = stroke.points[stroke.points.length - 1];
            if (last && last.t > maxT) maxT = last.t;
        }
        return {
            totalDuration: Math.max(maxT, 300),
            completedCount: completed,
            errorCount: errors,
        };
    }, [record]);

    // Reiniciar al seleccionar una nueva grabación
    useEffect(() => {
        if (!record) return;
        setCurrentTimeMs(0);
        setIsPlaying(true);
    }, [record]);

    // Cerrar con la tecla Escape
    useEffect(() => {
        if (!record) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [record, onClose]);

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

    // Renderizado de la letra guía y de todos los intentos (correctos y erróneos) hasta `currentTimeMs`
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
        let penPosition: { x: number; y: number; isError: boolean } | null = null;

        // Primero dibujar errores pasados (tenues) y luego los trazos activos/completados encima
        const visibleEntries = record.strokes
            .map((stroke, idx) => {
                const visiblePoints = stroke.points.filter((pt) => pt.t <= currentTimeMs);
                const nextStroke = record.strokes[idx + 1];
                const nextStarted =
                    nextStroke && nextStroke.points.length > 0 && nextStroke.points[0].t <= currentTimeMs;
                return {
                    stroke,
                    visiblePoints,
                    isError: stroke.status === 'error',
                    isPastError: stroke.status === 'error' && Boolean(nextStarted),
                };
            })
            .filter((entry) => entry.visiblePoints.length > 0);

        const drawStrokePoints = (
            pts: { x: number; y: number }[],
            color: string,
            lineWidth: number
        ) => {
            ctx.save();
            ctx.strokeStyle = color;
            ctx.fillStyle = color;
            ctx.lineWidth = lineWidth;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            if (pts.length === 1) {
                ctx.beginPath();
                ctx.arc(pts[0].x, pts[0].y, lineWidth / 2, 0, Math.PI * 2);
                ctx.fill();
            } else {
                ctx.beginPath();
                ctx.moveTo(pts[0].x, pts[0].y);
                for (let i = 1; i < pts.length; i++) {
                    ctx.lineTo(pts[i].x, pts[i].y);
                }
                ctx.stroke();
            }
            ctx.restore();
        };

        // Pasada 1: errores ya superados por un intento posterior (suaves para no tapar el trazo bueno)
        if (showErrors) {
            visibleEntries.forEach(({ visiblePoints, isPastError }) => {
                if (!isPastError) return;
                drawStrokePoints(visiblePoints, 'rgba(220, 38, 38, 0.28)', STROKE_WIDTH * 0.85);
            });
        }

        // Pasada 2: trazos completados en verde y el intento erróneo actual en rojo vivo
        visibleEntries.forEach(({ visiblePoints, isError, isPastError }) => {
            const lastPt = visiblePoints[visiblePoints.length - 1];
            penPosition = { x: lastPt.x, y: lastPt.y, isError };

            if (isError) {
                if (!showErrors || isPastError) return;
                drawStrokePoints(visiblePoints, 'rgba(220, 38, 38, 0.88)', STROKE_WIDTH);
            } else {
                drawStrokePoints(visiblePoints, '#16a34a', STROKE_WIDTH);
            }
        });

        // 4. Puntero virtual indicando dónde estaba el lápiz/dedo en ese instante
        if (penPosition && currentTimeMs < totalDuration) {
            const { x, y, isError } = penPosition as { x: number; y: number; isError: boolean };
            ctx.save();
            ctx.fillStyle = isError ? '#dc2626' : '#2563eb';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(x, y, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }
    }, [record, currentTimeMs, totalDuration, showErrors]);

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
        <div
            className="replay-overlay"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label={`Reproducción de ${record.char}`}
        >
            <div className="replay-modal" onClick={(e) => e.stopPropagation()}>
                <header className="replay-header">
                    <div>
                        <h3 className="replay-title">
                            Reproducción de letra "{record.char}"
                            {studentName ? ` · ${studentName}` : ''}
                        </h3>
                        <span className="replay-subtitle">
                            {testTitle ? `${testTitle} · ` : ''}
                            Precisión: <strong>{record.accuracy}%</strong> · Correctos: <strong>{completedCount}</strong> · Errores: <strong>{errorCount}</strong> · Duración: {(totalDuration / 1000).toFixed(1)}s
                        </span>
                    </div>
                    <button
                        type="button"
                        className="replay-close-btn"
                        onClick={onClose}
                        aria-label="Cerrar reproducción"
                    >
                        ✕
                    </button>
                </header>

                <div className="replay-legend">
                    <div className="replay-legend-items">
                        <span className="replay-legend-item">
                            <span className="replay-dot ok" /> Correcto
                        </span>
                        <span className="replay-legend-item">
                            <span className="replay-dot err" /> Erróneo ({errorCount})
                        </span>
                    </div>
                    {errorCount > 0 && (
                        <label className="replay-error-toggle">
                            <input
                                type="checkbox"
                                checked={showErrors}
                                onChange={(e) => setShowErrors(e.target.checked)}
                            />
                            Mostrar errores
                        </label>
                    )}
                </div>

                <div className="replay-canvas-box">
                    <canvas
                        ref={canvasRef}
                        width={CANVAS_SIZE}
                        height={CANVAS_SIZE}
                        className="replay-canvas"
                    />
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
