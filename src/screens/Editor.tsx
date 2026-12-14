import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Letters } from '../letters';
import './Editor.css';

// Tipos
export type LetterType = 'uppercase' | 'lowercase' | 'print' | 'printlower';
export type LetterMode = 'defined' | 'new';
export type CanvasTool = 'select' | 'add';

export interface Point {
  x: number | string;
  y: number | string;
}

export type Segment = Point[];

export interface LetterData {
  strokes: Segment[];
}

interface PersistedEditorState {
  letterMode: LetterMode;
  selectedType: LetterType;
  selectedLetter: string;
  customLetterName: string;
  strokes: Segment[];
  showGrid: boolean;
  showGuides: boolean;
  showPointLabels: boolean;
}

interface HistoryEntry {
  strokes: Segment[];
  selectedSegmentIdx: number | null;
  selectedPointIdx: number | null;
}

const STORAGE_KEY = 'graphy-iedu:editor-state:v1';
const MAX_HISTORY = 100;

// Paleta de colores para los diferentes trazos
const SEGMENT_COLORS = [
  { stroke: '#2563eb', fill: '#dbeafe', badge: '#1d4ed8', border: '#93c5fd' }, // Azul
  { stroke: '#059669', fill: '#d1fae5', badge: '#047857', border: '#6ee7b7' }, // Esmeralda
  { stroke: '#d97706', fill: '#fef3c7', badge: '#b45309', border: '#fcd34d' }, // Ámbar
  { stroke: '#7c3aed', fill: '#ede9fe', badge: '#6d28d9', border: '#c4b5fd' }, // Púrpura
  { stroke: '#db2777', fill: '#fce7f3', badge: '#be185d', border: '#f9a8d4' }, // Rosa
  { stroke: '#0891b2', fill: '#cffafe', badge: '#0e7490', border: '#67e8f9' }, // Cian
  { stroke: '#ea580c', fill: '#ffedd5', badge: '#c2410c', border: '#fdba74' }, // Naranja
  { stroke: '#4f46e5', fill: '#e0e7ff', badge: '#4338ca', border: '#a5b4fc' }, // Índigo
];

const VALID_TYPES: LetterType[] = ['uppercase', 'lowercase', 'print', 'printlower'];

function toNum(val: number | string, fallback = 0): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
  const parsed = parseFloat(val);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function roundCoord(val: number, decimals = 3): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function distanceToSegmentPx(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function cloneDefinedStrokes(type: LetterType, letter: string): Segment[] {
  const group = Letters[type] as Record<string, { strokes: { x: number; y: number }[][] }>;
  const rawData = group?.[letter] || group?.[letter.toUpperCase()] || group?.[letter.toLowerCase()];
  if (rawData && Array.isArray(rawData.strokes)) {
    return rawData.strokes.map((stroke) => stroke.map((p) => ({ x: p.x, y: p.y })));
  }
  return [];
}

function isValidStrokes(value: unknown): value is Segment[] {
  if (!Array.isArray(value)) return false;
  return value.every(
    (seg) =>
      Array.isArray(seg) &&
      seg.every(
        (pt) =>
          pt !== null &&
          typeof pt === 'object' &&
          ('x' in pt) &&
          ('y' in pt) &&
          (typeof pt.x === 'number' || typeof pt.x === 'string') &&
          (typeof pt.y === 'number' || typeof pt.y === 'string')
      )
  );
}

function loadInitialEditorState(): PersistedEditorState {
  const fallback: PersistedEditorState = {
    letterMode: 'defined',
    selectedType: 'uppercase',
    selectedLetter: 'A',
    customLetterName: 'Ñ',
    strokes: cloneDefinedStrokes('uppercase', 'A'),
    showGrid: true,
    showGuides: true,
    showPointLabels: true,
  };

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedEditorState>;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const selectedType: LetterType = VALID_TYPES.includes(parsed.selectedType as LetterType)
      ? (parsed.selectedType as LetterType)
      : 'uppercase';
    const letterMode: LetterMode = parsed.letterMode === 'new' ? 'new' : 'defined';
    const available = Object.keys(Letters[selectedType] || {});
    const selectedLetter =
      typeof parsed.selectedLetter === 'string' && available.includes(parsed.selectedLetter)
        ? parsed.selectedLetter
        : available[0] || 'A';
    const customLetterName =
      typeof parsed.customLetterName === 'string' ? parsed.customLetterName : 'Ñ';
    const strokes = isValidStrokes(parsed.strokes)
      ? parsed.strokes.map((seg) => seg.map((p) => ({ x: p.x, y: p.y })))
      : cloneDefinedStrokes(selectedType, selectedLetter);

    return {
      letterMode,
      selectedType,
      selectedLetter,
      customLetterName,
      strokes,
      showGrid: typeof parsed.showGrid === 'boolean' ? parsed.showGrid : true,
      showGuides: typeof parsed.showGuides === 'boolean' ? parsed.showGuides : true,
      showPointLabels: typeof parsed.showPointLabels === 'boolean' ? parsed.showPointLabels : true,
    };
  } catch {
    return fallback;
  }
}

