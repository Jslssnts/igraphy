export interface RecordedPoint {
  x: number;
  y: number;
  t: number; // Milisegundos transcurridos desde el inicio de la grabación de la letra
}

export type RecordedStrokeStatus = 'completed' | 'error';

export type RecordedStrokeErrorReason = 'deviation' | 'incomplete' | 'wrong-start';

export interface RecordedStroke {
  points: RecordedPoint[];
  status?: RecordedStrokeStatus;
  strokeIndex?: number;
  reason?: RecordedStrokeErrorReason;
}

export interface CompletedLetterRecord {
  id: string;
  char: string;
  category: 'print-lowercase' | 'print-uppercase';
  accuracy: number;
  completedAt: number; // Timestamp Date.now()
  durationMs: number;
  strokes: RecordedStroke[];
}

export interface PracticeSessionExport {
  version: 1;
  exportedAt: number;
  records: CompletedLetterRecord[];
}
