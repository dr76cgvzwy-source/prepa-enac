import { describe, expect, it } from 'vitest';
import { estimateSection, percentNeededFor, rawNeededFor } from './scoring';
import { failCard, isDue, passCard, MASTERED_BOX, INTERVALS } from './srs';
import { addDays, daysBetween } from './dates';
import { buildExam, buildMini, buildRevision, buildTraining } from './testBuilder';
import { ITEM_BY_ID, QUESTION_BY_ID } from '../data/bank';
import { categoryStats, normalized, weakCategories } from './pilotest';
import { parseCSV, parseDateInput, parseNum, toCSV } from './files';
import type { PilotestCategory, PilotestSession } from './store';

describe('conversion de score', () => {
  it('bornes et monotonie', () => {
    expect(estimateSection('L', 0, 100)).toBe(5);
    expect(estimateSection('L', 100, 100)).toBe(495);
    expect(estimateSection('R', 100, 100)).toBe(495);
    expect(estimateSection('L', 0, 0)).toBeUndefined();
    let prev = 0;
    for (let c = 0; c <= 100; c++) {
      const v = estimateSection('R', c, 100)!;
      expect(v).toBeGreaterThanOrEqual(prev);
      expect(v % 5).toBe(0);
      prev = v;
    }
  });
  it('mini-test ramené sur 100', () => {
    expect(estimateSection('L', 15, 16)).toBe(estimateSection('L', 93.75, 100));
  });
  it('objectif 940 ≈ 93 % dans chaque section', () => {
    const p = percentNeededFor(940);
    expect(p).toBeGreaterThan(88);
    expect(p).toBeLessThan(97);
    expect(rawNeededFor('L', 495)).toBeLessThanOrEqual(97);
  });
});

describe('révision espacée', () => {
  const today = '2027-01-01';
  it('une erreur revient le lendemain, puis à intervalles croissants', () => {
    let c = failCard(undefined, today);
    expect(c.due).toBe('2027-01-02');
    expect(isDue(c, today)).toBe(false);
    expect(isDue(c, '2027-01-02')).toBe(true);
    c = passCard(c, '2027-01-02');
    expect(c.due).toBe(addDays('2027-01-02', INTERVALS[1]));
    for (let i = 0; i < 10; i++) c = passCard(c, today);
    expect(c.box).toBe(MASTERED_BOX);
    expect(isDue(c, '2099-01-01')).toBe(false);
    c = failCard(c, today);
    expect(c.box).toBe(0);
    expect(c.lapses).toBe(2);
  });
  it('dates', () => {
    expect(daysBetween('2026-12-18', '2027-01-12')).toBe(25);
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
  });
});

describe('construction des séances', () => {
  it('examen blanc complet : 200 questions, parties dans l’ordre', () => {
    const r = buildExam([]);
    expect(r.warnings).toEqual([]);
    const items = r.itemIds.map((id) => ITEM_BY_ID.get(id)!);
    const parts = items.map((it) => it.part);
    expect([...parts].sort((a, b) => a - b)).toEqual(parts);
    const n = (p: number) => items.filter((it) => it.part === p).reduce((s, it) => s + it.questions.length, 0);
    expect(n(1)).toBe(6);
    expect(n(2)).toBe(25);
    expect(n(3)).toBe(39);
    expect(n(4)).toBe(30);
    expect(n(5)).toBe(30);
    expect(n(6)).toBe(16);
    expect(n(7)).toBeGreaterThanOrEqual(54);
    expect(r.readingMinutes).toBe(75);
  });
  it('mini-tests', () => {
    for (const k of ['mixte', 'L', 'R'] as const) {
      const r = buildMini(k, []);
      const q = r.itemIds.reduce((s, id) => s + ITEM_BY_ID.get(id)!.questions.length, 0);
      expect(q).toBeGreaterThanOrEqual(28);
      expect(q).toBeLessThanOrEqual(36);
    }
    expect(buildMini('L', []).readingMinutes).toBeUndefined();
  });
  it('entraînement : questions jamais vues en priorité', () => {
    const r1 = buildTraining({ part: 5, difficulty: 0, theme: '', questions: 10, priority: 'nouvelles' }, []);
    expect(r1.itemIds.length).toBe(10);
    const attempts = r1.itemIds.map((itemId) => ({ sessionId: 's', questionId: itemId + '-q1', itemId, part: 5 as const, correct: true, chosen: 0, timeMs: 1, date: '', mode: 'entrainement' as const }));
    const r2 = buildTraining({ part: 5, difficulty: 0, theme: '', questions: 10, priority: 'nouvelles' }, attempts);
    expect(r2.itemIds.filter((id) => r1.itemIds.includes(id))).toEqual([]);
  });
  it('révision : seules les questions dues sont posées', () => {
    const qid = 'p3-01-q2';
    const r = buildRevision({ [qid]: { box: 0, due: '2000-01-01', lapses: 1, addedAt: '2000-01-01' }, 'p5-01-q1': { box: 0, due: '2999-01-01', lapses: 1, addedAt: '' } });
    expect(r.questionFilter).toEqual([qid]);
    expect(r.itemIds).toEqual([QUESTION_BY_ID.get(qid)!.item.id]);
  });
});

describe('Pilotest', () => {
  const cats: PilotestCategory[] = [
    { id: 'a', name: 'Calcul', unit: '%' },
    { id: 'b', name: 'Mémoire', unit: 'points', maxPoints: 40 },
    { id: 'c', name: 'Spatial', unit: '%' },
  ];
  const s = (categoryId: string, date: string, score: number, unit: PilotestSession['unit'] = '%'): PilotestSession => ({ id: date + categoryId, categoryId, date, score, unit });
  const sessions = [
    s('a', '2027-02-01', 80), s('a', '2027-02-02', 82), s('a', '2027-02-03', 85),
    s('b', '2027-02-01', 36, 'points'), s('b', '2027-02-02', 30, 'points'), s('b', '2027-02-03', 24, 'points'),
  ];
  it('normalise les points avec le maximum', () => {
    expect(normalized(sessions[3], cats[1])).toBe(90);
  });
  it('détecte la catégorie en baisse et celle jamais travaillée', () => {
    const st = categoryStats(cats[1], sessions);
    expect(st.trend!).toBeLessThan(0);
    const weak = weakCategories(cats, sessions);
    const names = weak.map((w) => w.name);
    expect(names).toContain('Mémoire');
    expect(names).toContain('Spatial');
    expect(names).not.toContain('Calcul');
  });
});

describe('CSV', () => {
  it('aller-retour avec ; et guillemets', () => {
    const csv = toCSV(['a', 'b'], [['x;y', 'il a dit "ok"'], ['1,5', '']]);
    expect(parseCSV(csv)).toEqual([['a', 'b'], ['x;y', 'il a dit "ok"'], ['1,5', '']]);
  });
  it('nombres et dates à la française', () => {
    expect(parseNum('12,5')).toBe(12.5);
    expect(parseNum('85 %')).toBe(85);
    expect(parseNum('')).toBeUndefined();
    expect(parseDateInput('03/02/2027')).toBe('2027-02-03');
    expect(parseDateInput('2027-2-3')).toBe('2027-02-03');
  });
});
