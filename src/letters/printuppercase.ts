import { LetterData } from "../letters";

// Paleta de colores extraída de las páginas del PDF
const BG_CORAL = "#F16667"; // A, G, M, R, X
const BG_ORANGE = "#F79D54"; // B, H/J, N, S/Q, Y
const BG_YELLOW = "#F7DC59"; // C, I, Ñ, T, Z
const BG_GREEN = "#70CD4E"; // D, K/L, O, U
const BG_BLUE = "#36B5F2"; // E, L/M, P, V
const BG_PINK = "#F4629C"; // F, H, N, W

export const printUppercaseLetters: LetterData[] = [
  {
    char: "A",
    name: "A (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_CORAL,
    pdfPage: 2,
    traces: [
      { id: 1, d: "M 200 65 L 95 340" },
      { id: 2, d: "M 200 65 L 305 340" },
      { id: 3, d: "M 132 250 L 268 250" },
    ],
  },
  {
    char: "B",
    name: "B (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_ORANGE,
    pdfPage: 3,
    traces: [
      { id: 1, d: "M 115 65 L 115 340" },
      { id: 2, d: "M 115 65 L 215 65 C 275 65 275 195 215 195 L 115 195" },
      { id: 3, d: "M 115 195 L 225 195 C 295 195 295 340 225 340 L 115 340" },
    ],
  },
  {
    char: "C",
    name: "C (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_YELLOW,
    pdfPage: 4,
    traces: [
      {
        id: 1,
        d: "M 285 115 C 245 55 115 60 115 202 C 115 345 245 350 285 290",
      },
    ],
  },
  {
    char: "D",
    name: "D (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_GREEN,
    pdfPage: 5,
    traces: [
      { id: 1, d: "M 115 65 L 115 340" },
      { id: 2, d: "M 115 65 L 190 65 C 295 65 295 340 190 340 L 115 340" },
    ],
  },
  {
    char: "E",
    name: "E (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_BLUE,
    pdfPage: 6,
    traces: [
      { id: 1, d: "M 120 65 L 120 340" },
      { id: 2, d: "M 120 65 L 275 65" },
      { id: 3, d: "M 120 200 L 250 200" },
      { id: 4, d: "M 120 340 L 275 340" },
    ],
  },
  {
    char: "F",
    name: "F (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_PINK,
    pdfPage: 7,
    traces: [
      { id: 1, d: "M 125 65 L 125 340" },
      { id: 2, d: "M 125 65 L 275 65" },
      { id: 3, d: "M 125 200 L 245 200" },
    ],
  },
  {
    char: "G",
    name: "G (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_CORAL,
    pdfPage: 8,
    traces: [
      {
        id: 1,
        d: "M 285 115 C 245 55 110 60 110 202 C 110 345 245 350 285 295 L 285 215 L 210 215",
      },
    ],
  },
  {
    char: "H",
    name: "H (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_PINK,
    pdfPage: 9,
    traces: [
      { id: 1, d: "M 115 65 L 115 340" },
      { id: 2, d: "M 285 65 L 285 340" },
      { id: 3, d: "M 115 200 L 285 200" },
    ],
  },
  {
    char: "I",
    name: "I (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_YELLOW,
    pdfPage: 10,
    traces: [
      { id: 1, d: "M 200 65 L 200 340" },
      { id: 2, d: "M 135 65 L 265 65" },
      { id: 3, d: "M 135 340 L 265 340" },
    ],
  },
  {
    char: "J",
    name: "J (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_ORANGE,
    pdfPage: 11,
    traces: [
      { id: 1, d: "M 230 65 L 230 270 C 230 345 125 345 115 280" },
      { id: 2, d: "M 155 65 L 295 65" },
    ],
  },
  {
    char: "K",
    name: "K (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_YELLOW,
    pdfPage: 12,
    traces: [
      { id: 1, d: "M 120 65 L 120 340" },
      { id: 2, d: "M 275 65 L 130 215" },
      { id: 3, d: "M 175 170 L 280 340" },
    ],
  },
  {
    char: "L",
    name: "L (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_GREEN,
    pdfPage: 13,
    traces: [
      { id: 1, d: "M 125 65 L 125 340" },
      { id: 2, d: "M 125 340 L 275 340" },
    ],
  },
  {
    char: "M",
    name: "M (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_BLUE,
    pdfPage: 14,
    traces: [
      { id: 1, d: "M 95 340 L 95 65" },
      { id: 2, d: "M 95 65 L 200 245" },
      { id: 3, d: "M 200 245 L 305 65" },
      { id: 4, d: "M 305 65 L 305 340" },
    ],
  },
  {
    char: "N",
    name: "N (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_PINK,
    pdfPage: 15,
    traces: [
      { id: 1, d: "M 115 340 L 115 65" },
      { id: 2, d: "M 115 65 L 285 340" },
      { id: 3, d: "M 285 340 L 285 65" },
    ],
  },
  {
    char: "Ñ",
    name: "Ñ (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_CORAL,
    pdfPage: 16,
    traces: [
      { id: 1, d: "M 115 340 L 115 110" },
      { id: 2, d: "M 115 110 L 285 340" },
      { id: 3, d: "M 285 340 L 285 110" },
      { id: 4, d: "M 140 55 C 175 35 225 75 260 55" },
    ],
  },
  {
    char: "O",
    name: "O (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_GREEN,
    pdfPage: 17,
    traces: [
      { id: 1, d: "M 200 65 C 95 65 95 340 200 340 C 305 340 305 65 200 65" },
    ],
  },
  {
    char: "P",
    name: "P (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_BLUE,
    pdfPage: 18,
    traces: [
      { id: 1, d: "M 120 65 L 120 340" },
      { id: 2, d: "M 120 65 L 215 65 C 290 65 290 205 215 205 L 120 205" },
    ],
  },
  {
    char: "Q",
    name: "Q (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_ORANGE,
    pdfPage: 19,
    traces: [
      { id: 1, d: "M 200 65 C 95 65 95 330 200 330 C 305 330 305 65 200 65" },
      { id: 2, d: "M 225 270 L 295 345" },
    ],
  },
  {
    char: "R",
    name: "R (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_CORAL,
    pdfPage: 20,
    traces: [
      { id: 1, d: "M 115 65 L 115 340" },
      { id: 2, d: "M 115 65 L 215 65 C 285 65 285 200 215 200 L 115 200" },
      { id: 3, d: "M 205 200 L 285 340" },
    ],
  },
  {
    char: "S",
    name: "S (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_GREEN,
    pdfPage: 21,
    traces: [
      {
        id: 1,
        d: "M 270 110 C 245 55 125 55 125 130 C 125 205 280 195 280 275 C 280 350 140 350 115 290",
      },
    ],
  },
  {
    char: "T",
    name: "T (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_YELLOW,
    pdfPage: 22,
    traces: [
      { id: 1, d: "M 200 65 L 200 340" },
      { id: 2, d: "M 105 65 L 295 65" },
    ],
  },
  {
    char: "U",
    name: "U (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_BLUE,
    pdfPage: 23,
    traces: [
      { id: 1, d: "M 115 65 L 115 245 C 115 345 285 345 285 245 L 285 65" },
    ],
  },
  {
    char: "V",
    name: "V (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_PINK,
    pdfPage: 24,
    traces: [
      { id: 1, d: "M 105 65 L 200 340" },
      { id: 2, d: "M 295 65 L 200 340" },
    ],
  },
  {
    char: "W",
    name: "W (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_CORAL,
    pdfPage: 25,
    traces: [
      { id: 1, d: "M 80 65 L 135 340" },
      { id: 2, d: "M 135 340 L 200 155" },
      { id: 3, d: "M 200 155 L 265 340" },
      { id: 4, d: "M 265 340 L 320 65" },
    ],
  },
  {
    char: "X",
    name: "X (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_ORANGE,
    pdfPage: 26,
    traces: [
      { id: 1, d: "M 110 65 L 290 340" },
      { id: 2, d: "M 290 65 L 110 340" },
    ],
  },
  {
    char: "Y",
    name: "Y (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_YELLOW,
    pdfPage: 27,
    traces: [
      { id: 1, d: "M 110 65 L 200 205" },
      { id: 2, d: "M 290 65 L 200 205" },
      { id: 3, d: "M 200 205 L 200 340" },
    ],
  },
  {
    char: "Z",
    name: "Z (Imprenta)",
    category: "print-uppercase",
    bgColor: BG_GREEN,
    pdfPage: 28,
    traces: [
      { id: 1, d: "M 115 65 L 285 65" },
      { id: 2, d: "M 285 65 L 115 340" },
      { id: 3, d: "M 115 340 L 285 340" },
    ],
  },
];
