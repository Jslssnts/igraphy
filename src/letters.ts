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
  paths: LetterPath[];
  bgColor?: string;
  pdfPage?: number;
}

import { printUppercaseLetters } from "./letters/printuppercase";
import { printLowercaseLetters } from "./letters/printlowercase";

export const LETTERS: LetterData[] = [
  ...printUppercaseLetters,
  ...printLowercaseLetters,
];

// Exportación compatible con Editor.tsx y el resto de componentes originales
export const Letters: Record<string, LetterDefinition> = LETTERS.reduce(
  (acc, item) => {
    acc[item.char] = {
      char: item.char,
      bgColor: item.bgColor,
      pdfPage: item.pdfPage,
      paths: item.traces.map((t) => ({
        d: t.d,
        strokeWidth: 40,
      })),
    };
    return acc;
  },
  {} as Record<string, LetterDefinition>,
);

export const getLetterByChar = (char: string): LetterData | undefined => {
  return LETTERS.find((l) => l.char === char);
};

export const getLettersByCategory = (
  category: LetterData["category"],
): LetterData[] => {
  return LETTERS.filter((l) => l.category === category);
};
