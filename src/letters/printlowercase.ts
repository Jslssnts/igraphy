import { LetterData } from "../letters";

const BG_CORAL = "#F16667";
const BG_ORANGE = "#F79D54";
const BG_YELLOW = "#F7DC59";
const BG_GREEN = "#70CD4E";
const BG_BLUE = "#36B5F2";
const BG_PINK = "#F4629C";

export const printLowercaseLetters: LetterData[] = [
  {
    char: "a",
    name: "a (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_CORAL,
    pdfPage: 2,
    traces: [
      { id: 1, d: "M 135 165 C 165 130 265 130 265 195 L 265 340" },
      {
        id: 2,
        d: "M 265 225 C 125 225 120 340 205 340 C 240 340 265 320 265 300",
      },
    ],
  },
  {
    char: "b",
    name: "b (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_ORANGE,
    pdfPage: 3,
    traces: [
      { id: 1, d: "M 135 65 L 135 340" },
      {
        id: 2,
        d: "M 135 180 C 175 135 280 145 280 245 C 280 345 175 355 135 310",
      },
    ],
  },
  {
    char: "c",
    name: "c (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_YELLOW,
    pdfPage: 4,
    traces: [
      {
        id: 1,
        d: "M 275 180 C 235 130 125 140 125 245 C 125 350 235 360 275 310",
      },
    ],
  },
  {
    char: "d",
    name: "d (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_GREEN,
    pdfPage: 5,
    traces: [
      {
        id: 1,
        d: "M 265 180 C 225 135 120 145 120 245 C 120 345 225 355 265 310",
      },
      { id: 2, d: "M 265 65 L 265 340" },
    ],
  },
  {
    char: "e",
    name: "e (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_BLUE,
    pdfPage: 6,
    traces: [
      { id: 1, d: "M 125 240 L 280 240" },
      {
        id: 2,
        d: "M 280 240 C 280 140 120 140 120 245 C 120 350 245 355 275 310",
      },
    ],
  },
  {
    char: "f",
    name: "f (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_PINK,
    pdfPage: 7,
    traces: [
      { id: 1, d: "M 255 85 C 225 55 180 70 180 125 L 180 340" },
      { id: 2, d: "M 130 175 L 235 175" },
    ],
  },
  {
    char: "g",
    name: "g (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_CORAL,
    pdfPage: 8,
    traces: [
      {
        id: 1,
        d: "M 265 180 C 225 135 125 145 125 235 C 125 325 225 335 265 290",
      },
      { id: 2, d: "M 265 150 L 265 335 C 265 395 165 400 135 365" },
    ],
  },
  {
    char: "h",
    name: "h (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_PINK,
    pdfPage: 9,
    traces: [
      { id: 1, d: "M 135 65 L 135 340" },
      { id: 2, d: "M 135 205 C 165 140 270 145 270 215 L 270 340" },
    ],
  },
  {
    char: "i",
    name: "i (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_YELLOW,
    pdfPage: 10,
    traces: [
      { id: 1, d: "M 200 155 L 200 340" },
      { id: 2, d: "M 200 95 L 200 102" },
    ],
  },
  {
    char: "j",
    name: "j (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_ORANGE,
    pdfPage: 11,
    traces: [
      { id: 1, d: "M 225 155 L 225 335 C 225 390 155 390 145 350" },
      { id: 2, d: "M 225 95 L 225 102" },
    ],
  },
  {
    char: "k",
    name: "k (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_YELLOW,
    pdfPage: 12,
    traces: [
      { id: 1, d: "M 135 65 L 135 340" },
      { id: 2, d: "M 265 160 L 145 255" },
      { id: 3, d: "M 185 225 L 270 340" },
    ],
  },
  {
    char: "l",
    name: "l (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_GREEN,
    pdfPage: 13,
    traces: [{ id: 1, d: "M 200 65 L 200 340" }],
  },
  {
    char: "m",
    name: "m (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_BLUE,
    pdfPage: 14,
    traces: [
      { id: 1, d: "M 95 155 L 95 340" },
      { id: 2, d: "M 95 200 C 120 140 200 145 200 210 L 200 340" },
      { id: 3, d: "M 200 200 C 225 140 305 145 305 210 L 305 340" },
    ],
  },
  {
    char: "n",
    name: "n (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_PINK,
    pdfPage: 15,
    traces: [
      { id: 1, d: "M 135 155 L 135 340" },
      { id: 2, d: "M 135 205 C 165 140 270 145 270 215 L 270 340" },
    ],
  },
  {
    char: "ñ",
    name: "ñ (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_CORAL,
    pdfPage: 16,
    traces: [
      { id: 1, d: "M 135 175 L 135 340" },
      { id: 2, d: "M 135 220 C 165 160 270 165 270 230 L 270 340" },
      { id: 3, d: "M 150 115 C 180 95 220 135 250 115" },
    ],
  },
  {
    char: "o",
    name: "o (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_GREEN,
    pdfPage: 17,
    traces: [
      {
        id: 1,
        d: "M 200 150 C 115 150 115 340 200 340 C 285 340 285 150 200 150",
      },
    ],
  },
  {
    char: "p",
    name: "p (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_BLUE,
    pdfPage: 18,
    traces: [
      { id: 1, d: "M 135 155 L 135 390" },
      {
        id: 2,
        d: "M 135 180 C 175 135 280 145 280 240 C 280 335 175 345 135 300",
      },
    ],
  },
  {
    char: "q",
    name: "q (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_ORANGE,
    pdfPage: 19,
    traces: [
      {
        id: 1,
        d: "M 265 180 C 225 135 120 145 120 240 C 120 335 225 345 265 300",
      },
      { id: 2, d: "M 265 155 L 265 390 L 300 355" },
    ],
  },
  {
    char: "r",
    name: "r (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_CORAL,
    pdfPage: 20,
    traces: [
      { id: 1, d: "M 155 155 L 155 340" },
      { id: 2, d: "M 155 215 C 175 155 235 150 265 175" },
    ],
  },
  {
    char: "s",
    name: "s (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_GREEN,
    pdfPage: 21,
    traces: [
      {
        id: 1,
        d: "M 255 180 C 230 140 135 140 135 195 C 135 250 265 240 265 295 C 265 350 155 350 130 305",
      },
    ],
  },
  {
    char: "t",
    name: "t (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_YELLOW,
    pdfPage: 22,
    traces: [
      { id: 1, d: "M 195 85 L 195 305 C 195 340 230 345 255 330" },
      { id: 2, d: "M 140 165 L 250 165" },
    ],
  },
  {
    char: "u",
    name: "u (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_BLUE,
    pdfPage: 23,
    traces: [
      { id: 1, d: "M 135 155 L 135 275 C 135 345 245 345 265 280" },
      { id: 2, d: "M 265 155 L 265 340" },
    ],
  },
  {
    char: "v",
    name: "v (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_PINK,
    pdfPage: 24,
    traces: [
      { id: 1, d: "M 125 155 L 200 340" },
      { id: 2, d: "M 275 155 L 200 340" },
    ],
  },
  {
    char: "w",
    name: "w (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_CORAL,
    pdfPage: 25,
    traces: [
      { id: 1, d: "M 95 155 L 145 340" },
      { id: 2, d: "M 145 340 L 200 205" },
      { id: 3, d: "M 200 205 L 255 340" },
      { id: 4, d: "M 255 340 L 305 155" },
    ],
  },
  {
    char: "x",
    name: "x (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_ORANGE,
    pdfPage: 26,
    traces: [
      { id: 1, d: "M 130 155 L 270 340" },
      { id: 2, d: "M 270 155 L 130 340" },
    ],
  },
  {
    char: "y",
    name: "y (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_YELLOW,
    pdfPage: 27,
    traces: [
      { id: 1, d: "M 130 155 L 200 325" },
      { id: 2, d: "M 270 155 L 160 390" },
    ],
  },
  {
    char: "z",
    name: "z (Imprenta)",
    category: "print-lowercase",
    bgColor: BG_GREEN,
    pdfPage: 28,
    traces: [
      { id: 1, d: "M 135 155 L 265 155" },
      { id: 2, d: "M 265 155 L 135 340" },
      { id: 3, d: "M 135 340 L 265 340" },
    ],
  },
];
