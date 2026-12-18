export interface RecordedPoint {
  x: number;
  y: number;
  t: number; // Milisegundos transcurridos desde el inicio de la grabación de la letra
}

export interface RecordedStroke {
  points: RecordedPoint[];
}

export interface CompletedLetterRecord {
  id: string;
  char: string;
  category: "print-lowercase" | "print-uppercase";
  accuracy: number;
  completedAt: number; // Timestamp Date.now()
  durationMs: number;
  strokes: RecordedStroke[];
}
