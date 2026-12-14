import { useEffect, useRef, useState } from "react";
import { Letters } from "./letters";

// Tipos base para las coordenadas
export interface Point {
    x: number;
    y: number;
}

export interface LetterData {
    strokes: Point[][];
}

// --- Funciones auxiliares matemáticas ---
function getDistance(p1: Point, p2: Point) {
    return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
}

function distanceToSegment(p: Point, v: Point, w: Point) {
    const l2 = Math.pow(v.x - w.x, 2) + Math.pow(v.y - w.y, 2);
    if (l2 === 0) return getDistance(p, v);
    let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
    t = Math.max(0, Math.min(1, t));
    return getDistance(p, { x: v.x + t * (w.x - v.x), y: v.y + t * (w.y - v.y) });
}

function getDistanceToPath(p: Point, path: Point[]) {
    let minDistance = Infinity;
    for (let i = 0; i < path.length - 1; i++) {
        const d = distanceToSegment(p, path[i], path[i + 1]);
        if (d < minDistance) minDistance = d;
    }
    return minDistance;
}

const TOLERANCE = 0.1;

interface WritingPracticeProps {
    letter?: string;
    letterType?: "uppercase" | "lowercase" | "print" | "printlower";
    onComplete?: () => void;
    onStartLetterInWrongPosition?: () => void;
    onLetterPathFailed?: (index: number) => void;
    showDirectionArrows?: boolean;
    letterGuideLine?: "upper" | "lower" | "none";
    withPathNumbers?: boolean;
}

