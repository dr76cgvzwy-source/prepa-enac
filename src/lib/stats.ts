// Statistiques pour les tableaux de bord TOEIC.
import type { Part } from '../data/types';
import type { Attempt, ExternalScore, SessionRecord } from './store';
import { toDateStr } from './dates';

export interface PartStat {
  part: Part;
  total: number;
  correct: number;
  recentTotal: number;
  recentCorrect: number;
}

export function partStats(attempts: Attempt[], recentN = 40): PartStat[] {
  const parts: Part[] = [1, 2, 3, 4, 5, 6, 7];
  return parts.map((part) => {
    const list = attempts.filter((a) => a.part === part);
    const recent = list.slice(-recentN);
    return {
      part,
      total: list.length,
      correct: list.filter((a) => a.correct).length,
      recentTotal: recent.length,
      recentCorrect: recent.filter((a) => a.correct).length,
    };
  });
}

/** Temps moyen par question en partie 7 (secondes), sur toutes les tentatives chronométrées et sur les 3 dernières séances. */
export function part7Time(attempts: Attempt[]): { all?: number; recent?: number; n: number } {
  const list = attempts.filter((a) => a.part === 7 && a.timeMs > 0 && a.chosen >= 0);
  if (!list.length) return { n: 0 };
  const avg = (l: Attempt[]) => l.reduce((s, a) => s + a.timeMs, 0) / l.length / 1000;
  const sessions = [...new Set(list.map((a) => a.sessionId))].slice(-3);
  return { all: avg(list), recent: avg(list.filter((a) => sessions.includes(a.sessionId))), n: list.length };
}

export interface ScorePoint {
  date: string; // AAAA-MM-JJ
  t: number; // horodatage pour l'axe
  total?: number;
  listening?: number;
  reading?: number;
  source: 'appli' | 'externe';
  label: string;
}

export function scoreSeries(sessions: SessionRecord[], external: ExternalScore[]): ScorePoint[] {
  const pts: ScorePoint[] = [];
  for (const s of sessions) {
    if (!s.estimate) continue;
    const d = new Date(s.finishedAt);
    pts.push({
      date: toDateStr(d), t: d.getTime(), total: s.estimate.total, listening: s.estimate.listening, reading: s.estimate.reading,
      source: 'appli', label: s.label,
    });
  }
  for (const e of external) {
    const [y, m, dd] = e.date.split('-').map(Number);
    pts.push({
      date: e.date, t: new Date(y, m - 1, dd, 12).getTime(), total: e.total, listening: e.listening, reading: e.reading,
      source: 'externe', label: e.source,
    });
  }
  return pts.sort((a, b) => a.t - b.t);
}

export function pct(c: number, t: number): number {
  return t ? Math.round((100 * c) / t) : 0;
}
