import React, { useRef, useEffect, useState, useImperativeHandle, forwardRef, useCallback, useMemo } from 'react';
import type { LetterData, LetterDefinition } from './letters';

export interface Point {
    x: number;
    y: number;
}

export interface WritingPracticeProps {
    letter: LetterData | LetterDefinition;
    showGuides?: boolean;
    onComplete?: () => void;
    onStrokeError?: () => void;
}

export interface WritingPracticeRef {
    reset: () => void;
}

const CANVAS_SIZE = 420;
const STROKE_WIDTH = 34;
const MAX_DEVIATION_DISTANCE = 48; // Distancia máxima antes de marcar error
const COMPLETION_THRESHOLD = 0.82; // Porcentaje mínimo del trazo recorrido

function getDistance(p1: Point, p2: Point): number {
    return Math.hypot(p1.x - p2.x, p1.y - p2.y);
}

function getMinDistanceToStroke(point: Point, strokePoints: Point[]): { minDist: number; closestIndex: number } {
    let minDist = Infinity;
    let closestIndex = 0;

    for (let i = 0; i < strokePoints.length; i++) {
        const d = getDistance(point, strokePoints[i]);
        if (d < minDist) {
            minDist = d;
            closestIndex = i;
        }
    }
    return { minDist, closestIndex };
}

// Convierte cada cadena SVG `d` en una secuencia densa de puntos {x, y}
function sampleSvgPath(d: string, step = 4): Point[] {
    if (typeof document === 'undefined') return [];
    const pathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    pathEl.setAttribute('d', d);
    const totalLength = pathEl.getTotalLength();
    if (!totalLength || isNaN(totalLength)) return [];

    const points: Point[] = [];
    const numSamples = Math.max(2, Math.ceil(totalLength / step));
    for (let i = 0; i <= numSamples; i++) {
        const pt = pathEl.getPointAtLength((i / numSamples) * totalLength);
        points.push({ x: pt.x, y: pt.y });
    }
    return points;
}

