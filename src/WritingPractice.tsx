import React, { useRef, useEffect, useState, useImperativeHandle, forwardRef, useCallback, useMemo } from 'react';
import type { LetterData, LetterDefinition } from './letters';
import type { RecordedPoint, RecordedStroke } from './types/practiceHistory';

export interface Point {
    x: number;
    y: number;
}

export interface WritingPracticeProps {
    letter: LetterData | LetterDefinition;
    showGuides?: boolean;
    onComplete?: (finalAccuracy: number, recordedStrokes: RecordedStroke[], durationMs: number) => void;
    onStrokeError?: () => void;
    onAccuracyChange?: (accuracy: number) => void;
    onAttemptUpdate?: (attemptedStrokes: RecordedStroke[]) => void;
}

export interface WritingPracticeRef {
    reset: () => void;
}

const CANVAS_SIZE = 420;
const STROKE_WIDTH = 34;
const MAX_DEVIATION_DISTANCE = 52;
const END_POINT_TOLERANCE = 55;
const COMPLETION_THRESHOLD = 0.78;
const ARROW_SPACING = 38;

function getDistance(p1: Point, p2: Point): number {
    return Math.hypot(p1.x - p2.x, p1.y - p2.y);
}

function getGlobalMinDistance(point: Point, strokePoints: Point[]): number {
    let minDist = Infinity;
    for (let i = 0; i < strokePoints.length; i++) {
        const d = getDistance(point, strokePoints[i]);
        if (d < minDist) {
            minDist = d;
        }
    }
    return minDist;
}

function distanceToPointScore(distance: number): number {
    const clamped = Math.min(Math.max(distance, 0), MAX_DEVIATION_DISTANCE);
    if (clamped <= 5) return 100;
    const effectiveRange = MAX_DEVIATION_DISTANCE - 5;
    return Math.round(100 * (1 - (clamped - 5) / effectiveRange));
}

function findSequentialProgressIndex(
    point: Point,
    strokePoints: Point[],
    currentProgressIndex: number
): number {
    const lookAheadWindow = Math.max(15, Math.ceil(strokePoints.length * 0.35));
    const startIdx = Math.max(0, currentProgressIndex - 2);
    const endIdx = Math.min(strokePoints.length - 1, currentProgressIndex + lookAheadWindow);

    let bestIdx = currentProgressIndex;
    let minDist = Infinity;

    for (let i = startIdx; i <= endIdx; i++) {
        const d = getDistance(point, strokePoints[i]);
        if (d < minDist) {
            minDist = d;
            bestIdx = i;
        }
    }

    return Math.max(currentProgressIndex, bestIdx);
}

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

function drawDirectionArrow(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, color: string) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-6, -5.5);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-6, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

