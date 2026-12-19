// Construction des séries de questions : entraînement, mini-test, examen blanc, révision.
import type { Item, Part } from '../data/types';
import { ITEMS, QUESTION_BY_ID } from '../data/bank';
import type { Attempt } from './store';
import type { SrsCard } from './srs';
import { isDue } from './srs';

export interface BuildResult {
  itemIds: string[];
  questionFilter?: string[];
  readingMinutes?: number;
  warnings: string[];
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Nombre de fois où chaque élément a déjà été vu, et nombre d'erreurs. */
export function itemHistory(attempts: Attempt[]) {
  const seen = new Map<string, number>();
  const errors = new Map<string, number>();
  const sessionsSeen = new Map<string, Set<string>>();
  for (const a of attempts) {
    let s = sessionsSeen.get(a.itemId);
    if (!s) sessionsSeen.set(a.itemId, (s = new Set()));
    s.add(a.sessionId);
    if (!a.correct) errors.set(a.itemId, (errors.get(a.itemId) ?? 0) + 1);
  }
  for (const [id, s] of sessionsSeen) seen.set(id, s.size);
  return { seen, errors };
}

/** Trie un ensemble d'éléments : jamais vus d'abord, puis les moins vus ; ordre aléatoire à égalité. */
function leastSeenFirst(pool: Item[], attempts: Attempt[]): Item[] {
  const { seen } = itemHistory(attempts);
  return shuffle(pool).sort((a, b) => (seen.get(a.id) ?? 0) - (seen.get(b.id) ?? 0));
}

/** Prend des éléments jusqu'à atteindre (au moins) le nombre de questions voulu. */
function takeQuestions(sorted: Item[], target: number): Item[] {
  const out: Item[] = [];
  let n = 0;
  for (const it of sorted) {
    if (n >= target) break;
    out.push(it);
    n += it.questions.length;
  }
  return out;
}

const byPart = (part: Part, filter?: (it: Item) => boolean) =>
  ITEMS.filter((it) => it.part === part && (!filter || filter(it)));

const countQ = (items: Item[]) => items.reduce((n, it) => n + it.questions.length, 0);

const readingMinutesFor = (items: Item[]) => {
  const q = countQ(items.filter((it) => it.part >= 5));
  return q ? Math.ceil(q * 0.75) : undefined; // même rythme que l'examen : 75 min pour 100 questions
};

// ---------- Entraînement ciblé ----------

export interface TrainingOptions {
  part: Part;
  difficulty: 0 | 1 | 2 | 3; // 0 = toutes
  theme: string; // '' = tous
  questions: number;
  priority: 'nouvelles' | 'erreurs';
}

export function buildTraining(o: TrainingOptions, attempts: Attempt[]): BuildResult {
  const pool = byPart(o.part, (it) => (!o.difficulty || it.difficulty === o.difficulty) && (!o.theme || it.theme === o.theme));
  const warnings: string[] = [];
  if (!pool.length) return { itemIds: [], warnings: ['Aucune question ne correspond à ces filtres.'] };
  let sorted: Item[];
  if (o.priority === 'erreurs') {
    const { errors } = itemHistory(attempts);
    sorted = shuffle(pool).sort((a, b) => (errors.get(b.id) ?? 0) - (errors.get(a.id) ?? 0));
  } else sorted = leastSeenFirst(pool, attempts);
  const items = takeQuestions(sorted, o.questions);
  if (countQ(items) < o.questions) warnings.push(`Seulement ${countQ(items)} questions disponibles avec ces filtres.`);
  return { itemIds: items.map((it) => it.id), warnings };
}

// ---------- Mini-test et examen ----------

interface Recipe {
  part: Part;
  questions: number; // nombre de questions visé
  set?: Item['set'];
}

function buildFromRecipe(recipe: Recipe[], attempts: Attempt[]): { items: Item[]; warnings: string[] } {
  const items: Item[] = [];
  const warnings: string[] = [];
  for (const r of recipe) {
    const pool = byPart(r.part, (it) => (r.set ? it.set === r.set : true));
    const chosen = takeQuestions(leastSeenFirst(pool, attempts), r.questions);
    const got = countQ(chosen);
    if (got < r.questions)
      warnings.push(`Partie ${r.part}${r.set ? ` (${r.set})` : ''} : ${got} questions disponibles sur ${r.questions} prévues.`);
    items.push(...chosen);
  }
  // ordre de l'examen : parties 1 à 7 ; en partie 7, documents simples puis doubles puis triples
  const setRank = { simple: 0, double: 1, triple: 2 } as const;
  items.sort((a, b) => a.part - b.part || (setRank[a.set ?? 'simple'] - setRank[b.set ?? 'simple']));
  return { items, warnings };
}

export type MiniKind = 'mixte' | 'L' | 'R';

export const MINI_RECIPES: Record<MiniKind, Recipe[]> = {
  mixte: [
    { part: 1, questions: 2 }, { part: 2, questions: 5 }, { part: 3, questions: 6 }, { part: 4, questions: 3 },
    { part: 5, questions: 6 }, { part: 6, questions: 4 }, { part: 7, questions: 4, set: 'simple' },
  ],
  L: [{ part: 1, questions: 3 }, { part: 2, questions: 9 }, { part: 3, questions: 12 }, { part: 4, questions: 6 }],
  R: [{ part: 5, questions: 12 }, { part: 6, questions: 4 }, { part: 7, questions: 14, set: 'simple' }],
};

export function buildMini(kind: MiniKind, attempts: Attempt[]): BuildResult {
  const { items, warnings } = buildFromRecipe(MINI_RECIPES[kind], attempts);
  return { itemIds: items.map((it) => it.id), readingMinutes: readingMinutesFor(items), warnings };
}

export const EXAM_RECIPE: Recipe[] = [
  { part: 1, questions: 6 }, { part: 2, questions: 25 }, { part: 3, questions: 39 }, { part: 4, questions: 30 },
  { part: 5, questions: 30 }, { part: 6, questions: 16 },
  { part: 7, questions: 29, set: 'simple' }, { part: 7, questions: 10, set: 'double' }, { part: 7, questions: 15, set: 'triple' },
];

export function buildExam(attempts: Attempt[]): BuildResult {
  const { items, warnings } = buildFromRecipe(EXAM_RECIPE, attempts);
  return { itemIds: items.map((it) => it.id), readingMinutes: 75, warnings };
}

// ---------- Révision espacée ----------

export function dueQuestionIds(srs: Record<string, SrsCard>, today?: string): string[] {
  return Object.entries(srs)
    .filter(([qid, c]) => QUESTION_BY_ID.has(qid) && isDue(c, today))
    .sort((a, b) => a[1].due.localeCompare(b[1].due))
    .map(([qid]) => qid);
}

export function buildRevision(srs: Record<string, SrsCard>, limit = 20): BuildResult {
  const due = dueQuestionIds(srs).slice(0, limit);
  const itemIds: string[] = [];
  for (const qid of due) {
    const itemId = QUESTION_BY_ID.get(qid)!.item.id;
    if (!itemIds.includes(itemId)) itemIds.push(itemId);
  }
  const parts = new Map(itemIds.map((id) => [id, QUESTION_BY_ID.get(due.find((q) => QUESTION_BY_ID.get(q)!.item.id === id)!)!.item.part]));
  itemIds.sort((a, b) => parts.get(a)! - parts.get(b)!);
  return { itemIds, questionFilter: due, warnings: due.length ? [] : ['Aucune question à réviser aujourd’hui.'] };
}