export const WritingPractice = forwardRef<WritingPracticeRef, WritingPracticeProps>(
    ({ letter, showGuides = true, onComplete, onStrokeError }, ref) => {
        const canvasRef = useRef<HTMLCanvasElement | null>(null);

        const [currentStrokeIndex, setCurrentStrokeIndex] = useState<number>(0);
        const [completedStrokes, setCompletedStrokes] = useState<Point[][]>([]);
        const [activeUserPoints, setActiveUserPoints] = useState<Point[]>([]);
        const [isDrawing, setIsDrawing] = useState<boolean>(false);
        const [hasError, setHasError] = useState<boolean>(false);
        const [coveredIndices, setCoveredIndices] = useState<Set<number>>(new Set());

        // Extrae las cadenas SVG `d` tanto si recibe LetterData (traces) como LetterDefinition (paths)
        const rawPathStrings = useMemo(() => {
            if (!letter) return [];
            if ('traces' in letter && Array.isArray(letter.traces)) {
                return letter.traces.map((t) => t.d);
            }
            if ('paths' in letter && Array.isArray(letter.paths)) {
                return letter.paths.map((p) => p.d);
            }
            return [];
        }, [letter]);

        // Puntos muestreados para cada trazo de la letra
        const sampledStrokes = useMemo(() => {
            return rawPathStrings.map((d) => sampleSvgPath(d, 4));
        }, [rawPathStrings]);

        const resetPractice = useCallback(() => {
            setCurrentStrokeIndex(0);
            setCompletedStrokes([]);
            setActiveUserPoints([]);
            setIsDrawing(false);
            setHasError(false);
            setCoveredIndices(new Set());
        }, []);

        useImperativeHandle(ref, () => ({
            reset: resetPractice,
        }));

        useEffect(() => {
            resetPractice();
        }, [letter, resetPractice]);

        // Renderizado del lienzo
        useEffect(() => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

            // 1. Pauta caligráfica de fondo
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

            // 2. Silueta base de todos los trazos SVG de la letra
            rawPathStrings.forEach((d) => {
                ctx.save();
                ctx.strokeStyle = '#cbd5e1';
                ctx.lineWidth = STROKE_WIDTH;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.stroke(new Path2D(d));
                ctx.restore();
            });

            // 3. Trazos ya completados correctamente (en verde)
            completedStrokes.forEach((userStroke) => {
                if (userStroke.length < 2) return;
                ctx.save();
                ctx.strokeStyle = '#16a34a';
                ctx.lineWidth = STROKE_WIDTH;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.beginPath();
                ctx.moveTo(userStroke[0].x, userStroke[0].y);
                for (let i = 1; i < userStroke.length; i++) {
                    ctx.lineTo(userStroke[i].x, userStroke[i].y);
                }
                ctx.stroke();
                ctx.restore();
            });

            // 4. Trazo en curso del usuario (azul normal o rojo si se salió del camino)
            if (activeUserPoints.length > 1) {
                ctx.save();
                ctx.strokeStyle = hasError ? '#dc2626' : '#2563eb';
                ctx.lineWidth = STROKE_WIDTH;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.beginPath();
                ctx.moveTo(activeUserPoints[0].x, activeUserPoints[0].y);
                for (let i = 1; i < activeUserPoints.length; i++) {
                    ctx.lineTo(activeUserPoints[i].x, activeUserPoints[i].y);
                }
                ctx.stroke();
                ctx.restore();
            }

            // 5. Guías (círculo y flecha) ÚNICAMENTE para el trazo activo actual
            if (showGuides && currentStrokeIndex < sampledStrokes.length) {
                const activeTargetStroke = sampledStrokes[currentStrokeIndex];
                if (activeTargetStroke && activeTargetStroke.length >= 2) {
                    const start = activeTargetStroke[0];
                    const lookAhead = activeTargetStroke[Math.min(4, activeTargetStroke.length - 1)];
                    const angle = Math.atan2(lookAhead.y - start.y, lookAhead.x - start.x);

                    // Círculo de inicio
                    ctx.save();
                    ctx.fillStyle = hasError ? '#dc2626' : '#f59e0b';
                    ctx.beginPath();
                    ctx.arc(start.x, start.y, 14, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.fillStyle = '#ffffff';
                    ctx.font = 'bold 14px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(String(currentStrokeIndex + 1), start.x, start.y);
                    ctx.restore();

                    // Flecha de dirección junto al círculo de inicio
                    const arrowDist = 28;
                    const arrowX = start.x + Math.cos(angle) * arrowDist;
                    const arrowY = start.y + Math.sin(angle) * arrowDist;

                    ctx.save();
                    ctx.translate(arrowX, arrowY);
                    ctx.rotate(angle);
                    ctx.fillStyle = hasError ? '#dc2626' : '#f59e0b';
                    ctx.beginPath();
                    ctx.moveTo(10, 0);
                    ctx.lineTo(-7, -7);
                    ctx.lineTo(-3, 0);
                    ctx.lineTo(-7, 7);
                    ctx.closePath();
                    ctx.fill();
                    ctx.restore();
                }
            }
        }, [rawPathStrings, sampledStrokes, showGuides, currentStrokeIndex, completedStrokes, activeUserPoints, hasError]);

        const getCanvasCoordinates = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
            const canvas = canvasRef.current!;
            const rect = canvas.getBoundingClientRect();
            const scaleX = CANVAS_SIZE / rect.width;
            const scaleY = CANVAS_SIZE / rect.height;
            return {
                x: (e.clientX - rect.left) * scaleX,
                y: (e.clientY - rect.top) * scaleY,
            };
        };

        const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
            if (currentStrokeIndex >= sampledStrokes.length) return;

            const pt = getCanvasCoordinates(e);
            const targetStroke = sampledStrokes[currentStrokeIndex];
            if (!targetStroke || targetStroke.length === 0) return;

            const distToStart = getDistance(pt, targetStroke[0]);

            // Solo permite iniciar el trazo si toca cerca del círculo de inicio actual
            if (distToStart <= MAX_DEVIATION_DISTANCE) {
                e.currentTarget.setPointerCapture(e.pointerId);
                setHasError(false);
                setIsDrawing(true);
                setActiveUserPoints([pt]);
                setCoveredIndices(new Set([0]));
            }
        };

        const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
            if (!isDrawing || hasError || currentStrokeIndex >= sampledStrokes.length) return;

            const pt = getCanvasCoordinates(e);
            const targetStroke = sampledStrokes[currentStrokeIndex];
            const { minDist, closestIndex } = getMinDistanceToStroke(pt, targetStroke);

            // Si se aleja demasiado de la letra: cambia a rojo, se detiene y llama al callback de error
            if (minDist > MAX_DEVIATION_DISTANCE) {
                setHasError(true);
                setIsDrawing(false);
                setActiveUserPoints((prev) => [...prev, pt]);
                if (onStrokeError) {
                    onStrokeError();
                }
                return;
            }

            setActiveUserPoints((prev) => [...prev, pt]);
            setCoveredIndices((prev) => {
                const nextSet = new Set(prev);
                nextSet.add(closestIndex);
                return nextSet;
            });
        };

        const handlePointerUp = () => {
            if (!isDrawing) return;
            setIsDrawing(false);

            if (hasError || currentStrokeIndex >= sampledStrokes.length) return;

            const targetStroke = sampledStrokes[currentStrokeIndex];
            const coverageRatio = coveredIndices.size / targetStroke.length;
            const lastUserPoint = activeUserPoints[activeUserPoints.length - 1];
            const targetEndPoint = targetStroke[targetStroke.length - 1];
            const reachedEnd = lastUserPoint && getDistance(lastUserPoint, targetEndPoint) <= MAX_DEVIATION_DISTANCE;

            if (coverageRatio >= COMPLETION_THRESHOLD && reachedEnd) {
                const nextCompleted = [...completedStrokes, activeUserPoints];
                setCompletedStrokes(nextCompleted);
                setActiveUserPoints([]);
                setCoveredIndices(new Set());

                const nextIndex = currentStrokeIndex + 1;
                setCurrentStrokeIndex(nextIndex);

                if (nextIndex >= sampledStrokes.length && onComplete) {
                    onComplete();
                }
            } else {
                // Si levantó el dedo antes de terminar el trazo, reinicia ese trazo
                setActiveUserPoints([]);
                setCoveredIndices(new Set());
            }
        };

        return (
            <canvas
                ref={canvasRef}
                width={CANVAS_SIZE}
                height={CANVAS_SIZE}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{
                    touchAction: 'none',
                    cursor: 'crosshair',
                    display: 'block',
                    maxWidth: '100%',
                    height: 'auto',
                }}
            />
        );
    }
);

export default WritingPractice;