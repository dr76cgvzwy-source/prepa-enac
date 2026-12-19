// Révision espacée de type Leitner (proche d'Anki, en plus simple).
// Une erreur place la carte en boîte 0 (revue le lendemain).
// Chaque bonne réponse en révision la fait monter d'une boîte : intervalles croissants.
import { addDays, todayStr } from './dates';

export const INTERVALS = [1, 3, 7, 14, 30, 60]; // jours, par boîte

export interface SrsCard {
  box: number; // 0..INTERVALS.length-1 ; INTERVALS.length = maîtrisée
  due: string; // AAAA-MM-JJ
  lapses: number; // nombre d'erreurs
  addedAt: string;
  lastReview?: string;
}

export const MASTERED_BOX = INTERVALS.length;

export function newCard(today = todayStr()): SrsCard {
  return { box: 0, due: addDays(today, 1), lapses: 1, addedAt: today };
}

export function failCard(card: SrsCard | undefined, today = todayStr()): SrsCard {
  if (!card) return newCard(today);
  return { ...card, box: 0, due: addDays(today, 1), lapses: card.lapses + 1, lastReview: today };
}

export function passCard(card: SrsCard, today = todayStr()): SrsCard {
  const box = card.box + 1;
  if (box >= MASTERED_BOX) return { ...card, box: MASTERED_BOX, due: '', lastReview: today };
  return { ...card, box, due: addDays(today, INTERVALS[box]), lastReview: today };
}

export function isDue(card: SrsCard, today = todayStr()): boolean {
  return card.box < MASTERED_BOX && !!card.due && card.due <= today;
}

export function boxLabel(box: number): string {
  if (box >= MASTERED_BOX) return 'maîtrisée';
  return `boîte ${box + 1}/${MASTERED_BOX} (revue tous les ${INTERVALS[box]} j)`;
}
