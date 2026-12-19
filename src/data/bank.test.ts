// Vérifie les fichiers de questions : lancer « npm run verifier » après en avoir ajouté.
import { describe, expect, it } from 'vitest';
import { BANK_ERRORS, ITEMS, countQuestions } from './bank';
import { EXAM_RECIPE } from '../lib/testBuilder';

describe('banque de questions', () => {
  it('aucun fichier ne contient d’erreur', () => {
    expect(BANK_ERRORS).toEqual([]);
  });

  it('contient de quoi faire au moins un examen blanc complet', () => {
    for (const r of EXAM_RECIPE) {
      const pool = ITEMS.filter((it) => it.part === r.part && (!r.set || it.set === r.set));
      expect(countQuestions(pool), `partie ${r.part} ${r.set ?? ''}`).toBeGreaterThanOrEqual(r.questions);
    }
  });

  it('les parties 3 et 4 ont 3 questions par extrait, la partie 6 en a 4', () => {
    for (const it of ITEMS) {
      if (it.part === 3 || it.part === 4) expect(it.questions.length, it.id).toBe(3);
      if (it.part === 6) expect(it.questions.length, it.id).toBe(4);
    }
  });

  it('les options d’une même question sont toutes différentes', () => {
    for (const it of ITEMS) for (const q of it.questions) expect(new Set(q.options).size, q.id).toBe(q.options.length);
  });
});
