import { printUppercaseLetters } from "./letters/printuppercase";
import { printLowercaseLetters } from "./letters/printlowercase";

export interface Trace {
  id: number;
  d: string;
}

export interface LetterData {
  char: string;
  name: string;
  category:
    | "uppercase"
    | "lowercase"
    | "print-uppercase"
    | "print-lowercase"
    | "numbers";
  bgColor?: string;
  pdfPage?: number;
  traces: Trace[];
}

export interface LetterPath {
  d: string;
  strokeWidth?: number;
}

export interface LetterDefinition {
  char: string;
  name?: string;
  category?: LetterData["category"];
  bgColor?: string;
  pdfPage?: number;
  paths: LetterPath[];
  traces?: Trace[];
}

// Única fuente de datos: imprenta mayúsculas y minúsculas
export const LETTERS: LetterData[] = [
  ...printUppercaseLetters,
  ...printLowercaseLetters,
];

// Alias en minúsculas por si Editor.tsx importa `letters` o `allLetters`
export const allLetters = LETTERS;

// Diccionario indexado por carácter compatible con Editor.tsx
export const Letters: Record<string, LetterDefinition> = LETTERS.reduce(
  (acc, item) => {
    acc[item.char] = {
      char: item.char,
      name: item.name,
      category: item.category,
      bgColor: item.bgColor,
      pdfPage: item.pdfPage,
      traces: item.traces,
      paths: item.traces.map((t) => ({
        d: t.d,
        strokeWidth: 40,
      })),
    };
    return acc;
  },
  {} as Record<string, LetterDefinition>,
);

export const letters = Letters;

export const getLetterByChar = (char: string): LetterData | undefined => {
  return LETTERS.find((l) => l.char === char);
};

// Si el Editor pide "uppercase" o "lowercase", lo redirige automáticamente a "print-uppercase" / "print-lowercase"
export const getLettersByCategory = (
  category: LetterData["category"],
): LetterData[] => {
  const normalizedCategory =
    category === "uppercase"
      ? "print-uppercase"
      : category === "lowercase"
        ? "print-lowercase"
        : category;

  return LETTERS.filter((l) => l.category === normalizedCategory);
};

export default Letters;
