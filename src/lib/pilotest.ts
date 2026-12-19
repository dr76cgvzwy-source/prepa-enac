// Calculs pour le suivi Pilotest : score ramené en %, moyenne glissante, tendance, catégories faibles.
// Convention : un score plus élevé = meilleure performance.
import type { PilotestCategory, PilotestSession } from './store';

export const ROLLING = 5; // taille de la moyenne glissante

/** Score ramené sur 100 quand c'est possible (%, percentile, ou points avec un maximum connu). */
export function normalized(s: PilotestSession, cat?: PilotestCategory): number | undefined {
  if (s.unit === '%' || s.unit === 'percentile') return s.score;
  const max = s.maxScore ?? cat?.maxPoints;
  return max ? (100 * s.score) / max : undefined;
}

export interface CategoryStats {
  category: PilotestCategory;
  sessions: PilotestSession[]; // triées par date
  n: number;
  values: (number | undefined)[]; // normalisées
  last?: PilotestSession;
  best?: PilotestSession;
  level?: number; // moyenne normalisée des dernières séances
  trend?: number; // points de % par séance (pente sur les dernières séances)
  normalizable: boolean;
}

function slope(ys: number[]): number {
  const n = ys.length;
  const mx = (n - 1) / 2;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  ys.forEach((y, i) => {
    num += (i - mx) * (y - my);
    den += (i - mx) ** 2;
  });
  return den ? num / den : 0;
}

export function rollingAverage(values: number[], k = ROLLING): number[] {
  return values.map((_, i) => {
    const w = values.slice(Math.max(0, i - k + 1), i + 1);
    return w.reduce((a, b) => a + b, 0) / w.length;
  });
}

export function categoryStats(cat: PilotestCategory, all: PilotestSession[]): CategoryStats {
  const sessions = all.filter((s) => s.categoryId === cat.id).sort((a, b) => a.date.localeCompare(b.date));
  const values = sessions.map((s) => normalized(s, cat));
  const normalizable = sessions.length > 0 && values.every((v) => v !== undefined);
  const recent = values.slice(-ROLLING).filter((v): v is number => v !== undefined);
  const rawRecent = sessions.slice(-ROLLING).map((s) => s.score);
  const best = sessions.reduce<PilotestSession | undefined>((b, s, i) => {
    if (!b) return s;
    const vb = normalizable ? values[sessions.indexOf(b)]! : b.score;
    const vs = normalizable ? values[i]! : s.score;
    return vs > vb ? s : b;
  }, undefined);
  return {
    category: cat, sessions, n: sessions.length, values, normalizable,
    last: sessions[sessions.length - 1],
    best,
    level: recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : undefined,
    trend: normalizable && recent.length >= 3 ? slope(recent) : !normalizable && rawRecent.length >= 3 ? slope(rawRecent) : undefined,
  };
}

export interface Weakness {
  categoryId: string;
  name: string;
  reasons: string[];
  score: number; // plus c'est élevé, plus la catégorie est prioritaire
}

/**
 * Classement des catégories à travailler en priorité (servira au planificateur, module 2).
 * Priorité = niveau bas par rapport aux autres catégories + tendance à la baisse + peu de séances récentes.
 */
export function weakCategories(categories: PilotestCategory[], sessions: PilotestSession[]): Weakness[] {
  const stats = categories.filter((c) => !c.archived).map((c) => categoryStats(c, sessions));
  const levels = stats.map((s) => s.level).filter((v): v is number => v !== undefined);
  const mean = levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : undefined;
  return stats
    .map((s) => {
      const reasons: string[] = [];
      let score = 0;
      if (s.n === 0) {
        reasons.push('jamais travaillée');
        score += 30;
      }
      if (s.level !== undefined && mean !== undefined && s.level < mean - 3) {
        reasons.push(`niveau sous la moyenne (${Math.round(s.level)} % contre ${Math.round(mean)} %)`);
        score += mean - s.level;
      }
      if (s.level !== undefined && s.level < 60) {
        reasons.push('niveau inférieur à 60 %');
        score += 10;
      }
      if (s.trend !== undefined && s.trend < -1) {
        reasons.push('en baisse sur les dernières séances');
        score += Math.min(25, -s.trend * 4);
      }
      return { categoryId: s.category.id, name: s.category.name, reasons, score };
    })
    .filter((w) => w.reasons.length)
    .sort((a, b) => b.score - a.score);
}

export const PILOTEST_CSV_HEADER = ['date', 'categorie', 'test', 'score', 'unite', 'score_max', 'duree_min', 'difficulte', 'ressenti', 'commentaire'];
