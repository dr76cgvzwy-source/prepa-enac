// Format de la banque de questions TOEIC.
// Voir le README (section « Ajouter des questions ») pour des exemples.

export type Part = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Difficulty = 1 | 2 | 3; // 1 facile, 2 moyen, 3 difficile

/**
 * Une voix est notée « genre-accent », par exemple "W-GB" (femme, britannique),
 * "M-US" (homme, américain), "M2-AU" (deuxième homme, australien).
 * Accents possibles : US, GB, AU, CA.
 */
export type VoiceCode = string;

export interface AudioLine {
  v: VoiceCode; // qui parle
  t: string; // ce qui est dit (en anglais)
}

export interface Passage {
  kind?: string; // "e-mail", "article", "annonce", "chat"...
  title?: string;
  text: string; // Partie 6 : les blancs sont notés {{1}}, {{2}}, {{3}}, {{4}}
}

export interface Graphic {
  title?: string;
  rows: string[][]; // première ligne = en-têtes
}

export interface Question {
  id: string;
  prompt?: string; // Parties 1 et 5 : absent / phrase à trous. Partie 2 : question entendue.
  options: string[]; // 4 options (3 en Partie 2)
  answer: number; // index de la bonne réponse (0 = A, 1 = B, 2 = C, 3 = D)
  explanation: string; // en français
  focus?: string; // point travaillé : "inférence", "préposition", "détail"...
}

export interface VocabEntry {
  en: string;
  fr: string;
}

export interface Item {
  id: string;
  part: Part;
  difficulty: Difficulty;
  theme: string;
  /** Partie 7 : "simple", "double" ou "triple" (nombre de documents). */
  set?: 'simple' | 'double' | 'triple';
  /** Partie 1 : description (en français) de la photo. */
  scene?: string;
  /** Parties 1 et 2 : voix utilisées (P1 : [lecteur], P2 : [question, réponses]). */
  voices?: VoiceCode[];
  /** Parties 3 et 4 : texte entendu. */
  audio?: AudioLine[];
  /** Parties 6 et 7 : documents à lire. */
  passages?: Passage[];
  graphic?: Graphic;
  questions: Question[];
  vocab?: VocabEntry[];
}

export const LISTENING_PARTS: Part[] = [1, 2, 3, 4];
export const READING_PARTS: Part[] = [5, 6, 7];
export const isListening = (p: Part) => p <= 4;

export const PART_LABELS: Record<Part, string> = {
  1: 'Partie 1 · Photos',
  2: 'Partie 2 · Questions-réponses',
  3: 'Partie 3 · Conversations',
  4: 'Partie 4 · Exposés',
  5: 'Partie 5 · Phrases à compléter',
  6: 'Partie 6 · Textes à compléter',
  7: 'Partie 7 · Compréhension de documents',
};

export const PART_SHORT: Record<Part, string> = {
  1: 'P1 Photos',
  2: 'P2 Q-R',
  3: 'P3 Conversations',
  4: 'P4 Exposés',
  5: 'P5 Phrases',
  6: 'P6 Textes',
  7: 'P7 Documents',
};

/** Nombre de questions par partie dans le vrai TOEIC. */
export const EXAM_QUESTIONS: Record<Part, number> = { 1: 6, 2: 25, 3: 39, 4: 30, 5: 30, 6: 16, 7: 54 };

export const DIFFICULTY_LABELS: Record<Difficulty, string> = { 1: 'Facile', 2: 'Moyen', 3: 'Difficile' };
export const LETTERS = ['A', 'B', 'C', 'D'];
