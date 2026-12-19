import { useEffect, useMemo } from 'react';
import type { Part } from '../../data/types';
import { todayStr } from '../../lib/dates';
import { buildToday, type PlannerContext } from '../../lib/planner';
import { partStats } from '../../lib/stats';
import { useStore } from '../../lib/store';
import { dueQuestionIds } from '../../lib/testBuilder';

/** Parties TOEIC de la plus faible à la plus solide (jamais travaillées d'abord). */
function partOrder(attempts: ReturnType<typeof useStore.getState>['attempts']): Part[] {
  return partStats(attempts)
    .map((p) => ({ part: p.part, rate: p.recentTotal ? p.recentCorrect / p.recentTotal : -1 }))
    .sort((a, b) => a.rate - b.rate)
    .map((p) => p.part);
}

export function usePlannerContext(): PlannerContext {
  const planning = useStore((s) => s.planning);
  const deadlines = useStore((s) => s.settings.deadlines);
  const pilotest = useStore((s) => s.pilotest);
  const attempts = useStore((s) => s.attempts);
  const srs = useStore((s) => s.srs);
  const vocab = useStore((s) => s.vocab);
  const today = todayStr();
  return useMemo(() => {
    const vocabDue = Object.values(vocab).filter((v) => v.due <= today).length;
    return {
      planning, deadlines, today,
      pilotestCategories: pilotest.categories,
      pilotestSessions: pilotest.sessions,
      toeicPartOrder: partOrder(attempts),
      toeicDue: dueQuestionIds(srs, today).length + vocabDue,
    };
  }, [planning, deadlines, pilotest, attempts, srs, vocab, today]);
}

/** Crée (une seule fois par jour) la liste du jour, avec le report des tâches non faites. */
export function useEnsureToday(ctx: PlannerContext) {
  const setPlanDay = useStore((s) => s.setPlanDay);
  const exists = !!ctx.planning.days[ctx.today];
  useEffect(() => {
    if (exists) return;
    const { day, carriedFrom } = buildToday(ctx);
    setPlanDay(day, carriedFrom ? [carriedFrom] : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.today, exists]);
}