export default function WritingPractice({
    letter = "A",
    letterType = "uppercase",
    onComplete,
    onStartLetterInWrongPosition,
    onLetterPathFailed,
    showDirectionArrows = false,
    letterGuideLine = "none",
    withPathNumbers = false
}: WritingPracticeProps) {
    // Referencia al elemento DOM del canvas
    const canvasRef = useRef<HTMLCanvasElement>(null);

    // Estados para controlar si se está dibujando y guardar el trazo actual
    const [drawing, setDrawing] = useState<boolean>(false);
    const [currentStroke, setCurrentStroke] = useState<Point[]>([]);

    // Trazos completados y control de progreso
    const [completedStrokes, setCompletedStrokes] = useState<Point[][]>([]);
    const [currentPathIndex, setCurrentPathIndex] = useState<number>(0);
    const [isFailed, setIsFailed] = useState<boolean>(false);

    // Obtener los datos (trazos) correspondientes a la letra elegida
    const typeGroup = Letters[letterType] as Record<string, LetterData>;
    const letterData = typeGroup?.[letter]
        || typeGroup?.[letter.toUpperCase()]
        || typeGroup?.[letter.toLowerCase()];

    // Resetear estados si cambia la letra o el tipo
    useEffect(() => {
        setCompletedStrokes([]);
        setCurrentPathIndex(0);
        setCurrentStroke([]);
        setIsFailed(false);
    }, [letter, letterType]);

    // Efecto para inicializar el tamaño del canvas y registrar el listener de redimensionamiento
    useEffect(() => {
        resizeCanvas();

        window.addEventListener("resize", resizeCanvas);

        return () => {
            window.removeEventListener("resize", resizeCanvas);
        };
    }, [letter]);

    // Efecto secundario que vuelve a dibujar el canvas cada vez que cambian la letra o el trazo
    useEffect(() => {
        draw();
    }, [letter, letterType, currentStroke, completedStrokes, isFailed, showDirectionArrows, letterGuideLine, withPathNumbers]);

    // Función para establecer el tamaño interno del canvas para que coincida con su tamaño CSS,
    // escalándolo por el devicePixelRatio para que se vea nítido en pantallas de alta densidad (Retina)
    function resizeCanvas() {
        const canvas = canvasRef.current;

        if (!canvas) return;

        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;

        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;

        const ctx = canvas.getContext("2d");

        if (!ctx) return;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        draw();
    }

    // Función principal de renderizado en el canvas
    function draw() {
        const canvas = canvasRef.current;

        if (!canvas) return;

        const ctx = canvas.getContext("2d");
        const rect = canvas.getBoundingClientRect();

        if (!ctx) return;
        ctx.clearRect(0, 0, rect.width, rect.height);

        if (!letterData) return;

        drawBackgroundLines(ctx, rect.width, rect.height);
        drawGuide(ctx, rect.width, rect.height);
        drawUserStroke(ctx, rect.width, rect.height);
        drawInteractiveMarkers(ctx, rect.width, rect.height);
    }

    // Dibuja las líneas horizontales de cuaderno si se requiere (upper/lower)
    function drawBackgroundLines(ctx: CanvasRenderingContext2D, width: number, height: number) {
        if (letterGuideLine === "none") return;

        let minY = Infinity;
        let maxY = -Infinity;

        // Calculamos dinámicamente los límites de la letra actual
        letterData.strokes.forEach((stroke) => {
            stroke.forEach((p) => {
                if (p.y < minY) minY = p.y;
                if (p.y > maxY) maxY = p.y;
            });
        });

        if (minY === Infinity) minY = 0.2;
        if (maxY === -Infinity) maxY = 0.8;

        let topY = minY;
        let bottomY = maxY;

        if (letterGuideLine === "lower") {
            // Constante de posición superior para letras minúsculas
            topY = 0.55;
        }

        ctx.beginPath();
        // Línea superior
        ctx.moveTo(0, topY * height);
        ctx.lineTo(width, topY * height);
        // Línea inferior
        ctx.moveTo(0, bottomY * height);
        ctx.lineTo(width, bottomY * height);

        ctx.strokeStyle = "#cbd5e1"; // Gris claro para parecer cuaderno
        ctx.lineWidth = 2;
        ctx.setLineDash([]);
        ctx.stroke();
    }

    // Dibuja la plantilla (guía) de la letra que el usuario debe seguir
    function drawGuide(ctx: CanvasRenderingContext2D, width: number, height: number) {
        // Primera pasada: Dibujar TODAS las líneas grises (bases)
        letterData.strokes.forEach((stroke) => {
            if (stroke.length < 2) return;

            ctx.beginPath();
            stroke.forEach((point, index) => {
                const x = point.x * width;
                const y = point.y * height;
                if (index === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.strokeStyle = "#d1d5db";
            ctx.lineWidth = 28;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.stroke();

            // Línea interior discontinua
            ctx.beginPath();
            stroke.forEach((point, index) => {
                const x = point.x * width;
                const y = point.y * height;
                if (index === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.strokeStyle = "#94a3b8";
            ctx.lineWidth = 3;
            ctx.setLineDash([8, 8]);
            ctx.stroke();

            ctx.setLineDash([]);
        });

    }

    // Dibuja marcadores interactivos (flechas y círculos) SOLO para el path actual
    // Se ejecuta al final del todo para que el z-index sea el mayor y queden por encima de cualquier trazo
    function drawInteractiveMarkers(ctx: CanvasRenderingContext2D, width: number, height: number) {
        if (currentPathIndex < letterData.strokes.length) {
            const stroke = letterData.strokes[currentPathIndex];
            const strokeIndex = currentPathIndex;

            // Flecha de dirección
            if (showDirectionArrows) {
                const midIndex = Math.floor((stroke.length - 1) / 2);
                const p1 = stroke[midIndex];
                const p2 = stroke[midIndex + 1];

                const x1 = p1.x * width;
                const y1 = p1.y * height;
                const x2 = p2.x * width;
                const y2 = p2.y * height;

                const midX = (x1 + x2) / 2;
                const midY = (y1 + y2) / 2;
                const angle = Math.atan2(y2 - y1, x2 - x1);

                ctx.save();
                ctx.translate(midX, midY);
                ctx.rotate(angle);
                ctx.beginPath();
                ctx.moveTo(12, 0); // Punta de la flecha
                ctx.lineTo(-8, 8);
                ctx.lineTo(-8, -8);
                ctx.closePath();
                ctx.fillStyle = "#64748b"; // Gris oscuro para la flecha
                ctx.fill();
                ctx.restore();
            }

            const pathNumberStart = strokeIndex * 2 + 1;
            const pathNumberEnd = strokeIndex * 2 + 2;

            // Punto inicial
            const start = stroke[0];
            ctx.beginPath();
            ctx.arc(
                start.x * width,
                start.y * height,
                12, // Aumentado para que quepa el número
                0,
                Math.PI * 2
            );
            ctx.fillStyle = "#22c55e"; // verde
            ctx.fill();

            if (withPathNumbers) {
                ctx.font = "bold 14px sans-serif";
                ctx.fillStyle = "#ffffff";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(pathNumberStart.toString(), start.x * width, start.y * height);
            }

            // Punto final
            const end = stroke[stroke.length - 1];
            ctx.beginPath();
            ctx.arc(
                end.x * width,
                end.y * height,
                12, // Aumentado para que quepa el número
                0,
                Math.PI * 2
            );
            ctx.fillStyle = "#3b82f6"; // azul
            ctx.fill();

            if (withPathNumbers) {
                ctx.font = "bold 14px sans-serif";
                ctx.fillStyle = "#ffffff";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(pathNumberEnd.toString(), end.x * width, end.y * height);
            }
        }
    }

    // Dibuja el trazo actual interactivo que está haciendo el usuario con su puntero/dedo
    function drawUserStroke(ctx: CanvasRenderingContext2D, width: number, height: number) {
        // Dibujar los trazos ya completados en azul
        completedStrokes.forEach((stroke) => {
            if (stroke.length < 2) return;
            ctx.beginPath();
            stroke.forEach((point, index) => {
                const x = point.x * width;
                const y = point.y * height;
                if (index === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.strokeStyle = "#2563eb";
            ctx.lineWidth = 12;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.stroke();
        });

        // Dibujar el trazo actual
        if (currentStroke.length < 2) return;

        ctx.beginPath();

        currentStroke.forEach((point, index) => {
            const x = point.x * width;
            const y = point.y * height;

            if (index === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        });

        // Cambiar a rojo si ha fallado, azul si va bien
        ctx.strokeStyle = isFailed ? "#ef4444" : "#2563eb";
        ctx.lineWidth = 12;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.stroke();
    }

    // Obtiene las coordenadas del puntero normalizadas (valores entre 0 y 1)
    // respecto a la esquina superior izquierda del canvas
    function getPoint(event: React.PointerEvent<HTMLCanvasElement>): Point {
        const canvas = canvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();

        return {
            x: (event.clientX - rect.left) / rect.width,
            y: (event.clientY - rect.top) / rect.height,
        };
    }

    // Manejador que inicia el dibujo: captura el puntero y guarda el punto inicial
    function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
        if (!letterData) return;

        event.currentTarget.setPointerCapture(event.pointerId);

        const point = getPoint(event);

        if (currentPathIndex < letterData.strokes.length) {
            const expectedStart = letterData.strokes[currentPathIndex][0];
            const dist = getDistance(point, expectedStart);

            let failed = false;
            if (dist > TOLERANCE) {
                failed = true;
                if (onStartLetterInWrongPosition) {
                    onStartLetterInWrongPosition();
                }
            }
            setIsFailed(failed);
        }

        setDrawing(true);
        setCurrentStroke([point]);
    }

    // Manejador que se ejecuta al arrastrar/mover el puntero: añade puntos al trazo si está dibujando
    function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
        if (!drawing || !letterData) return;

        const point = getPoint(event);

        if (!isFailed && currentPathIndex < letterData.strokes.length) {
            const dist = getDistanceToPath(point, letterData.strokes[currentPathIndex]);
            if (dist > TOLERANCE) {
                setIsFailed(true);
                if (onLetterPathFailed) {
                    onLetterPathFailed(currentPathIndex);
                }
            }
        }

        setCurrentStroke((points) => [
            ...points,
            point,
        ]);
    }

    // Manejador que finaliza el dibujo al soltar o cancelar la acción del puntero
    function handlePointerUp() {
        if (!drawing || !letterData) return;

        setDrawing(false);

        if (currentPathIndex < letterData.strokes.length) {
            const targetPath = letterData.strokes[currentPathIndex];
            const expectedEnd = targetPath[targetPath.length - 1];

            if (!isFailed && currentStroke.length > 0) {
                const lastPoint = currentStroke[currentStroke.length - 1];
                if (getDistance(lastPoint, expectedEnd) <= TOLERANCE) {
                    // Completó el trazo correctamente
                    const newCompletedStrokes = [...completedStrokes, currentStroke];
                    setCompletedStrokes(newCompletedStrokes);
                    setCurrentStroke([]);

                    if (currentPathIndex + 1 < letterData.strokes.length) {
                        setCurrentPathIndex(currentPathIndex + 1);
                    } else {
                        // Terminó todos los trazos de la letra
                        if (onComplete) onComplete();
                    }
                    return;
                } else {
                    // Soltó antes de llegar al final del trazo
                    if (onLetterPathFailed) onLetterPathFailed(currentPathIndex);
                }
            }
        }

        // Si falló (se equivocó de camino, inicio o soltó antes), reseteamos el trazo actual
        setCurrentStroke([]);
        setIsFailed(false);
    }

    // Renderizado del componente que encapsula el canvas interactivo
    return (
        <div
            style={{
                width: "100%",
                maxWidth: 500,
                aspectRatio: "1 / 1",
                margin: "0 auto",
                touchAction: "none",
            }}
        >
            <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{
                    width: "100%",
                    height: "100%",
                    display: "block",
                    touchAction: "none",
                    background: "#ffffff",
                    borderRadius: 20,
                }}
            />
        </div>
    );
}
