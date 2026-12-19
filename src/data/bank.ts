import type { Item, Part, Question } from './types';
import { buildBank } from './validate';

// Tous les fichiers .json du dossier questions/ sont chargés automatiquement.
// Pour ajouter des questions : créer un nouveau fichier (ex. part5-extra.json) dans ce dossier.
const files = import.meta.glob('./questions/*.json', { eager: true, import: 'default' });

const loaded = buildBank(files);

export const ITEMS: Item[] = loaded.items;
export const BANK_ERRORS: string[] = loaded.errors;

export const ITEM_BY_ID = new Map<string, Item>(ITEMS.map((it) => [it.id, it]));
export const QUESTION_BY_ID = new Map<string, { q: Question; item: Item; index: number }>();
for (const it of ITEMS) it.questions.forEach((q, index) => QUESTION_BY_ID.set(q.id, { q, item: it, index }));

export function itemsOfPart(part: Part): Item[] {
  return ITEMS.filter((it) => it.part === part);
}

export function themesOfPart(part: Part): string[] {
  return [...new Set(itemsOfPart(part).map((it) => it.theme))].sort((a, b) => a.localeCompare(b, 'fr'));
}

export function countQuestions(items: Item[]): number {
  return items.reduce((n, it) => n + it.questions.length, 0);
}