function legacyCopy(text: string): boolean {
  const previousFocus = document.activeElement as HTMLElement | null;
  const field = Object.assign(document.createElement('textarea'), { value: text });
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

export const EditorScreen = () => {
  // Cargar estado inicial desde localStorage una sola vez para no perder cambios al volver a /editor
  const initialStateRef = useRef<PersistedEditorState | null>(null);
  if (initialStateRef.current === null) {
    initialStateRef.current = loadInitialEditorState();
  }
  const initial = initialStateRef.current;

  const [letterMode, setLetterMode] = useState<LetterMode>(initial.letterMode);
  const [selectedType, setSelectedType] = useState<LetterType>(initial.selectedType);
  const [selectedLetter, setSelectedLetter] = useState<string>(initial.selectedLetter);
  const [customLetterName, setCustomLetterName] = useState<string>(initial.customLetterName);
  const [strokes, setStrokes] = useState<Segment[]>(initial.strokes);

  // Opciones de visualización y herramienta de lienzo
  const [showGrid, setShowGrid] = useState<boolean>(initial.showGrid);
  const [showGuides, setShowGuides] = useState<boolean>(initial.showGuides);
  const [showPointLabels, setShowPointLabels] = useState<boolean>(initial.showPointLabels);
  const [canvasTool, setCanvasTool] = useState<CanvasTool>(
    initial.letterMode === 'new' && initial.strokes.length === 0 ? 'add' : 'select'
  );

  // Feedback de acciones
  const [copyStatus, setCopyStatus] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [statusError, setStatusError] = useState<boolean>(false);

  // Estados de interacción con el canvas
  const [selectedSegmentIdx, setSelectedSegmentIdx] = useState<number | null>(
    initial.strokes.length > 0 ? 0 : null
  );
  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(
    initial.strokes[0]?.length ? 0 : null
  );
  const [draggingPoint, setDraggingPoint] = useState<{ segmentIdx: number; pointIdx: number } | null>(null);
  const [hoveredPoint, setHoveredPoint] = useState<{ segmentIdx: number; pointIdx: number } | null>(null);
  const [hoveredSegmentIdx, setHoveredSegmentIdx] = useState<number | null>(null);
  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number } | null>(null);

  // Historial de deshacer (Ctrl+Z)
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const customNameInputRef = useRef<HTMLInputElement>(null);
  const lastLiveMsgRef = useRef<string>('');
  const copyTimerRef = useRef<number | null>(null);
  const dragStartSnapshotRef = useRef<HistoryEntry | null>(null);

  const latestStateRef = useRef<HistoryEntry>({
    strokes,
    selectedSegmentIdx,
    selectedPointIdx,
  });
  latestStateRef.current = { strokes, selectedSegmentIdx, selectedPointIdx };

  const historyRef = useRef<HistoryEntry[]>(history);
  historyRef.current = history;

  const createSnapshot = useCallback((): HistoryEntry => {
    const cur = latestStateRef.current;
    return {
      strokes: structuredClone(cur.strokes),
      selectedSegmentIdx: cur.selectedSegmentIdx,
      selectedPointIdx: cur.selectedPointIdx,
    };
  }, []);

  const pushHistory = useCallback(
    (snapshot?: HistoryEntry) => {
      const entry = snapshot ? structuredClone(snapshot) : createSnapshot();
      setHistory((prev) => [...prev.slice(-(MAX_HISTORY - 1)), entry]);
    },
    [createSnapshot]
  );

  const activeLetterLabel =
    letterMode === 'new' ? customLetterName.trim() || 'Nueva' : selectedLetter;

  const announceStatus = useCallback((msg: string, isError = false) => {
    let finalMsg = msg;
    if (finalMsg && finalMsg === lastLiveMsgRef.current) {
      finalMsg += '\u00A0';
    }
    lastLiveMsgRef.current = finalMsg;
    setStatusError(isError);
    setStatusMessage(finalMsg);
  }, []);

  const handleUndo = useCallback(() => {
    const currentHistory = historyRef.current;
    if (currentHistory.length === 0) {
      announceStatus('No hay más cambios para deshacer');
      return;
    }
    const previous = currentHistory[currentHistory.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setStrokes(structuredClone(previous.strokes));
    setSelectedSegmentIdx(previous.selectedSegmentIdx);
    setSelectedPointIdx(previous.selectedPointIdx);
    setDraggingPoint(null);
    dragStartSnapshotRef.current = null;
    announceStatus('Último cambio deshecho');
  }, [announceStatus]);

  const finishDragging = useCallback(() => {
    if (dragStartSnapshotRef.current) {
      const before = dragStartSnapshotRef.current;
      dragStartSnapshotRef.current = null;
      if (JSON.stringify(before.strokes) !== JSON.stringify(latestStateRef.current.strokes)) {
        pushHistory(before);
      }
    }
    setDraggingPoint(null);
  }, [pushHistory]);

  // Deshabilitar el scroll de la página (y selección accidental) mientras se arrastra un punto
  const isDragging = draggingPoint !== null;
  useEffect(() => {
    if (!isDragging) return;

    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPaddingRight = body.style.paddingRight;
    const prevBodyUserSelect = body.style.userSelect;
    const prevBodyTouchAction = body.style.touchAction;

    const scrollbarWidth = window.innerWidth - html.clientWidth;
    if (scrollbarWidth > 0) {
      const computedPadRight = parseFloat(getComputedStyle(body).paddingRight) || 0;
      body.style.paddingRight = `${computedPadRight + scrollbarWidth}px`;
    }

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overflow = 'hidden';
    body.style.userSelect = 'none';
    body.style.touchAction = 'none';

    const preventScroll = (ev: Event) => {
      ev.preventDefault();
    };

    window.addEventListener('wheel', preventScroll, { passive: false });
    window.addEventListener('touchmove', preventScroll, { passive: false });
    window.addEventListener('blur', finishDragging);

    return () => {
      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overflow = prevBodyOverflow;
      body.style.paddingRight = prevBodyPaddingRight;
      body.style.userSelect = prevBodyUserSelect;
      body.style.touchAction = prevBodyTouchAction;
      window.removeEventListener('wheel', preventScroll);
      window.removeEventListener('touchmove', preventScroll);
      window.removeEventListener('blur', finishDragging);
    };
  }, [isDragging, finishDragging]);

  // Guardar automáticamente en localStorage cada vez que cambia la letra o configuración
  useEffect(() => {
    try {
      const payload: PersistedEditorState = {
        letterMode,
        selectedType,
        selectedLetter,
        customLetterName,
        strokes,
        showGrid,
        showGuides,
        showPointLabels,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignorar errores de cuota o modo privado
    }
  }, [letterMode, selectedType, selectedLetter, customLetterName, strokes, showGrid, showGuides, showPointLabels]);

  // Fallback de roving tabindex para focusgroup cuando el navegador no lo soporta nativamente
  useEffect(() => {
    const bar = toolbarRef.current;
    if (!bar || 'focusGroup' in HTMLElement.prototype) return;

    const getItems = () =>
      Array.from(bar.querySelectorAll<HTMLButtonElement>('button.editor-toolbar-btn'));

    const initItems = getItems();
    initItems.forEach((btn, i) => {
      btn.tabIndex = i === 0 ? 0 : -1;
    });

    const handleFocusIn = (e: FocusEvent) => {
      const items = getItems();
      const target = e.target as HTMLButtonElement | null;
      if (!target || !items.includes(target)) return;
      items.forEach((btn) => {
        btn.tabIndex = btn === target ? 0 : -1;
      });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const items = getItems();
      if (items.length === 0) return;
      const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);
      if (currentIdx === -1) return;

      const rtl = getComputedStyle(bar).direction === 'rtl';
      let nextIdx: number | null = null;
      if (e.key === 'ArrowRight') nextIdx = (currentIdx + (rtl ? -1 : 1) + items.length) % items.length;
      else if (e.key === 'ArrowLeft') nextIdx = (currentIdx + (rtl ? 1 : -1) + items.length) % items.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = items.length - 1;

      if (nextIdx !== null) {
        e.preventDefault();
        items[nextIdx].focus();
      }
    };

    bar.addEventListener('focusin', handleFocusIn);
    bar.addEventListener('keydown', handleKeyDown);
    return () => {
      bar.removeEventListener('focusin', handleFocusIn);
      bar.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Lista de letras disponibles según el tipo
  const availableLetters = Object.keys(Letters[selectedType] || {});

  // Cargar una letra definida explícitamente
  const handleLoadDefinedLetter = useCallback(
    (type: LetterType, letter: string) => {
      const nextStrokes = cloneDefinedStrokes(type, letter);
      setLetterMode('defined');
      setSelectedType(type);
      setSelectedLetter(letter);
      setStrokes(nextStrokes);
      setHistory([]);
      setSelectedSegmentIdx(nextStrokes.length > 0 ? 0 : null);
      setSelectedPointIdx(nextStrokes[0]?.length ? 0 : null);
      setCanvasTool('select');
      announceStatus(`Letra "${letter}" cargada`);
    },
    [announceStatus]
  );

  // Crear una nueva letra desde cero
  const handleCreateNewLetter = () => {
    setLetterMode('new');
    setStrokes([]);
    setHistory([]);
    setSelectedSegmentIdx(null);
    setSelectedPointIdx(null);
    setCanvasTool('add');
    announceStatus('Nueva letra creada: haz clic en el lienzo para añadir puntos');
    requestAnimationFrame(() => customNameInputRef.current?.focus());
  };

  // Vaciar todos los trazos de la letra actual
  const handleClearStrokes = () => {
    if (strokes.length > 0) {
      pushHistory();
    }
    setStrokes([]);
    setSelectedSegmentIdx(null);
    setSelectedPointIdx(null);
    setCanvasTool('add');
    announceStatus('Trazos vaciados');
  };

  // Restablecer letra definida a su configuración original
  const handleReset = () => {
    if (letterMode === 'new') {
      handleClearStrokes();
    } else {
      const original = cloneDefinedStrokes(selectedType, selectedLetter);
      if (JSON.stringify(original) !== JSON.stringify(strokes)) {
        pushHistory();
      }
      setStrokes(original);
      setSelectedSegmentIdx(original.length > 0 ? 0 : null);
      setSelectedPointIdx(original[0]?.length ? 0 : null);
      setCanvasTool('select');
      announceStatus(`Letra "${selectedLetter}" restablecida a sus valores originales`);
    }
  };

  // Actualizar una coordenada de un punto
  const handlePointChange = useCallback(
    (
      segmentIdx: number,
      pointIdx: number,
      axis: 'x' | 'y',
      value: string | number,
      recordHistory = true
    ) => {
      if (recordHistory) {
        pushHistory();
      }
      setStrokes((prev) =>
        prev.map((segment, sIdx) => {
          if (sIdx !== segmentIdx) return segment;
          return segment.map((point, pIdx) => {
            if (pIdx !== pointIdx) return point;
            return { ...point, [axis]: value };
          });
        })
      );
    },
    [pushHistory]
  );

  // Mover el punto seleccionado mediante delta (para cursores del teclado)
  const moveSelectedPoint = useCallback(
    (dx: number, dy: number) => {
      if (selectedSegmentIdx === null || selectedPointIdx === null) return;
      pushHistory();
      setStrokes((prev) =>
        prev.map((segment, sIdx) => {
          if (sIdx !== selectedSegmentIdx) return segment;
          return segment.map((point, pIdx) => {
            if (pIdx !== selectedPointIdx) return point;
            const curX = toNum(point.x, 0.5);
            const curY = toNum(point.y, 0.5);
            return {
              x: roundCoord(clamp01(curX + dx), 3),
              y: roundCoord(clamp01(curY + dy), 3),
            };
          });
        })
      );
    },
    [selectedSegmentIdx, selectedPointIdx, pushHistory]
  );

  // Añadir un punto intermedio en la media del punto actual y el siguiente
  const handleAddPoint = (segmentIdx: number, anchorPointIdx?: number) => {
    const targetSegment = strokes[segmentIdx] || [];
    pushHistory();

    let newPoint: Point = { x: 0.5, y: 0.5 };
    let insertIdx = 0;

    if (targetSegment.length === 0) {
      insertIdx = 0;
    } else if (targetSegment.length === 1) {
      const only = targetSegment[0];
      newPoint = {
        x: Math.min(0.95, roundCoord(toNum(only.x, 0.5) + 0.05, 3)),
        y: Math.min(0.95, roundCoord(toNum(only.y, 0.5) + 0.05, 3)),
      };
      insertIdx = 1;
    } else {
      let baseIdx: number;
      if (typeof anchorPointIdx === 'number') {
        baseIdx = anchorPointIdx;
      } else if (selectedSegmentIdx === segmentIdx && selectedPointIdx !== null) {
        baseIdx = selectedPointIdx;
      } else {
        baseIdx = 0;
      }

      // Si el punto actual es el último, usar el par anterior (n-2 y n-1) para quedar en medio y no al final
      const pairStartIdx = Math.max(0, Math.min(baseIdx, targetSegment.length - 2));
      const pA = targetSegment[pairStartIdx];
      const pB = targetSegment[pairStartIdx + 1];

      newPoint = {
        x: roundCoord(clamp01((toNum(pA.x, 0.5) + toNum(pB.x, 0.5)) / 2), 3),
        y: roundCoord(clamp01((toNum(pA.y, 0.5) + toNum(pB.y, 0.5)) / 2), 3),
      };
      insertIdx = pairStartIdx + 1;
    }

    setStrokes((prev) =>
      prev.map((seg, idx) => {
        if (idx !== segmentIdx) return seg;
        return [...seg.slice(0, insertIdx), newPoint, ...seg.slice(insertIdx)];
      })
    );
    setSelectedSegmentIdx(segmentIdx);
    setSelectedPointIdx(insertIdx);
    announceStatus(`Punto intermedio P${insertIdx} insertado en el trazo ${segmentIdx + 1}`);
  };

  // Eliminar un punto de un segmento
  const handleRemovePoint = useCallback(
    (segmentIdx: number, pointIdx: number) => {
      const currentSeg = latestStateRef.current.strokes[segmentIdx];
      if (!currentSeg || currentSeg.length <= 1) return;
      pushHistory();
      setStrokes((prev) => {
        if (!prev[segmentIdx] || prev[segmentIdx].length <= 1) return prev;
        return prev.map((seg, idx) =>
          idx === segmentIdx ? seg.filter((_, pIdx) => pIdx !== pointIdx) : seg
        );
      });
      if (selectedSegmentIdx === segmentIdx && selectedPointIdx !== null) {
        if (selectedPointIdx === pointIdx) {
          setSelectedPointIdx(Math.max(0, pointIdx - 1));
        } else if (selectedPointIdx > pointIdx) {
          setSelectedPointIdx(selectedPointIdx - 1);
        }
      }
    },
    [selectedSegmentIdx, selectedPointIdx, pushHistory]
  );

  // Añadir un nuevo trazo/segmento
  const handleAddSegment = () => {
    pushHistory();
    const newSegment: Segment = [
      { x: 0.3, y: 0.5 },
      { x: 0.7, y: 0.5 },
    ];
    const newIdx = strokes.length;
    setStrokes((prev) => [...prev, newSegment]);
    setSelectedSegmentIdx(newIdx);
    setSelectedPointIdx(0);
    announceStatus(`Trazo ${newIdx + 1} añadido`);
  };

  // Eliminar un trazo completo
  const handleRemoveSegment = (segmentIdx: number) => {
    pushHistory();
    const nextLength = strokes.length - 1;
    setStrokes((prev) => prev.filter((_, idx) => idx !== segmentIdx));
    if (selectedSegmentIdx === segmentIdx) {
      if (nextLength > 0) {
        const nextIdx = Math.max(0, segmentIdx - 1);
        setSelectedSegmentIdx(nextIdx);
        setSelectedPointIdx(0);
      } else {
        setSelectedSegmentIdx(null);
        setSelectedPointIdx(null);
      }
    } else if (selectedSegmentIdx !== null && selectedSegmentIdx > segmentIdx) {
      setSelectedSegmentIdx(selectedSegmentIdx - 1);
    }
    announceStatus(`Trazo ${segmentIdx + 1} eliminado`);
  };

  // Dar la vuelta a un trazo en espejo (el punto donde empieza pasa a ser donde acaba y viceversa)
  const handleReverseSegment = (segmentIdx: number) => {
    const target = strokes[segmentIdx];
    if (!target || target.length < 2) return;
    pushHistory();
    const len = target.length;

    setStrokes((prev) =>
      prev.map((seg, idx) => (idx === segmentIdx ? [...seg].reverse() : seg))
    );

    if (selectedSegmentIdx === segmentIdx && selectedPointIdx !== null) {
      setSelectedPointIdx(len - 1 - selectedPointIdx);
    }
    announceStatus(`Trazo ${segmentIdx + 1} invertido (inicio ↔ fin)`);
  };

  // Seleccionar un trazo y su primer punto si no tenía punto activo
  const selectStroke = (segmentIdx: number) => {
    setSelectedSegmentIdx(segmentIdx);
    const seg = strokes[segmentIdx];
    if (seg && seg.length > 0) {
      if (selectedSegmentIdx !== segmentIdx || selectedPointIdx === null || selectedPointIdx >= seg.length) {
        setSelectedPointIdx(0);
      }
    } else {
      setSelectedPointIdx(null);
    }
  };

  // Atajos de teclado: Ctrl+Z para deshacer y cursores (flechas) para mover el punto seleccionado
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;

      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'z'
      ) {
        if (
          target &&
          (target === customNameInputRef.current ||
            target.matches('textarea, [contenteditable="true"]'))
        ) {
          return;
        }
        e.preventDefault();
        handleUndo();
        return;
      }

      if (
        target &&
        (target.matches('input, textarea, select, [contenteditable="true"]') ||
          target.closest('[role="toolbar"]'))
      ) {
        return;
      }

      if (selectedSegmentIdx === null || selectedPointIdx === null) return;
      const seg = strokes[selectedSegmentIdx];
      if (!seg || !seg[selectedPointIdx]) return;

      const step = e.shiftKey ? 0.05 : e.altKey ? 0.005 : 0.01;

      switch (e.key) {
        case 'ArrowUp':
          e.preventDefault();
          moveSelectedPoint(0, -step);
          break;
        case 'ArrowDown':
          e.preventDefault();
          moveSelectedPoint(0, step);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          moveSelectedPoint(-step, 0);
          break;
        case 'ArrowRight':
          e.preventDefault();
          moveSelectedPoint(step, 0);
          break;
        case '[':
          e.preventDefault();
          setSelectedPointIdx((selectedPointIdx - 1 + seg.length) % seg.length);
          break;
        case ']':
          e.preventDefault();
          setSelectedPointIdx((selectedPointIdx + 1) % seg.length);
          break;
        case 'Delete':
        case 'Backspace':
          if (document.activeElement === canvasRef.current && seg.length > 1) {
            e.preventDefault();
            handleRemovePoint(selectedSegmentIdx, selectedPointIdx);
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedSegmentIdx, selectedPointIdx, strokes, moveSelectedPoint, handleRemovePoint, handleUndo]);

  // Generar objeto JSON limpio con coordenadas numéricas
  const cleanJsonData = {
    strokes: strokes.map((segment) =>
      segment.map((p) => {
        const numX = toNum(p.x, 0);
        const numY = toNum(p.y, 0);
        return {
          x: roundCoord(clamp01(numX), 3),
          y: roundCoord(clamp01(numY), 3),
        };
      })
    ),
  };

  const formattedJsonString = JSON.stringify(cleanJsonData, null, 2);

  // Copiar texto al portapapeles con fallback y feedback accesible
  const copyTextWithFeedback = async (text: string, successLabel: string) => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }

    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      try {
        ok = legacyCopy(text);
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopyStatus(successLabel);
      announceStatus(successLabel);
    } else {
      setCopyStatus(null);
      announceStatus('Error al copiar al portapapeles', true);
    }

    copyTimerRef.current = window.setTimeout(() => {
      setCopyStatus(null);
      copyTimerRef.current = null;
    }, 2200);
  };

  const handleCopyJson = () => {
    void copyTextWithFeedback(formattedJsonString, 'JSON copiado');
  };

  const handleCopyLettersEntry = () => {
    const validJsKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(activeLetterLabel)
      ? activeLetterLabel
      : JSON.stringify(activeLetterLabel);
    const entry = `    ${validJsKey}: ${formattedJsonString},`;
    void copyTextWithFeedback(entry, 'Entrada de letters.ts copiada');
  };

  // Exportar JSON como archivo descargable .json
  const handleExportJson = () => {
    const safeName = activeLetterLabel.replace(/[^a-zA-Z0-9_-]/g, '_') || 'letra';
    const prefix = letterMode === 'new' ? 'nueva' : selectedType;
    const filename = `${prefix}-${safeName}.json`;
    const blob = new Blob([formattedJsonString], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    announceStatus(`Archivo ${filename} exportado`);
  };

  // Dibujar en el canvas
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = window.devicePixelRatio || 1;

    if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const width = rect.width;
    const height = rect.height;

    // Fondo blanco
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    // 1. Cuadrícula de coordenadas (0.1 a 0.9)
    if (showGrid) {
      for (let i = 1; i < 10; i++) {
        const isCenter = i === 5;
        const posX = (i / 10) * width;
        const posY = (i / 10) * height;

        ctx.strokeStyle = isCenter ? '#cbd5e1' : '#e2e8f0';
        ctx.lineWidth = isCenter ? 1.5 : 1;

        ctx.beginPath();
        ctx.moveTo(posX, 0);
        ctx.lineTo(posX, height);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, posY);
        ctx.lineTo(width, posY);
        ctx.stroke();

        if (i % 2 === 0) {
          ctx.fillStyle = '#94a3b8';
          ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText((i / 10).toFixed(1), posX, 4);

          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText((i / 10).toFixed(1), 4, posY);
        }
      }
    }

    // 2. Líneas de pauta escolar
    if (showGuides) {
      const guideLines = [
        { y: 0.15, label: 'Superior (0.15)', color: '#cbd5e1', dash: [4, 4] },
        { y: 0.5, label: 'Media (0.50)', color: '#94a3b8', dash: [6, 4] },
        { y: 0.85, label: 'Base (0.85)', color: '#3b82f6', dash: [] },
      ];

      guideLines.forEach((guide) => {
        const yPos = guide.y * height;
        ctx.beginPath();
        ctx.setLineDash(guide.dash);
        ctx.strokeStyle = guide.color;
        ctx.lineWidth = 1.5;
        ctx.moveTo(0, yPos);
        ctx.lineTo(width, yPos);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#64748b';
        ctx.font = '10px system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(guide.label, width - 8, yPos - 3);
      });
    }

    // 3. Renderizar cada trazo
    strokes.forEach((segment, sIdx) => {
      if (segment.length === 0) return;

      const colorScheme = SEGMENT_COLORS[sIdx % SEGMENT_COLORS.length];
      const isSegmentSelected = selectedSegmentIdx === sIdx;
      const isSegmentHovered = hoveredSegmentIdx === sIdx;

      const pts = segment.map((p) => ({
        x: toNum(p.x, 0) * width,
        y: toNum(p.y, 0) * height,
      }));

      if (pts.length > 1) {
        // Tubo guía
        ctx.beginPath();
        pts.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.strokeStyle = isSegmentSelected
          ? colorScheme.border
          : isSegmentHovered
            ? '#cbd5e1'
            : '#e2e8f0';
        ctx.lineWidth = isSegmentSelected ? 28 : 22;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Línea principal del trazo
        ctx.beginPath();
        pts.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.strokeStyle = colorScheme.stroke;
        ctx.lineWidth = isSegmentSelected ? 4.5 : 2.75;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Flechas de dirección entre cada par de puntos
        for (let i = 0; i < pts.length - 1; i++) {
          const p1 = pts[i];
          const p2 = pts[i + 1];
          const segLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
          if (segLen < 14) continue;

          const midX = (p1.x + p2.x) / 2;
          const midY = (p1.y + p2.y) / 2;
          const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);

          ctx.save();
          ctx.translate(midX, midY);
          ctx.rotate(angle);
          ctx.beginPath();
          ctx.moveTo(8, 0);
          ctx.lineTo(-6, 5);
          ctx.lineTo(-6, -5);
          ctx.closePath();
          ctx.fillStyle = colorScheme.stroke;
          ctx.fill();
          ctx.restore();
        }
      }

      // Puntos de control
      pts.forEach((pt, pIdx) => {
        const isStart = pIdx === 0;
        const isEnd = pts.length > 1 && pIdx === pts.length - 1;
        const isHovered = hoveredPoint?.segmentIdx === sIdx && hoveredPoint?.pointIdx === pIdx;
        const isSelected = selectedSegmentIdx === sIdx && selectedPointIdx === pIdx;
        const isDragging = draggingPoint?.segmentIdx === sIdx && draggingPoint?.pointIdx === pIdx;

        // Halo de selección/hover
        if (isHovered || isSelected || isDragging) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 15, 0, Math.PI * 2);
          ctx.fillStyle = colorScheme.fill;
          ctx.fill();
          ctx.strokeStyle = isSelected ? '#0f172a' : colorScheme.stroke;
          ctx.lineWidth = isSelected ? 2 : 1.5;
          ctx.stroke();
        }

        // Anillo exterior para el punto final (distingue inicio vs fin visualmente)
        if (isEnd) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 11, 0, Math.PI * 2);
          ctx.strokeStyle = colorScheme.stroke;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([3, 2]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Círculo del punto
        ctx.beginPath();
        const radius = isStart ? 9 : 7.5;
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = isStart ? colorScheme.stroke : '#ffffff';
        ctx.fill();
        ctx.strokeStyle = colorScheme.stroke;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        if (showPointLabels) {
          ctx.fillStyle = isStart ? '#ffffff' : colorScheme.badge;
          ctx.font = 'bold 9px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${pIdx}`, pt.x, pt.y);

          if (isHovered || isSelected || isDragging) {
            const rawP = segment[pIdx];
            const coordText = `(${toNum(rawP.x).toFixed(2)}, ${toNum(rawP.y).toFixed(2)})`;
            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 10px ui-monospace, SFMono-Regular, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(coordText, pt.x, Math.max(14, pt.y - 17));
          }
        }
      });
    });

    ctx.restore();
  }, [
    strokes,
    showGrid,
    showGuides,
    showPointLabels,
    selectedSegmentIdx,
    selectedPointIdx,
    hoveredPoint,
    hoveredSegmentIdx,
    draggingPoint,
  ]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const handleResize = () => draw();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [draw]);

  // Detección de punto bajo el cursor
  const findPointAtCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const mouseX = clientX - rect.left;
    const mouseY = clientY - rect.top;
    const hitRadius = 14;

    // Priorizar el trazo actualmente seleccionado para facilitar edición cuando hay superposición
    const order = strokes.map((_, i) => i);
    if (selectedSegmentIdx !== null && selectedSegmentIdx < strokes.length) {
      order.sort((a, b) => (a === selectedSegmentIdx ? -1 : b === selectedSegmentIdx ? 1 : a - b));
    }

    for (const sIdx of order) {
      const segment = strokes[sIdx];
      for (let pIdx = 0; pIdx < segment.length; pIdx++) {
        const p = segment[pIdx];
        const px = toNum(p.x) * rect.width;
        const py = toNum(p.y) * rect.height;
        if (Math.hypot(mouseX - px, mouseY - py) <= hitRadius) {
          return { segmentIdx: sIdx, pointIdx: pIdx };
        }
      }
    }
    return null;
  };

  // Detección de línea/trazo bajo el cursor para seleccionar trazo directamente en el lienzo
  const findStrokeAtCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const mouseX = clientX - rect.left;
    const mouseY = clientY - rect.top;
    const threshold = 16;

    let best: { segmentIdx: number; dist: number; closestPointIdx: number } | null = null;

    for (let sIdx = 0; sIdx < strokes.length; sIdx++) {
      const segment = strokes[sIdx];
      if (segment.length < 2) continue;

      for (let pIdx = 0; pIdx < segment.length - 1; pIdx++) {
        const ax = toNum(segment[pIdx].x) * rect.width;
        const ay = toNum(segment[pIdx].y) * rect.height;
        const bx = toNum(segment[pIdx + 1].x) * rect.width;
        const by = toNum(segment[pIdx + 1].y) * rect.height;
        const d = distanceToSegmentPx(mouseX, mouseY, ax, ay, bx, by);
        if (d <= threshold && (!best || d < best.dist)) {
          const da = Math.hypot(mouseX - ax, mouseY - ay);
          const db = Math.hypot(mouseX - bx, mouseY - by);
          best = {
            segmentIdx: sIdx,
            dist: d,
            closestPointIdx: da <= db ? pIdx : pIdx + 1,
          };
        }
      }
    }
    return best;
  };

  // Eventos Pointer en el Canvas (soporta ratón, lápiz y táctil)
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.focus({ preventScroll: true });

    const rect = canvas.getBoundingClientRect();
    const normX = roundCoord(clamp01((e.clientX - rect.left) / rect.width), 2);
    const normY = roundCoord(clamp01((e.clientY - rect.top) / rect.height), 2);

    if (canvasTool === 'add') {
      pushHistory();
      // Añadir punto al trazo seleccionado o crear trazo 1 si no hay ninguno
      if (strokes.length === 0 || selectedSegmentIdx === null || !strokes[selectedSegmentIdx]) {
        const nextIdx = strokes.length;
        setStrokes((prev) => [...prev, [{ x: normX, y: normY }]]);
        setSelectedSegmentIdx(nextIdx);
        setSelectedPointIdx(0);
      } else {
        const targetIdx = selectedSegmentIdx;
        const newPointIdx = strokes[targetIdx].length;
        setStrokes((prev) =>
          prev.map((seg, idx) => (idx === targetIdx ? [...seg, { x: normX, y: normY }] : seg))
        );
        setSelectedPointIdx(newPointIdx);
      }
      return;
    }

    const hitPoint = findPointAtCoords(e.clientX, e.clientY);
    if (hitPoint) {
      e.preventDefault();
      dragStartSnapshotRef.current = createSnapshot();
      canvas.setPointerCapture(e.pointerId);
      setSelectedSegmentIdx(hitPoint.segmentIdx);
      setSelectedPointIdx(hitPoint.pointIdx);
      setDraggingPoint(hitPoint);
      return;
    }

    const hitStroke = findStrokeAtCoords(e.clientX, e.clientY);
    if (hitStroke) {
      setSelectedSegmentIdx(hitStroke.segmentIdx);
      setSelectedPointIdx(hitStroke.closestPointIdx);
      return;
    }

    setSelectedPointIdx(null);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const normX = roundCoord(clamp01((e.clientX - rect.left) / rect.width), 2);
    const normY = roundCoord(clamp01((e.clientY - rect.top) / rect.height), 2);
    setCursorCoords({ x: normX, y: normY });

    if (draggingPoint) {
      e.preventDefault();
      handlePointChange(draggingPoint.segmentIdx, draggingPoint.pointIdx, 'x', normX, false);
      handlePointChange(draggingPoint.segmentIdx, draggingPoint.pointIdx, 'y', normY, false);
      return;
    }

    if (canvasTool === 'select') {
      const hitPt = findPointAtCoords(e.clientX, e.clientY);
      setHoveredPoint(hitPt);
      if (!hitPt) {
        const hitSeg = findStrokeAtCoords(e.clientX, e.clientY);
        setHoveredSegmentIdx(hitSeg ? hitSeg.segmentIdx : null);
      } else {
        setHoveredSegmentIdx(hitPt.segmentIdx);
      }
    } else {
      setHoveredPoint(null);
      setHoveredSegmentIdx(null);
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (draggingPoint && canvasRef.current?.hasPointerCapture(e.pointerId)) {
      canvasRef.current.releasePointerCapture(e.pointerId);
    }
    finishDragging();
  };

  const handleCanvasPointerLeave = () => {
    if (!draggingPoint) {
      setHoveredPoint(null);
      setHoveredSegmentIdx(null);
      setCursorCoords(null);
    }
  };

  const selectedSegment = selectedSegmentIdx !== null ? strokes[selectedSegmentIdx] : null;
  const selectedPoint =
    selectedSegment && selectedPointIdx !== null ? selectedSegment[selectedPointIdx] : null;
  const canReverseSelected = Boolean(selectedSegment && selectedSegment.length >= 2);

  return (
    <div className="editor-page">
      {/* Barra superior de selección, creación y acciones de letra */}
      <div className="editor-header-bar">
        <div className="editor-title-wrap">
          <h1 className="editor-title">Editor de Trazos y Letras</h1>
          <p className="editor-subtitle">
            Carga letras definidas o crea nuevas, mueve puntos con el ratón o las flechas y exporta el JSON
          </p>
        </div>

        <div className="editor-letter-controls">
          <label className="editor-field-label">
            Categoría:
            <select
              className="editor-select"
              value={selectedType}
              onChange={(e) => {
                const newType = e.target.value as LetterType;
                if (letterMode === 'defined') {
                  const firstKey = Object.keys(Letters[newType] || {})[0];
                  if (firstKey) handleLoadDefinedLetter(newType, firstKey);
                } else {
                  setSelectedType(newType);
                }
              }}
            >
              <option value="uppercase">Mayúsculas (uppercase)</option>
              <option value="lowercase">Minúsculas (lowercase)</option>
              <option value="print">Imprenta (print)</option>
              <option value="printlower">Imprenta minúscula (printlower)</option>
            </select>
          </label>

          <label className="editor-field-label">
            Cargar letra:
            <select
              className="editor-select"
              value={letterMode === 'defined' ? selectedLetter : ''}
              onChange={(e) => {
                if (e.target.value) {
                  handleLoadDefinedLetter(selectedType, e.target.value);
                }
              }}
            >
              {letterMode === 'new' && (
                <option value="" disabled>
                  — Elegir definida —
                </option>
              )}
              {availableLetters.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>

          {letterMode === 'new' && (
            <label className="editor-field-label">
              Nombre:
              <input
                ref={customNameInputRef}
                type="text"
                className="editor-text-input"
                value={customLetterName}
                maxLength={12}
                placeholder="Ej. Ñ"
                onChange={(e) => setCustomLetterName(e.target.value)}
              />
            </label>
          )}
        </div>

        <div className="editor-header-actions">
          <button
            type="button"
            className="editor-btn editor-btn-primary"
            onClick={handleCreateNewLetter}
            title="Empezar una letra nueva desde cero"
          >
            + Nueva letra
          </button>

          <button
            type="button"
            className="editor-btn"
            onClick={handleReset}
            title={
              letterMode === 'new'
                ? 'Vaciar los trazos de la nueva letra'
                : 'Restablecer la letra definida a su estado original'
            }
          >
            ↺ {letterMode === 'new' ? 'Vaciar' : 'Restablecer'}
          </button>
        </div>
      </div>

      {/* Contenedor principal */}
      <div className="editor-workspace">
        {/* ÁREA PRINCIPAL: LIENZO DEL EDITOR */}
        <section className="editor-canvas-panel" aria-label="Lienzo de edición">
          <div className="editor-canvas-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '1.05rem', fontWeight: 700, color: '#1e293b' }}>
                Lienzo de Edición
              </span>
              <span className={`editor-badge ${letterMode === 'new' ? 'editor-badge-new' : ''}`}>
                {letterMode === 'new' ? 'Nueva' : 'Definida'}: "{activeLetterLabel}" · {strokes.length}{' '}
                {strokes.length === 1 ? 'trazo' : 'trazos'}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <span
                style={{ fontSize: '0.74rem', color: '#047857', fontWeight: 600 }}
                title="El estado actual se conserva automáticamente en este navegador aunque salgas de la pantalla"
              >
                ● Guardado local activo
              </span>
              {cursorCoords && (
                <span
                  style={{
                    fontFamily: 'ui-monospace, SFMono-Regular, monospace',
                    backgroundColor: '#f1f5f9',
                    padding: '0.2rem 0.5rem',
                    borderRadius: '4px',
                    color: '#334155',
                    fontSize: '0.78rem',
                  }}
                >
                  X: {cursorCoords.x.toFixed(2)} | Y: {cursorCoords.y.toFixed(2)}
                </span>
              )}
            </div>
          </div>

          {/* Barra de herramientas del lienzo */}
          <div
            ref={toolbarRef}
            role="toolbar"
            {...({ focusgroup: 'toolbar wrap' } as Record<string, string>)}
            aria-label="Herramientas del lienzo"
            aria-controls="editor-canvas"
            className="editor-toolbar"
          >
            <div role="group" aria-label="Modo de edición" className="editor-toolbar-group">
              <button
                type="button"
                className="editor-toolbar-btn"
                aria-pressed={canvasTool === 'select'}
                onClick={() => setCanvasTool('select')}
                title="Seleccionar trazos y arrastrar puntos"
              >
                Mover puntos
              </button>
              <button
                type="button"
                className="editor-toolbar-btn"
                aria-pressed={canvasTool === 'add'}
                onClick={() => setCanvasTool('add')}
                title="Hacer clic en el lienzo para añadir puntos al trazo activo"
              >
                + Añadir puntos
              </button>
            </div>

            <span role="separator" aria-orientation="vertical" className="editor-toolbar-separator" />

            <div role="group" aria-label="Acciones de trazo" className="editor-toolbar-group">
              <button
                type="button"
                className="editor-toolbar-btn"
                onClick={handleAddSegment}
                title="Crear un nuevo trazo"
              >
                + Nuevo trazo
              </button>
              <button
                type="button"
                className="editor-toolbar-btn"
                aria-disabled={!canReverseSelected}
                onClick={() => {
                  if (canReverseSelected && selectedSegmentIdx !== null) {
                    handleReverseSegment(selectedSegmentIdx);
                  }
                }}
                title="Dar la vuelta al trazo seleccionado en espejo (inicio ↔ fin)"
              >
                ⇄ Invertir trazo
              </button>
              <button
                type="button"
                className="editor-toolbar-btn"
                aria-disabled={history.length === 0}
                onClick={() => {
                  if (history.length > 0) {
                    handleUndo();
                  }
                }}
                title="Deshacer último cambio (Ctrl+Z)"
              >
                ↶ Deshacer
              </button>
            </div>

            <span role="separator" aria-orientation="vertical" className="editor-toolbar-separator" />

            <div role="group" aria-label="Capas visuales" className="editor-toolbar-group">
              <button
                type="button"
                className="editor-toolbar-btn"
                aria-pressed={showGrid}
                onClick={() => setShowGrid((v) => !v)}
                title="Mostrar u ocultar cuadrícula de coordenadas"
              >
                Cuadrícula
              </button>
              <button
                type="button"
                className="editor-toolbar-btn"
                aria-pressed={showGuides}
                onClick={() => setShowGuides((v) => !v)}
                title="Mostrar u ocultar pautas escolares"
              >
                Pautas
              </button>
              <button
                type="button"
                className="editor-toolbar-btn"
                aria-pressed={showPointLabels}
                onClick={() => setShowPointLabels((v) => !v)}
                title="Mostrar u ocultar índices de puntos"
              >
                Etiquetas
              </button>
            </div>
          </div>

          {/* Región viva fuera de la barra de herramientas para lectores de pantalla */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              marginBottom: '0.6rem',
              minHeight: '1.3rem',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ fontSize: '0.78rem', color: '#475569' }}>
              {selectedSegmentIdx !== null && selectedPointIdx !== null && selectedPoint ? (
                <span>
                  <strong>Seleccionado:</strong> Trazo {selectedSegmentIdx + 1} · Punto P
                  {selectedPointIdx} ({toNum(selectedPoint.x).toFixed(2)},{' '}
                  {toNum(selectedPoint.y).toFixed(2)}) — Usa las flechas del teclado para mover
                  (Shift: paso 0.05)
                </span>
              ) : strokes.length === 0 ? (
                <span>
                  Sin trazos todavía. Haz clic en el lienzo (en modo "+ Añadir puntos") o pulsa "+ Nuevo trazo".
                </span>
              ) : (
                <span>
                  Haz clic en un punto o trazo para seleccionarlo y moverlo con el ratón o los cursores.
                </span>
              )}
            </div>
            <p className="editor-status-live" role="status" data-error={statusError || undefined}>
              {statusMessage}
            </p>
          </div>

          {/* Lienzo interactivo */}
          <div className="editor-canvas-stage">
            <div className="editor-canvas-frame">
              <canvas
                id="editor-canvas"
                ref={canvasRef}
                tabIndex={0}
                aria-label="Lienzo de edición de trazos. Haz clic para seleccionar puntos o usa las flechas del teclado para mover el punto seleccionado."
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                onPointerLeave={handleCanvasPointerLeave}
                className="editor-canvas"
                style={{
                  cursor:
                    canvasTool === 'add'
                      ? 'crosshair'
                      : draggingPoint
                        ? 'grabbing'
                        : hoveredPoint
                          ? 'grab'
                          : hoveredSegmentIdx !== null
                            ? 'pointer'
                            : 'default',
                }}
              />
            </div>
          </div>

          <div className="editor-canvas-footer">
            <span>
              <strong>Atajos:</strong> ← ↑ ↓ → mueven 0.01 · <code>Shift</code>+flecha: 0.05 ·{' '}
              <code>[</code> / <code>]</code> cambia de punto · <code>Ctrl+Z</code> deshacer
            </span>
            <span>Inicio: círculo relleno · Fin: anillo discontinuo</span>
          </div>
        </section>

        {/* COLUMNA DERECHA: TRAZOS / PUNTOS Y CAJA JSON */}
        <aside className="editor-sidebar" aria-label="Propiedades de trazos y JSON">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.2rem 0',
            }}
          >
            <h2 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: '#1e293b' }}>
              Trazos de la Letra ({strokes.length})
            </h2>
            <button
              type="button"
              onClick={handleAddSegment}
              style={{
                fontSize: '0.75rem',
                padding: '0.3rem 0.65rem',
                backgroundColor: '#eff6ff',
                color: '#2563eb',
                border: '1px solid #bfdbfe',
                borderRadius: '6px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              + Nuevo Trazo
            </button>
          </div>

          {/* Selector rápido de trazo si hay varios */}
          {strokes.length > 0 && (
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {strokes.map((seg, idx) => {
                const color = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
                const active = selectedSegmentIdx === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => selectStroke(idx)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.28rem 0.6rem',
                      borderRadius: '999px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: `1px solid ${active ? color.stroke : '#cbd5e1'}`,
                      backgroundColor: active ? color.fill : '#ffffff',
                      color: active ? color.badge : '#475569',
                    }}
                  >
                    <span
                      style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        backgroundColor: color.stroke,
                      }}
                    />
                    Trazo {idx + 1} ({seg.length})
                  </button>
                );
              })}
            </div>
          )}

          {strokes.length === 0 && (
            <div
              style={{
                padding: '1.5rem',
                backgroundColor: '#ffffff',
                borderRadius: '8px',
                border: '1px dashed #cbd5e1',
                textAlign: 'center',
                color: '#64748b',
                fontSize: '0.85rem',
              }}
            >
              Esta letra no tiene trazos configurados aún.
              <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={handleAddSegment}
                  className="editor-btn editor-btn-primary"
                >
                  Crear primer trazo
                </button>
              </div>
            </div>
          )}

          {/* Tarjetas por cada trazo */}
          {strokes.map((segment, segmentIdx) => {
            const colorScheme = SEGMENT_COLORS[segmentIdx % SEGMENT_COLORS.length];
            const isSelected = selectedSegmentIdx === segmentIdx;

            return (
              <div
                key={segmentIdx}
                onClick={() => selectStroke(segmentIdx)}
                style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '10px',
                  border: isSelected ? `2px solid ${colorScheme.stroke}` : '1px solid #e2e8f0',
                  boxShadow: isSelected
                    ? `0 4px 12px ${colorScheme.fill}`
                    : '0 1px 3px rgba(0,0,0,0.05)',
                  padding: '0.9rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.4rem',
                    marginBottom: '0.75rem',
                    paddingBottom: '0.5rem',
                    borderBottom: '1px solid #f1f5f9',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <span
                      style={{
                        width: '12px',
                        height: '12px',
                        borderRadius: '50%',
                        backgroundColor: colorScheme.stroke,
                        display: 'inline-block',
                      }}
                    />
                    <span style={{ fontWeight: 700, fontSize: '0.9rem', color: '#1e293b' }}>
                      Trazo {segmentIdx + 1}
                    </span>
                    <span
                      style={{
                        fontSize: '0.72rem',
                        backgroundColor: '#f1f5f9',
                        color: '#64748b',
                        padding: '0.15rem 0.45rem',
                        borderRadius: '12px',
                        fontWeight: 600,
                      }}
                    >
                      {segment.length} {segment.length === 1 ? 'punto' : 'puntos'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <button
                      type="button"
                      disabled={segment.length < 2}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleReverseSegment(segmentIdx);
                      }}
                      title="Dar la vuelta al trazo en espejo: donde empieza pasa a acabar y viceversa"
                      style={{
                        padding: '0.25rem 0.5rem',
                        backgroundColor: '#f8fafc',
                        color: segment.length < 2 ? '#94a3b8' : '#334155',
                        border: '1px solid #cbd5e1',
                        borderRadius: '5px',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        cursor: segment.length < 2 ? 'not-allowed' : 'pointer',
                      }}
                    >
                      ⇄ Invertir
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAddPoint(segmentIdx);
                      }}
                      title="Insertar punto intermedio entre el punto actual y el siguiente"
                      style={{
                        padding: '0.25rem 0.5rem',
                        backgroundColor: colorScheme.fill,
                        color: colorScheme.badge,
                        border: `1px solid ${colorScheme.border}`,
                        borderRadius: '5px',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      + Punto
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveSegment(segmentIdx);
                      }}
                      title="Eliminar este trazo"
                      aria-label={`Eliminar trazo ${segmentIdx + 1}`}
                      style={{
                        padding: '0.25rem 0.45rem',
                        backgroundColor: '#fff1f2',
                        color: '#e11d48',
                        border: '1px solid #fecdd3',
                        borderRadius: '5px',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {/* Lista de puntos */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {segment.map((point, pointIdx) => {
                    const isPointActive =
                      selectedSegmentIdx === segmentIdx && selectedPointIdx === pointIdx;

                    return (
                      <div
                        key={pointIdx}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSegmentIdx(segmentIdx);
                          setSelectedPointIdx(pointIdx);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.55rem',
                          padding: '0.35rem 0.45rem',
                          borderRadius: '6px',
                          backgroundColor: isPointActive ? colorScheme.fill : '#f8fafc',
                          border: isPointActive
                            ? `1px solid ${colorScheme.border}`
                            : '1px solid #f1f5f9',
                          cursor: 'pointer',
                        }}
                      >
                        <div
                          title={
                            pointIdx === 0
                              ? 'Inicio del trazo'
                              : pointIdx === segment.length - 1
                                ? 'Fin del trazo'
                                : undefined
                          }
                          style={{
                            width: '30px',
                            height: '24px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: pointIdx === 0 ? colorScheme.stroke : '#ffffff',
                            color: pointIdx === 0 ? '#ffffff' : colorScheme.badge,
                            borderRadius: '4px',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            border: `1px solid ${colorScheme.border}`,
                            flexShrink: 0,
                          }}
                        >
                          P{pointIdx}
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            flex: 1,
                            backgroundColor: '#ffffff',
                            borderRadius: '5px',
                            border: '1px solid #cbd5e1',
                            overflow: 'hidden',
                          }}
                        >
                          <span
                            style={{
                              padding: '0.25rem 0.4rem',
                              backgroundColor: '#f1f5f9',
                              color: '#64748b',
                              fontSize: '0.73rem',
                              fontWeight: 700,
                              borderRight: '1px solid #cbd5e1',
                            }}
                          >
                            X
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1"
                            aria-label={`Trazo ${segmentIdx + 1} Punto ${pointIdx} X`}
                            value={point.x}
                            onChange={(e) =>
                              handlePointChange(segmentIdx, pointIdx, 'x', e.target.value)
                            }
                            onFocus={() => {
                              setSelectedSegmentIdx(segmentIdx);
                              setSelectedPointIdx(pointIdx);
                            }}
                            style={{
                              width: '100%',
                              padding: '0.28rem 0.4rem',
                              border: 'none',
                              outline: 'none',
                              fontSize: '0.8rem',
                              fontFamily: 'ui-monospace, SFMono-Regular, monospace',
                              fontWeight: 600,
                              color: '#0f172a',
                            }}
                          />
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            flex: 1,
                            backgroundColor: '#ffffff',
                            borderRadius: '5px',
                            border: '1px solid #cbd5e1',
                            overflow: 'hidden',
                          }}
                        >
                          <span
                            style={{
                              padding: '0.25rem 0.4rem',
                              backgroundColor: '#f1f5f9',
                              color: '#64748b',
                              fontSize: '0.73rem',
                              fontWeight: 700,
                              borderRight: '1px solid #cbd5e1',
                            }}
                          >
                            Y
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1"
                            aria-label={`Trazo ${segmentIdx + 1} Punto ${pointIdx} Y`}
                            value={point.y}
                            onChange={(e) =>
                              handlePointChange(segmentIdx, pointIdx, 'y', e.target.value)
                            }
                            onFocus={() => {
                              setSelectedSegmentIdx(segmentIdx);
                              setSelectedPointIdx(pointIdx);
                            }}
                            style={{
                              width: '100%',
                              padding: '0.28rem 0.4rem',
                              border: 'none',
                              outline: 'none',
                              fontSize: '0.8rem',
                              fontFamily: 'ui-monospace, SFMono-Regular, monospace',
                              fontWeight: 600,
                              color: '#0f172a',
                            }}
                          />
                        </div>

                        {pointIdx < segment.length - 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAddPoint(segmentIdx, pointIdx);
                            }}
                            title={`Insertar punto intermedio entre P${pointIdx} y P${pointIdx + 1}`}
                            aria-label={`Insertar punto entre P${pointIdx} y P${pointIdx + 1} del trazo ${segmentIdx + 1}`}
                            style={{
                              background: colorScheme.fill,
                              border: `1px solid ${colorScheme.border}`,
                              color: colorScheme.badge,
                              cursor: 'pointer',
                              padding: '0.15rem 0.4rem',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              borderRadius: '4px',
                            }}
                          >
                            +
                          </button>
                        )}

                        {segment.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemovePoint(segmentIdx, pointIdx);
                            }}
                            title="Eliminar este punto"
                            aria-label={`Eliminar punto ${pointIdx} del trazo ${segmentIdx + 1}`}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#94a3b8',
                              cursor: 'pointer',
                              padding: '0.2rem 0.35rem',
                              fontSize: '0.95rem',
                              borderRadius: '4px',
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* CAJA CON EL JSON DE LA LETRA PARA COPIAR Y EXPORTAR */}
          <div
            style={{
              backgroundColor: '#0f172a',
              borderRadius: '10px',
              border: '1px solid #334155',
              padding: '1rem',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
              marginTop: '0.25rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
                flexWrap: 'wrap',
                marginBottom: '0.65rem',
              }}
            >
              <span style={{ fontWeight: 700, fontSize: '0.88rem', color: '#f8fafc' }}>
                JSON de la Letra "{activeLetterLabel}"
              </span>

              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className={`editor-btn ${copyStatus === 'JSON copiado' ? 'editor-btn-success' : 'editor-btn-primary'}`}
                  style={{ minBlockSize: '30px', padding: '0.3rem 0.6rem', fontSize: '0.75rem' }}
                >
                  {copyStatus === 'JSON copiado' ? '✓ Copiado' : 'Copiar JSON'}
                </button>

                <button
                  type="button"
                  onClick={handleExportJson}
                  className="editor-btn editor-btn-dark"
                  style={{ minBlockSize: '30px', padding: '0.3rem 0.6rem', fontSize: '0.75rem' }}
                  title="Descargar archivo .json con la definición de la letra"
                >
                  Exportar .json
                </button>

                <button
                  type="button"
                  onClick={handleCopyLettersEntry}
                  className="editor-btn editor-btn-dark"
                  style={{ minBlockSize: '30px', padding: '0.3rem 0.55rem', fontSize: '0.72rem' }}
                  title="Copiar formato listo para pegar en src/letters.ts"
                >
                  {copyStatus === 'Entrada de letters.ts copiada' ? '✓ Copiado' : 'Para letters.ts'}
                </button>
              </div>
            </div>

            <p style={{ margin: '0 0 0.5rem 0', fontSize: '0.74rem', color: '#94a3b8' }}>
              {strokes.length} {strokes.length === 1 ? 'trazo' : 'trazos'} con coordenadas normalizadas (0–1):
            </p>

            <pre
              id="letter-json-output"
              style={{
                margin: 0,
                padding: '0.75rem',
                backgroundColor: '#020617',
                borderRadius: '6px',
                border: '1px solid #1e293b',
                color: '#38bdf8',
                fontSize: '0.75rem',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                maxHeight: '260px',
                overflowY: 'auto',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-all',
              }}
            >
              {formattedJsonString}
            </pre>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default EditorScreen;
