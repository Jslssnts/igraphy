import React, { useState, useRef, useEffect } from 'react';
import { LetterData } from './letters';

interface WritingPracticeProps {
    letter: LetterData;
    showOutline?: boolean;
    showPdfReference?: boolean;
    onComplete?: () => void;
}

interface Point {
    x: number;
    y: number;
}

export const WritingPractice: React.FC<WritingPracticeProps> = ({
    letter,
    showOutline = true,
    showPdfReference = false,
    onComplete,
}) => {
    const [currentTraceIndex, setCurrentTraceIndex] = useState(0);
    const [completedTraces, setCompletedTraces] = useState<number[]>([]);
    const [userStrokes, setUserStrokes] = useState<Point[][]>([]);
    const [currentStroke, setCurrentStroke] = useState<Point[]>([]);
    const [isDrawing, setIsDrawing] = useState(false);

    const svgRef = useRef<SVGSVGElement | null>(null);
    const tracePathRefs = useRef<(SVGPathElement | null)[]>([]);
    const [traceStarts, setTraceStarts] = useState<{ x: number; y: number; angle: number }[]>([]);

    useEffect(() => {
        setCurrentTraceIndex(0);
        setCompletedTraces([]);
        setUserStrokes([]);
        setCurrentStroke([]);
        setIsDrawing(false);
    }, [letter]);

    // Calcular puntos iniciales para los círculos numerados (1, 2, 3...)
    useEffect(() => {
        const starts = letter.traces.map((_, idx) => {
            const pathEl = tracePathRefs.current[idx];
            if (!pathEl) return { x: 0, y: 0, angle: 0 };
            const p0 = pathEl.getPointAtLength(0);
            const p1 = pathEl.getPointAtLength(Math.min(5, pathEl.getTotalLength()));
            const angle = (Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180) / Math.PI;
            return { x: p0.x, y: p0.y, angle };
        });
        setTraceStarts(starts);
    }, [letter]);

    const getSvgCoordinates = (e: React.PointerEvent<SVGSVGElement>): Point | null => {
        const svg = svgRef.current;
        if (!svg) return null;
        const rect = svg.getBoundingClientRect();
        const scaleX = 400 / rect.width;
        const scaleY = 400 / rect.height;
        return {
            x: (e.clientX - rect.left) * scaleX,
            y: (e.clientY - rect.top) * scaleY,
        };
    };

    const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
        if (completedTraces.length >= letter.traces.length) return;
        const pt = getSvgCoordinates(e);
        if (!pt) return;

        const activePath = tracePathRefs.current[currentTraceIndex];
        if (activePath) {
            const startPt = activePath.getPointAtLength(0);
            const dist = Math.hypot(pt.x - startPt.x, pt.y - startPt.y);
            // Tolerancia generosa acorde al grosor del trazo redondeado del PDF
            if (dist <= 55) {
                e.currentTarget.setPointerCapture(e.pointerId);
                setIsDrawing(true);
                setCurrentStroke([pt]);
            }
        }
    };

    const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
        if (!isDrawing) return;
        const pt = getSvgCoordinates(e);
        if (!pt) return;

        setCurrentStroke((prev) => [...prev, pt]);

        const activePath = tracePathRefs.current[currentTraceIndex];
        if (activePath) {
            const totalLen = activePath.getTotalLength();
            const endPt = activePath.getPointAtLength(totalLen);
            const distToEnd = Math.hypot(pt.x - endPt.x, pt.y - endPt.y);

            if (distToEnd <= 50 && currentStroke.length > 4) {
                finishCurrentTrace();
            }
        }
    };

    const finishCurrentTrace = () => {
        setIsDrawing(false);
        const updatedCompleted = [...completedTraces, currentTraceIndex];
        setCompletedTraces(updatedCompleted);
        setUserStrokes((prev) => [...prev, currentStroke]);
        setCurrentStroke([]);

        if (currentTraceIndex + 1 < letter.traces.length) {
            setCurrentTraceIndex(currentTraceIndex + 1);
        } else if (onComplete) {
            onComplete();
        }
    };

    const handlePointerUp = () => {
        if (!isDrawing) return;
        setIsDrawing(false);
        setCurrentStroke([]);
    };

    const pointsToSvgPath = (pts: Point[]) => {
        if (pts.length === 0) return '';
        return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    };

    const bgColor = letter.bgColor || '#70CD4E';

    return (
        <div
            className="writing-practice-wrapper"
            style={{
                backgroundColor: bgColor,
                borderRadius: '24px',
                padding: '16px',
                display: 'flex',
                gap: '16px',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 10px 25px rgba(0,0,0,0.12)',
                transition: 'background-color 0.3s ease',
            }}
        >
            {/* Vista de la página correspondiente del PDF por letra */}
            {showPdfReference && letter.pdfPage && (
                <div
                    className="pdf-page-reference"
                    style={{
                        width: '280px',
                        height: '380px',
                        borderRadius: '16px',
                        overflow: 'hidden',
                        backgroundColor: '#fff',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.18)',
                        display: 'flex',
                        flexDirection: 'column',
                    }}
                >
                    <div
                        style={{
                            background: '#222',
                            color: '#fff',
                            fontSize: '12px',
                            padding: '6px 12px',
                            fontWeight: 600,
                            display: 'flex',
                            justifyContent: 'space-between',
                        }}
                    >
                        <span>Ficha PDF: {letter.char}</span>
                        <span>Pág. {letter.pdfPage} / 27</span>
                    </div>
                    <iframe
                        src={`/TRAC-LLETRA-IMPREMTA-PROJECTOR.pdf#page=${letter.pdfPage}&toolbar=0&navpanes=0&scrollbar=0`}
                        title={`Página ${letter.pdfPage} del PDF - Letra ${letter.char}`}
                        style={{
                            width: '100%',
                            height: '100%',
                            border: 'none',
                            pointerEvents: 'none',
                        }}
                    />
                </div>
            )}

            {/* Lienzo SVG interactivo con el estilo del PDF */}
            <svg
                ref={svgRef}
                viewBox="0 0 400 400"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                style={{
                    width: '100%',
                    maxWidth: '420px',
                    height: 'auto',
                    touchAction: 'none',
                    cursor: 'crosshair',
                    userSelect: 'none',
                }}
            >
                <defs>
                    {/* Flecha guía discontinua estilo PDF */}
                    <marker
                        id="pdf-arrow"
                        viewBox="0 0 10 10"
                        refX="6"
                        refY="5"
                        markerWidth="5"
                        markerHeight="5"
                        orient="auto-start-reverse"
                    >
                        <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#666666" />
                    </marker>
                </defs>

                {/* Paths ocultos para cálculo matemático de longitud y coordenadas */}
                {letter.traces.map((trace, idx) => (
                    <path
                        key={`calc-${trace.id}`}
                        ref={(el) => (tracePathRefs.current[idx] = el)}
                        d={trace.d}
                        fill="none"
                        stroke="transparent"
                    />
                ))}

                {/* CAPA 1 y 2: Contorno redondeado exterior negro + relleno blanco interior (como en el PDF) */}
                {showOutline && (
                    <g className="pdf-letter-outline">
                        {/* Borde exterior negro redondeado */}
                        {letter.traces.map((trace) => (
                            <path
                                key={`outline-border-${trace.id}`}
                                d={trace.d}
                                fill="none"
                                stroke="#111111"
                                strokeWidth={96}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        ))}
                        {/* Relleno blanco interior (fusiona intersecciones de trazos sin líneas internas) */}
                        {letter.traces.map((trace) => (
                            <path
                                key={`outline-fill-${trace.id}`}
                                d={trace.d}
                                fill="none"
                                stroke="#FFFFFF"
                                strokeWidth={84}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        ))}
                    </g>
                )}

                {/* CAPA 3: Guías discontinuas y flechas del PDF */}
                {showOutline &&
                    letter.traces.map((trace, idx) => {
                        const isCompleted = completedTraces.includes(idx);
                        const isActive = idx === currentTraceIndex && !isCompleted;
                        return (
                            <path
                                key={`guide-${trace.id}`}
                                d={trace.d}
                                fill="none"
                                stroke={isActive ? '#444444' : '#888888'}
                                strokeWidth={3.5}
                                strokeDasharray="7 7"
                                strokeLinecap="round"
                                markerEnd="url(#pdf-arrow)"
                                opacity={isCompleted ? 0.35 : 0.9}
                            />
                        );
                    })}

                {/* CAPA 4: Trazos completados por el usuario */}
                {userStrokes.map((stroke, idx) => (
                    <path
                        key={`user-stroke-${idx}`}
                        d={pointsToSvgPath(stroke)}
                        fill="none"
                        stroke={bgColor}
                        strokeWidth={46}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={0.75}
                    />
                ))}

                {/* CAPA 5: Trazo actual mientras se dibuja */}
                {currentStroke.length > 0 && (
                    <path
                        d={pointsToSvgPath(currentStroke)}
                        fill="none"
                        stroke={bgColor}
                        strokeWidth={46}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={0.85}
                    />
                )}

                {/* CAPA 6: Círculos numerados (1, 2, 3...) estilo ficha PDF */}
                {showOutline &&
                    traceStarts.map((start, idx) => {
                        const isCompleted = completedTraces.includes(idx);
                        const isActive = idx === currentTraceIndex && !isCompleted;
                        return (
                            <g
                                key={`badge-${idx}`}
                                transform={`translate(${start.x}, ${start.y})`}
                                opacity={isCompleted ? 0.45 : 1}
                            >
                                <circle
                                    r={15}
                                    fill={isActive ? '#222222' : '#4A4A4A'}
                                    stroke="#FFFFFF"
                                    strokeWidth={2}
                                />
                                <text
                                    textAnchor="middle"
                                    dy="0.35em"
                                    fill="#FFFFFF"
                                    fontSize="15"
                                    fontWeight="bold"
                                    fontFamily="system-ui, sans-serif"
                                >
                                    {idx + 1}
                                </text>
                            </g>
                        );
                    })}
            </svg>
        </div>
    );
};