export const WritingPractice = forwardRef<WritingPracticeRef, WritingPracticeProps>(
    ({ letter, showGuides = true, onComplete, onStrokeError, onAccuracyChange, onAttemptUpdate }, ref) => {
        const canvasRef = useRef<HTMLCanvasElement | null>(null);

        const [currentStrokeIndex, setCurrentStrokeIndex] = useState<number>(0);
        const [completedStrokes, setCompletedStrokes] = useState<RecordedPoint[][]>([]);
        const [activeUserPoints, setActiveUserPoints] = useState<RecordedPoint[]>([]);
        const [isDrawing, setIsDrawing] = useState<boolean>(false);
        const [hasError, setHasError] = useState<boolean>(false);

        const onAccuracyChangeRef = useRef(onAccuracyChange);
        onAccuracyChangeRef.current = onAccuracyChange;

        const onStrokeErrorRef = useRef(onStrokeError);
        onStrokeErrorRef.current = onStrokeError;

        const onCompleteRef = useRef(onComplete);
        onCompleteRef.current = onComplete;

        const onAttemptUpdateRef = useRef(onAttemptUpdate);
        onAttemptUpdateRef.current = onAttemptUpdate;

        const progressIndexRef = useRef<number>(0);
        const completedScoresRef = useRef<number[]>([]);
        const activePointScoresRef = useRef<number[]>([]);
        const letterStartTimeRef = useRef<number | null>(null);
        const attemptHistoryRef = useRef<RecordedStroke[]>([]);
        const activeUserPointsRef = useRef<RecordedPoint[]>([]);
        const isDrawingRef = useRef<boolean>(false);
        const hasErrorRef = useRef<boolean>(false);
        const activeErrorModeRef = useRef<'wrong-start' | null>(null);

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

        const sampledStrokes = useMemo(() => {
            return rawPathStrings.map((d) => sampleSvgPath(d, 4));
        }, [rawPathStrings]);

        const calculateOverallAccuracy = useCallback((): number => {
            const completed = completedScoresRef.current;
            const activeScores = activePointScoresRef.current;

            const allStrokeAverages = [...completed];
            if (activeScores.length > 0) {
                const activeAvg = activeScores.reduce((acc, v) => acc + v, 0) / activeScores.length;
                allStrokeAverages.push(activeAvg);
            }

            if (allStrokeAverages.length === 0) return 100;
            const total = allStrokeAverages.reduce((acc, v) => acc + v, 0) / allStrokeAverages.length;
            return Math.round(total);
        }, []);

        const resetPractice = useCallback(() => {
            setCurrentStrokeIndex(0);
            setCompletedStrokes([]);
            setActiveUserPoints([]);
            setIsDrawing(false);
            setHasError(false);
            progressIndexRef.current = 0;
            completedScoresRef.current = [];
            activePointScoresRef.current = [];
            letterStartTimeRef.current = null;
            attemptHistoryRef.current = [];
            activeUserPointsRef.current = [];
            isDrawingRef.current = false;
            hasErrorRef.current = false;
            activeErrorModeRef.current = null;
            onAccuracyChangeRef.current?.(100);
        }, []);

        useImperativeHandle(ref, () => ({
            reset: resetPractice,
        }), [resetPractice]);

        useEffect(() => {
            resetPractice();
        }, [letter, resetPractice]);

        useEffect(() => {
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

            // 2. Silueta base de todos los trazos SVG
            rawPathStrings.forEach((d, idx) => {
                ctx.save();
                ctx.strokeStyle = idx === currentStrokeIndex && showGuides ? '#cbd5e1' : '#e2e8f0';
                ctx.lineWidth = STROKE_WIDTH;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.stroke(new Path2D(d));
                ctx.restore();
            });

            // 3. Trazos completados en verde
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

            // 4. Guías del trazo activo
            if (showGuides && currentStrokeIndex < sampledStrokes.length) {
                const activeTargetStroke = sampledStrokes[currentStrokeIndex];
                const activeRawPath = rawPathStrings[currentStrokeIndex];
                const guideColor = hasError ? '#dc2626' : '#f59e0b';

                if (activeTargetStroke && activeTargetStroke.length >= 2 && activeRawPath) {
                    ctx.save();
                    ctx.strokeStyle = hasError ? 'rgba(220, 38, 38, 0.45)' : 'rgba(245, 158, 11, 0.55)';
                    ctx.lineWidth = 3;
                    ctx.setLineDash([6, 6]);
                    ctx.lineCap = 'round';
                    ctx.stroke(new Path2D(activeRawPath));
                    ctx.restore();

                    let accumulatedDist = 0;
                    let nextArrowTarget = 26;

                    for (let i = 1; i < activeTargetStroke.length; i++) {
                        const prevPt = activeTargetStroke[i - 1];
                        const currPt = activeTargetStroke[i];
                        const segDist = getDistance(prevPt, currPt);
                        accumulatedDist += segDist;

                        const remainingSamples = activeTargetStroke.length - 1 - i;
                        if (accumulatedDist >= nextArrowTarget && remainingSamples >= 2) {
                            const lookBack = activeTargetStroke[Math.max(0, i - 2)];
                            const lookAhead = activeTargetStroke[Math.min(activeTargetStroke.length - 1, i + 2)];
                            const angle = Math.atan2(lookAhead.y - lookBack.y, lookAhead.x - lookBack.x);

                            drawDirectionArrow(ctx, currPt.x, currPt.y, angle, guideColor);
                            nextArrowTarget += ARROW_SPACING;
                        }
                    }

                    const endPt = activeTargetStroke[activeTargetStroke.length - 1];
                    const beforeEndPt = activeTargetStroke[Math.max(0, activeTargetStroke.length - 4)];
                    const endAngle = Math.atan2(endPt.y - beforeEndPt.y, endPt.x - beforeEndPt.x);
                    drawDirectionArrow(ctx, endPt.x, endPt.y, endAngle, guideColor);
                }
            }

            // 5. Trazo activo en curso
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
            } else if (activeUserPoints.length === 1 && hasError) {
                ctx.save();
                ctx.fillStyle = '#dc2626';
                ctx.beginPath();
                ctx.arc(activeUserPoints[0].x, activeUserPoints[0].y, STROKE_WIDTH / 2, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }

            // 6. Círculo numerado de inicio
            if (showGuides && currentStrokeIndex < sampledStrokes.length) {
                const activeTargetStroke = sampledStrokes[currentStrokeIndex];
                if (activeTargetStroke && activeTargetStroke.length >= 1) {
                    const start = activeTargetStroke[0];
                    ctx.save();
                    ctx.fillStyle = hasError ? '#dc2626' : '#f59e0b';
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 2.5;
                    ctx.beginPath();
                    ctx.arc(start.x, start.y, 14, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();

                    ctx.fillStyle = '#ffffff';
                    ctx.font = 'bold 14px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(String(currentStrokeIndex + 1), start.x, start.y);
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
                x: Math.round((e.clientX - rect.left) * scaleX * 10) / 10,
                y: Math.round((e.clientY - rect.top) * scaleY * 10) / 10,
            };
        };

        const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
            if (currentStrokeIndex >= sampledStrokes.length) return;

            const pt = getCanvasCoordinates(e);
            const targetStroke = sampledStrokes[currentStrokeIndex];
            if (!targetStroke || targetStroke.length === 0) return;

            e.currentTarget.setPointerCapture(e.pointerId);
            const now = performance.now();
            if (letterStartTimeRef.current === null) {
                letterStartTimeRef.current = now;
            }
            const elapsed = Math.round(now - letterStartTimeRef.current);
            const startPts: RecordedPoint[] = [{ ...pt, t: elapsed }];

            const distToStart = getDistance(pt, targetStroke[0]);

            if (distToStart <= MAX_DEVIATION_DISTANCE) {
                activeErrorModeRef.current = null;
                hasErrorRef.current = false;
                isDrawingRef.current = true;
                activeUserPointsRef.current = startPts;

                setHasError(false);
                setIsDrawing(true);
                setActiveUserPoints(startPts);
                progressIndexRef.current = findSequentialProgressIndex(pt, targetStroke, 0);

                const minDist = getGlobalMinDistance(pt, targetStroke);
                activePointScoresRef.current = [distanceToPointScore(minDist)];
                onAccuracyChangeRef.current?.(calculateOverallAccuracy());
            } else {
                // Inicio erróneo fuera del punto de comienzo: grabar el intento en rojo
                activeErrorModeRef.current = 'wrong-start';
                hasErrorRef.current = true;
                isDrawingRef.current = true;
                activeUserPointsRef.current = startPts;

                setHasError(true);
                setIsDrawing(true);
                setActiveUserPoints(startPts);
                onStrokeErrorRef.current?.();
            }
        };

        const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
            if (!isDrawingRef.current || currentStrokeIndex >= sampledStrokes.length) return;

            const pt = getCanvasCoordinates(e);
            const elapsed =
                letterStartTimeRef.current !== null ? Math.round(performance.now() - letterStartTimeRef.current) : 0;

            if (activeErrorModeRef.current === 'wrong-start') {
                const nextPts = [...activeUserPointsRef.current, { ...pt, t: elapsed }];
                activeUserPointsRef.current = nextPts;
                setActiveUserPoints(nextPts);
                return;
            }

            if (hasErrorRef.current) return;

            const targetStroke = sampledStrokes[currentStrokeIndex];
            const minDist = getGlobalMinDistance(pt, targetStroke);

            if (minDist > MAX_DEVIATION_DISTANCE) {
                const nextPts = [...activeUserPointsRef.current, { ...pt, t: elapsed }];
                activeUserPointsRef.current = nextPts;
                hasErrorRef.current = true;
                isDrawingRef.current = false;

                setHasError(true);
                setIsDrawing(false);
                setActiveUserPoints(nextPts);

                attemptHistoryRef.current.push({
                    points: [...nextPts],
                    strokeIndex: currentStrokeIndex,
                    status: 'error',
                    reason: 'deviation',
                });
                onAttemptUpdateRef.current?.(
                    attemptHistoryRef.current.map((s) => ({ ...s, points: [...s.points] }))
                );

                activePointScoresRef.current.push(0);
                onAccuracyChangeRef.current?.(calculateOverallAccuracy());
                onStrokeErrorRef.current?.();
                return;
            }

            progressIndexRef.current = findSequentialProgressIndex(
                pt,
                targetStroke,
                progressIndexRef.current
            );

            activePointScoresRef.current.push(distanceToPointScore(minDist));
            onAccuracyChangeRef.current?.(calculateOverallAccuracy());

            const nextPts = [...activeUserPointsRef.current, { ...pt, t: elapsed }];
            activeUserPointsRef.current = nextPts;
            setActiveUserPoints(nextPts);
        };

        const handlePointerUp = () => {
            if (!isDrawingRef.current) return;
            isDrawingRef.current = false;
            setIsDrawing(false);

            if (activeErrorModeRef.current === 'wrong-start') {
                activeErrorModeRef.current = null;
                if (activeUserPointsRef.current.length > 0) {
                    attemptHistoryRef.current.push({
                        points: [...activeUserPointsRef.current],
                        strokeIndex: currentStrokeIndex,
                        status: 'error',
                        reason: 'wrong-start',
                    });
                    onAttemptUpdateRef.current?.(
                        attemptHistoryRef.current.map((s) => ({ ...s, points: [...s.points] }))
                    );
                }
                return;
            }

            if (hasErrorRef.current || currentStrokeIndex >= sampledStrokes.length) return;

            const targetStroke = sampledStrokes[currentStrokeIndex];
            const totalSegments = Math.max(1, targetStroke.length - 1);
            const progressRatio = progressIndexRef.current / totalSegments;

            const currentPoints = activeUserPointsRef.current;
            const lastUserPoint = currentPoints[currentPoints.length - 1];
            const targetEndPoint = targetStroke[targetStroke.length - 1];
            const reachedEnd =
                lastUserPoint && getDistance(lastUserPoint, targetEndPoint) <= END_POINT_TOLERANCE;

            if (progressRatio >= COMPLETION_THRESHOLD && reachedEnd) {
                const strokeAvg =
                    activePointScoresRef.current.length > 0
                        ? activePointScoresRef.current.reduce((acc, v) => acc + v, 0) /
                        activePointScoresRef.current.length
                        : 100;

                completedScoresRef.current = [...completedScoresRef.current, strokeAvg];
                activePointScoresRef.current = [];

                const currentOverall = calculateOverallAccuracy();
                onAccuracyChangeRef.current?.(currentOverall);

                attemptHistoryRef.current.push({
                    points: [...currentPoints],
                    strokeIndex: currentStrokeIndex,
                    status: 'completed',
                });
                onAttemptUpdateRef.current?.(
                    attemptHistoryRef.current.map((s) => ({ ...s, points: [...s.points] }))
                );

                const nextCompleted = [...completedStrokes, currentPoints];
                setCompletedStrokes(nextCompleted);
                activeUserPointsRef.current = [];
                setActiveUserPoints([]);
                progressIndexRef.current = 0;

                const nextIndex = currentStrokeIndex + 1;
                setCurrentStrokeIndex(nextIndex);

                if (nextIndex >= sampledStrokes.length) {
                    const recordedStrokes: RecordedStroke[] = attemptHistoryRef.current.map((s) => ({
                        ...s,
                        points: [...s.points],
                    }));
                    const totalDuration = recordedStrokes.reduce((maxT, stroke) => {
                        const lastPt = stroke.points[stroke.points.length - 1];
                        return lastPt ? Math.max(maxT, lastPt.t) : maxT;
                    }, 0);

                    onCompleteRef.current?.(currentOverall, recordedStrokes, totalDuration);
                }
            } else {
                if (currentPoints.length > 0) {
                    attemptHistoryRef.current.push({
                        points: [...currentPoints],
                        strokeIndex: currentStrokeIndex,
                        status: 'error',
                        reason: 'incomplete',
                    });
                    onAttemptUpdateRef.current?.(
                        attemptHistoryRef.current.map((s) => ({ ...s, points: [...s.points] }))
                    );
                }
                activeUserPointsRef.current = [];
                setActiveUserPoints([]);
                progressIndexRef.current = 0;
                activePointScoresRef.current = [];
                onAccuracyChangeRef.current?.(calculateOverallAccuracy());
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
                    width: '100%',
                    height: '100%',
                }}
            />
        );
    }
);

export default WritingPractice;