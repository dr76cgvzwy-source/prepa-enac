// Module 2 : moteur du planning quotidien (fonctions pures, testées dans planner.test.ts).
import type { Part } from '../data/types';
import { PART_SHORT } from '../data/types';
import { addDays, daysBetween, formatDate, parseDateStr } from './dates';
import type { Deadline, PilotestCategory, PilotestSession } from './store';
import { weakCategories } from './pilotest';
import type { PersonalTask, PlanDay, PlanException, PlanningData, PlanningSettings, PlanTask, TaskKind } from './planTypes';

// ---------- Heures ----------

export const toMin = (t: string): number => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
  return m ? +m[1] * 60 + +m[2] : 0;
};
export const fromMin = (n: number): string => {
  const v = ((Math.round(n) % 1440) + 1440) % 1440;
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
};
const floor5 = (n: number) => Math.max(0, Math.floor(n / 5) * 5);

/** 0 = lundi … 6 = dimanche */
export const weekdayIndex = (date: string) => (parseDateStr(date).getDay() + 6) % 7;
/** Lundi de la semaine contenant `date`. */
export const mondayOf = (date: string) => addDays(date, -weekdayIndex(date));
const jsDay = (date: string) => parseDateStr(date).getDay(); // 0 = dimanche

// ---------- Type de journée ----------

export type SlotType = 'soir' | 'matin' | 'aucun';

export interface DayInfo {
  date: string;
  /** Résumé lisible : « IUT 08:15–17:45 », « Entreprise », « Congés », « Repos »… */
  label: string;
  base: 'iut' | 'entreprise' | 'libre' | 'repos' | 'samedi';
  slot: SlotType;
  homeAt?: number; // minutes depuis minuit : arrivée à la maison
  maxMinutes: number; // plafond de révision du jour
  exception?: PlanException;
  uncertain: boolean; // jour de semaine sans événement dans le calendrier importé
  fromCalendar: boolean;
}

export function exceptionFor(date: string, list: PlanException[]): PlanException | undefined {
  return list.find((e) => e.from <= date && date <= (e.to || e.from));
}

export function dayInfo(date: string, p: PlanningData): DayInfo {
  const s = p.settings;
  const wd = jsDay(date);
  const exc = exceptionFor(date, p.exceptions);
  const cal = p.calendar;
  const inCal = !!cal && cal.from <= date && date <= cal.to;
  const cd = cal?.days[date];
  let base: DayInfo['base'];
  let label: string;
  let homeAt: number | undefined;
  let uncertain = false;
  if (s.restDays.includes(wd)) {
    base = 'repos';
    label = 'Repos';
  } else if (wd === 6) {
    base = 'samedi';
    label = 'Samedi';
  } else if (cd) {
    if (cd.kind === 'iut') {
      base = 'iut';
      label = `IUT ${cd.start ?? ''}–${cd.end ?? ''}`;
      homeAt = toMin(cd.end ?? s.typicalIutEnd) + s.commuteIut;
    } else {
      base = 'entreprise';
      label = s.companyName;
      homeAt = toMin(s.workEnd) + s.commuteWork;
    }
  } else if (inCal) {
    uncertain = true;
    if (s.blankDays === 'libre') {
      base = 'libre';
      label = 'Pas de cours (journée libre)';
    } else {
      base = 'entreprise';
      label = `Pas de cours (compté ${s.companyName})`;
      homeAt = toMin(s.workEnd) + s.commuteWork;
    }
  } else {
    const t = s.typicalWeek[String(wd)] ?? 'entreprise';
    base = t;
    if (t === 'iut') {
      label = 'IUT (semaine type)';
      homeAt = toMin(s.typicalIutEnd) + s.commuteIut;
    } else if (t === 'entreprise') {
      label = `${s.companyName} (semaine type)`;
      homeAt = toMin(s.workEnd) + s.commuteWork;
    } else label = 'Journée libre (semaine type)';
  }
  let slot: SlotType = base === 'repos' ? 'aucun' : base === 'samedi' || base === 'libre' ? 'matin' : 'soir';
  let maxMinutes = slot === 'matin' ? s.saturdayMinutes : slot === 'soir' ? s.weekdayMinutes : 0;
  if (exc) {
    label = `${exc.label}`;
    if (exc.mode === 'aucun') {
      slot = 'aucun';
      maxMinutes = 0;
    } else if (exc.mode === 'libre' && base !== 'repos') {
      slot = 'matin';
      maxMinutes = s.saturdayMinutes;
      homeAt = undefined;
    } else if (exc.mode === 'leger' && base !== 'repos') {
      if (slot === 'matin') slot = 'soir';
      homeAt = homeAt ?? toMin('17:00');
      maxMinutes = Math.min(30, maxMinutes || 30);
    }
  }
  return { date, label, base, slot, homeAt, maxMinutes, exception: exc, uncertain, fromCalendar: !!cd };
}

// ---------- Créneaux et course à pied ----------

export interface Slot {
  minutes: number; // temps de révision
  start?: number; // début des révisions (minutes)
  runAt?: number; // heure de la course (soirs de semaine)
}

/** Temps de révision du jour, compte tenu de l'heure de début, de la course éventuelle, du dîner et de l'heure limite. */
export function slotFor(info: DayInfo, s: PlanningSettings, run: boolean): Slot {
  if (info.slot === 'aucun') return { minutes: 0 };
  if (info.slot === 'matin') return { minutes: info.maxMinutes, start: toMin(s.saturdayStart) };
  const free = (info.homeAt ?? toMin('17:30')) + s.pauseAfter;
  const runAt = run ? free : undefined;
  const afterRun = run ? free + s.runMinutes + s.runRecovery : free;
  const end = toMin(s.eveningEnd);
  if (s.eveningStart) {
    // Course et dîner avant ; révisions à l'heure choisie (plus tard si l'on rentre tard), jusqu'à l'heure limite.
    const start = Math.max(toMin(s.eveningStart), afterRun + s.dinner);
    return { minutes: floor5(Math.min(info.maxMinutes, end - start)), start, runAt };
  }
  // Révisions dès le retour, dîner ensuite.
  return { minutes: floor5(Math.min(info.maxMinutes, end - afterRun - s.dinner)), start: afterRun, runAt };
}

function runPossible(info: DayInfo, s: PlanningSettings): boolean {
  if (info.slot === 'aucun' || info.base === 'repos') return false;
  if (info.slot === 'matin') return true; // journée libre / samedi : course le soir
  const free = (info.homeAt ?? 0) + s.pauseAfter;
  return toMin(s.eveningEnd) - free >= s.runMinutes + s.runRecovery + s.dinner;
}

/** Jours de course de la semaine (dates). Jours imposés si réglés, sinon répartition automatique. */
export function runDaysOfWeek(monday: string, p: PlanningData, deadlines: Deadline[] = []): string[] {
  const s = p.settings;
  const k = keyDates(deadlines);
  const examDay = (d: string) =>
    d === k.toeic || (!!k.psy1 && d >= k.psy1.from && d <= k.psy1.to) || (!!k.psy2 && d >= k.psy2.from && d <= k.psy2.to);
  const n = Math.max(0, Math.min(6, s.runsPerWeek));
  if (!n) return [];
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const infos = days.map((d) => dayInfo(d, p));
  const ok = infos.map((i, idx) => runPossible(i, s) && !examDay(days[idx]));
  if (s.runDays.length) {
    return days.filter((d, i) => ok[i] && s.runDays.includes(jsDay(d))).slice(0, n);
  }
  const cand = days.map((_, i) => i).filter((i) => ok[i]);
  if (cand.length <= n) return cand.map((i) => days[i]);
  // Toutes les combinaisons : écart minimal le plus grand, puis perte de temps de révision la plus faible.
  let best: number[] = [];
  let bestKey: [number, number] = [-1, Infinity];
  const combo = (start: number, acc: number[]) => {
    if (acc.length === n) {
      let minGap = 7;
      for (let k = 0; k < n; k++) {
        const gap = k === n - 1 ? acc[0] + 7 - acc[k] : acc[k + 1] - acc[k];
        minGap = Math.min(minGap, gap);
      }
      let loss = 0;
      for (const i of acc) {
        const without = slotFor(infos[i], s, false).minutes;
        loss += without - slotFor(infos[i], s, true).minutes;
      }
      if (minGap > bestKey[0] || (minGap === bestKey[0] && loss < bestKey[1])) {
        best = [...acc];
        bestKey = [minGap, loss];
      }
      return;
    }
    for (let k = start; k < cand.length; k++) combo(k + 1, [...acc, cand[k]]);
  };
  combo(0, []);
  return best.map((i) => days[i]);
}

// ---------- Phases ----------

export type Phase = 'toeic' | 'jour-toeic' | 'dossier' | 'psy1' | 'jour-psy1' | 'psy2' | 'jour-psy2' | 'apres';

export const PHASE_LABELS: Record<Phase, string> = {
  toeic: 'TOEIC en priorité',
  'jour-toeic': 'Jour du TOEIC',
  dossier: 'Finalisation du dossier (révisions allégées)',
  psy1: 'Psy 1 en priorité, oral d’anglais régulier, Psy 2 en fond',
  'jour-psy1': 'Psy 1',
  psy2: 'Psy 2 et oral d’anglais en priorité',
  'jour-psy2': 'Psy 2 et oral d’anglais',
  apres: 'Épreuves terminées',
};

export interface KeyDates {
  toeic?: string;
  dossierEnd?: string;
  psy1?: { from: string; to: string };
  psy2?: { from: string; to: string };
}

export function keyDates(deadlines: Deadline[]): KeyDates {
  const first = (k: Deadline['kind']) => deadlines.find((d) => d.kind === k && d.date);
  const range = (d?: Deadline) => (d ? { from: d.date, to: d.endDate && d.endDate > d.date ? d.endDate : d.date } : undefined);
  const limite = deadlines.find((d) => d.id === 'limite' && d.date) ?? first('dossier');
  return { toeic: first('toeic')?.date, dossierEnd: limite?.date, psy1: range(first('psy1')), psy2: range(first('psy2')) };
}

export function phaseOf(date: string, k: KeyDates): Phase {
  if (k.toeic && date === k.toeic) return 'jour-toeic';
  if (k.toeic && date < k.toeic) return 'toeic';
  if (k.dossierEnd && date <= k.dossierEnd) return 'dossier';
  if (k.psy1 && date >= k.psy1.from && date <= k.psy1.to) return 'jour-psy1';
  if (k.psy1 && date < k.psy1.from) return 'psy1';
  if (k.psy2 && date >= k.psy2.from && date <= k.psy2.to) return 'jour-psy2';
  if (k.psy2 && date < k.psy2.from) return 'psy2';
  return 'apres';
}

const PHASE_KINDS: Record<Phase, TaskKind[]> = {
  toeic: ['toeic', 'pilotest', 'dossier'],
  'jour-toeic': [],
  dossier: ['dossier', 'pilotest', 'oral'],
  psy1: ['pilotest', 'oral', 'entretien', 'dossier'],
  'jour-psy1': [],
  psy2: ['oral', 'entretien', 'pilotest', 'dossier'],
  'jour-psy2': [],
  apres: ['dossier'],
};

// ---------- Contexte (données des autres modules) ----------

export interface PlannerContext {
  planning: PlanningData;
  deadlines: Deadline[];
  pilotestCategories: PilotestCategory[];
  pilotestSessions: PilotestSession[];
  /** Parties TOEIC de la plus faible à la plus solide (jamais travaillées d'abord). */
  toeicPartOrder: Part[];
  toeicDue: number; // questions et mots à revoir aujourd'hui
  today: string;
}

/** Catégories Pilotest d'une épreuve : `weak` = à travailler en priorité (la plus faible d'abord). */
export function pilotestRotation(ctx: PlannerContext, epreuve: 'psy1' | 'psy2'): { weak: string[]; all: string[] } {
  const cats = ctx.pilotestCategories.filter((c) => !c.archived && ((c.epreuve ?? 'psy1') === epreuve || c.epreuve === 'les-deux'));
  const weak = weakCategories(cats, ctx.pilotestSessions).map((w) => w.name);
  return { weak, all: cats.map((c) => c.name) };
}

/** Répartit les tâches personnelles (dossier…) non faites sur les jours à venir, avant leur échéance. */
export function allocatePersonal(ctx: PlannerContext, from: string, exclude: Set<string>): Map<string, PersonalTask[]> {
  const res = new Map<string, PersonalTask[]>();
  const todo = ctx.planning.personalTasks
    .filter((t) => !t.done && !exclude.has(t.id))
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'));
  const k = keyDates(ctx.deadlines);
  const used = new Map<string, number>();
  const usable = (date: string) => {
    if (phaseOf(date, k).startsWith('jour-')) return 0;
    const info = dayInfo(date, ctx.planning);
    return info.maxMinutes >= 30 ? Math.max(30, Math.round(info.maxMinutes * 0.45)) : 0;
  };
  // Tâches de même échéance : réparties régulièrement entre aujourd'hui et l'échéance, dans l'ordre de la liste.
  const groups = new Map<string, PersonalTask[]>();
  for (const t of todo) groups.set(t.due ?? '', [...(groups.get(t.due ?? '') ?? []), t]);
  for (const [due, list] of groups) {
    const span = due && due >= from ? daysBetween(from, due) : 0;
    list.forEach((t, i) => {
      let date = addDays(from, due ? Math.floor((i * span) / list.length) : 0);
      for (let guard = 0; guard < 400; guard++, date = addDays(date, 1)) {
        const cap = usable(date);
        const u = used.get(date) ?? 0;
        const count = res.get(date)?.length ?? 0;
        const late = due !== '' && date > due;
        if (cap && count < 2 && (u + t.minutes <= cap || count === 0) && (!late || guard > 0)) break;
      }
      res.set(date, [...(res.get(date) ?? []), t]);
      used.set(date, (used.get(date) ?? 0) + t.minutes);
    });
  }
  return res;
}

// ---------- Génération d'une journée ----------

interface Block {
  key: string;
  kind: TaskKind;
  title: string;
  detail?: string;
  minutes: number;
  route?: string;
  personalId?: string;
}

export interface DayPlan {
  info: DayInfo;
  phase: Phase;
  slot: Slot;
  run: boolean;
  tasks: PlanTask[];
  note?: string;
}

/** Les deux derniers jours « matin » au moins 3 jours avant le TOEIC, espacés d'au moins 5 jours. */
export function toeicExamDays(ctx: PlannerContext): string[] {
  const k = keyDates(ctx.deadlines);
  if (!k.toeic) return [];
  const res: string[] = [];
  for (let d = addDays(k.toeic, -3); d >= ctx.today && res.length < 2; d = addDays(d, -1)) {
    const info = dayInfo(d, ctx.planning);
    if (info.slot === 'matin' && info.maxMinutes >= 120 && (!res.length || daysBetween(d, res[res.length - 1]) >= 5)) res.push(d);
  }
  return res;
}

function blocksFor(date: string, ph: Phase, info: DayInfo, ctx: PlannerContext, examDays: string[], personal: PersonalTask[]): { blocks: Block[]; note?: string; cap?: number } {
  const k = keyDates(ctx.deadlines);
  const wd = weekdayIndex(date); // 0 = lundi
  const n = daysBetween('2026-12-14', date); // rotation stable d'un jour à l'autre
  const week = Math.floor(n / 7);
  const matin = info.slot === 'matin';
  const perso: Block[] = personal.map((t) => ({
    key: `perso-${t.id}`, kind: 'dossier', title: t.title, minutes: t.minutes, personalId: t.id,
    detail: t.due ? `À faire avant le ${formatDate(t.due)}.` : undefined, route: '/planning/reglages',
  }));
  const parts = ctx.toeicPartOrder.length ? ctx.toeicPartOrder : ([5, 7, 3, 2, 6, 4, 1] as Part[]);
  const part = (i: number): Block => {
    const p = parts[(n + i) % Math.min(3, parts.length)];
    return { key: `toeic-p${p}`, kind: 'toeic', title: `TOEIC : entraînement ${PART_SHORT[p]} (10 à 15 questions)`, minutes: 20, route: '/toeic/entrainement', detail: 'Partie choisie parmi vos plus faibles.' };
  };
  const due: Block = { key: 'toeic-due', kind: 'toeic', title: 'TOEIC : carnet d’erreurs et vocabulaire à revoir', minutes: 15, route: '/toeic/revision', detail: date === ctx.today && ctx.toeicDue ? `${ctx.toeicDue} élément(s) à revoir aujourd’hui.` : 'Révision espacée.' };
  const mini: Block = { key: 'toeic-mini', kind: 'toeic', title: 'TOEIC : mini-test chronométré (≈ 30 questions)', minutes: 30, route: '/toeic/mini' };
  const p7: Block = { key: 'toeic-p7', kind: 'toeic', title: 'TOEIC : Part 7 en temps limité (viser moins d’1 min par question)', minutes: 25, route: '/toeic/entrainement' };
  const usedPilo = new Set<string>();
  const pilo = (ep: 'psy1' | 'psy2', i: number, min = 20, light = false): Block | null => {
    const { weak, all } = pilotestRotation(ctx, ep);
    if (!all.length) return ep === 'psy1' ? { key: `pilotest-${i}`, kind: 'pilotest', title: `Pilotest${light ? ' (entretien léger)' : ''} : séance libre`, minutes: min, route: '/pilotest', detail: 'Ajoutez vos catégories dans Pilotest pour un ciblage automatique.' } : null;
    // 1re séance du jour : une catégorie faible ou en baisse ; ensuite, rotation sur toutes les catégories.
    const pool = i === 0 && weak.length && weak.length < all.length ? weak : all;
    let name = pool[(n * 2 + i) % pool.length];
    for (let j = 1; j <= all.length && usedPilo.has(name); j++) name = all[(n * 2 + i + j) % all.length];
    usedPilo.add(name);
    const why = weak.includes(name) ? 'Catégorie à travailler en priorité (faible, en baisse ou jamais travaillée). ' : '';
    return { key: `pilotest-${ep}-${i}`, kind: 'pilotest', title: `Pilotest${light ? ' (entretien léger)' : ''} : ${name}`, minutes: min, route: '/pilotest', detail: `${why}Notez le résultat dans le module Pilotest.` };
  };
  const express = (i = 0, min = 15): Block => ({ key: `oral-express-${i}`, kind: 'oral', title: 'Oral d’anglais : résumé express d’un journal radio', minutes: min, route: '/oral/express', detail: 'Dans l’appli, ou avec un vrai bulletin BBC / NPR (à noter en « séance externe »).' });
  const simu: Block = { key: 'oral-simulation', kind: 'oral', title: 'Oral d’anglais : simulation complète (20 min de préparation + 15 min)', minutes: 40, route: '/oral/simulation' };
  const entretien = (i = 0, min = 15): Block => ({ key: `entretien-${i}`, kind: 'entretien', title: 'Entretien Psy 2 : préparer et répéter 2 questions à voix haute', minutes: min, route: '/oral/entretien' });
  const discussion: Block = { key: 'oral-discussion', kind: 'oral', title: 'Oral d’anglais : discussion, répondre à voix haute à 3 questions', minutes: 15, route: '/oral/express', detail: 'Questions de discussion d’un bulletin de l’appli, réponses de 1 à 2 minutes.' };
  const presentation: Block = { key: 'entretien-presentation', kind: 'entretien', title: 'Entretien Psy 2 : présentation de 2 minutes, chronométrée', minutes: 10, route: '/oral/entretien' };
  const list = (...b: (Block | null | false | undefined)[]) => b.filter((x): x is Block => !!x);

  switch (ph) {
    case 'jour-toeic':
      return { blocks: [], note: 'Jour du TOEIC. Bonne chance ! Pas de révision aujourd’hui.' };
    case 'jour-psy1':
      return { blocks: [], note: 'Psy 1. Pas de révision : repos et concentration.' };
    case 'jour-psy2':
      return { blocks: [], note: 'Psy 2 et oral d’anglais. Bonne chance !' };
    case 'apres':
      return { blocks: perso, note: 'Épreuves terminées. Prochaine étape : visite médicale classe 1 (date à compléter dans les échéances).' };
    case 'toeic': {
      if (k.toeic && addDays(date, 1) === k.toeic)
        return { blocks: list({ ...due, title: 'TOEIC : dernier coup d’œil au vocabulaire (pas de nouvel examen)' }), note: 'Veille du TOEIC : séance légère, couchez-vous tôt.' };
      if (examDays.includes(date))
        return { blocks: list({ key: 'toeic-exam', kind: 'toeic', title: 'TOEIC : examen blanc complet (2 h, conditions réelles)', minutes: 125, route: '/toeic/examen', detail: 'Ou un test officiel / un livre si vous en avez un : notez alors le score dans « Scores externes ».' }, due, ...perso) };
      if (matin) return { blocks: list(...perso, due, mini, part(0), p7, part(1), pilo('psy1', 0, 20, true), part(2)) };
      return { blocks: list(...perso, due, wd === 1 || wd === 3 ? mini : part(0), part(1), wd === 2 || wd === 5 ? pilo('psy1', 0, 20, true) : part(2), part(3)) };
    }
    case 'dossier': {
      const cap = matin ? 90 : 60;
      return { blocks: list(...perso, pilo('psy1', 0), express(0), pilo('psy1', 1)), cap, note: k.dossierEnd ? `Date limite du dossier : ${formatDate(k.dossierEnd)} (site coupé de 20 h à 8 h 30).` : undefined };
    }
    case 'psy1': {
      if (k.psy1 && addDays(date, 1) === k.psy1.from) return { blocks: list(pilo('psy1', 0, 20, true)), note: 'Veille de Psy 1 : séance légère, couchez-vous tôt.' };
      if (matin)
        return { blocks: list(...perso, pilo('psy1', 0), pilo('psy1', 1), week % 2 === 0 ? simu : express(0, 20), pilo('psy1', 2), entretien(0), pilo('psy2', 0), presentation, pilo('psy1', 3)) };
      return { blocks: list(...perso, pilo('psy1', 0), pilo('psy1', 1), wd === 1 || wd === 3 ? entretien(0) : express(0), pilo('psy1', 2), wd === 1 || wd === 3 ? express(0) : discussion, pilo('psy1', 3)) };
    }
    case 'psy2': {
      if (k.psy2 && addDays(date, 1) === k.psy2.from) return { blocks: list(presentation, express(0)), note: 'Veille de Psy 2 : séance légère, couchez-vous tôt.' };
      if (matin) return { blocks: list(...perso, simu, entretien(0, 20), presentation, pilo('psy2', 0), express(1, 20), discussion, entretien(1), express(2)) };
      return { blocks: list(...perso, express(0, 20), entretien(0), wd % 2 === 0 ? presentation : discussion, pilo('psy2', 0), express(1), entretien(1), pilo('psy2', 1)) };
    }
  }
}

/** Plan d'une journée. `carried` : tâches reportées des jours précédents (placées en tête). */
export function planDay(date: string, ctx: PlannerContext, opts: { carried?: PlanTask[]; personal?: PersonalTask[] } = {}): DayPlan {
  const p = ctx.planning;
  const info = dayInfo(date, p);
  const ph = phaseOf(date, keyDates(ctx.deadlines));
  const run = runDaysOfWeek(mondayOf(date), p, ctx.deadlines).includes(date);
  const slot = slotFor(info, p.settings, run);
  const { blocks, note, cap } = blocksFor(date, ph, info, ctx, toeicExamDays(ctx), opts.personal ?? []);
  const budget = Math.min(slot.minutes, cap ?? Infinity);
  const tasks: PlanTask[] = [];
  let left = budget;
  for (const c of opts.carried ?? []) {
    tasks.push(c);
    left -= c.minutes;
  }
  const carriedPersonal = new Set((opts.carried ?? []).map((c) => c.personalId).filter(Boolean));
  // Une activité reportée de la veille n'est pas proposée une seconde fois le même jour.
  const seen = new Set<string>((opts.carried ?? []).map((c) => {
    const orig = c.id.includes(':report:') ? c.id.split(':report:')[1] : c.id;
    return orig.slice(orig.indexOf(':') + 1);
  }));
  for (const b of blocks) {
    if (left < 10) break;
    if (b.personalId && carriedPersonal.has(b.personalId)) continue;
    if (seen.has(b.key)) continue;
    if (b.minutes > left + 5) continue;
    seen.add(b.key);
    tasks.push({ id: `${date}:${b.key}`, kind: b.kind, title: b.title, detail: b.detail, minutes: b.minutes, route: b.route, personalId: b.personalId });
    left -= b.minutes;
  }
  const firstStudy = tasks.find((t) => t.kind !== 'course');
  if (firstStudy && slot.start !== undefined) firstStudy.time = fromMin(slot.start);
  if (run) {
    const runTask: PlanTask = {
      id: `${date}:course`, kind: 'course', title: `Course à pied (${p.settings.runMinutes} min)`, minutes: p.settings.runMinutes,
      time: slot.runAt !== undefined ? fromMin(slot.runAt) : undefined, detail: slot.runAt === undefined ? 'En fin de journée.' : undefined,
    };
    if (slot.runAt !== undefined) tasks.unshift(runTask);
    else tasks.push(runTask);
  }
  return { info, phase: ph, slot, run, tasks, note };
}

/** Tâches à reporter depuis le dernier jour enregistré avant `today`. */
export function carryOver(today: string, ctx: PlannerContext): { tasks: PlanTask[]; from?: { date: string; ids: string[] } } {
  const prev = Object.keys(ctx.planning.days).filter((d) => d < today).sort().pop();
  if (!prev) return { tasks: [] };
  const ph = phaseOf(today, keyDates(ctx.deadlines));
  const allowed = PHASE_KINDS[ph];
  const info = dayInfo(today, ctx.planning);
  const limit = Math.round(slotFor(info, ctx.planning.settings, false).minutes * 0.6);
  const pending = ctx.planning.days[prev].tasks.filter((t) => !t.done && !t.skipped && !t.carried && t.kind !== 'course');
  const doneIds = new Set(ctx.planning.personalTasks.filter((t) => t.done).map((t) => t.id));
  const sorted = [...pending].sort((a, b) => Number(!!b.personalId) - Number(!!a.personalId));
  const tasks: PlanTask[] = [];
  let used = 0;
  for (const t of sorted) {
    if (!allowed.includes(t.kind)) continue;
    if (t.personalId && doneIds.has(t.personalId)) continue;
    if (used + t.minutes > limit) continue;
    used += t.minutes;
    const origId = t.id.includes(':report:') ? t.id.split(':report:')[1] : t.id;
    tasks.push({ ...t, id: `${today}:report:${origId}`, carriedFrom: t.carriedFrom ?? prev, done: false, time: undefined });
  }
  return { tasks, from: { date: prev, ids: pending.map((t) => t.id) } };
}

/** Plan figé du jour (créé une fois, puis coché au fil de la journée). */
export function buildToday(ctx: PlannerContext): { day: PlanDay; carriedFrom?: { date: string; ids: string[] } } {
  const { tasks: carried, from } = carryOver(ctx.today, ctx);
  const exclude = new Set(carried.map((c) => c.personalId).filter((x): x is string => !!x));
  const personal = allocatePersonal(ctx, ctx.today, exclude).get(ctx.today) ?? [];
  const plan = planDay(ctx.today, ctx, { carried, personal });
  return { day: { date: ctx.today, tasks: plan.tasks, generatedAt: new Date().toISOString() }, carriedFrom: from };
}

/** Aperçu des jours à venir (non enregistré) : tâches personnelles réparties à partir de demain. */
export function previewDays(dates: string[], ctx: PlannerContext): Map<string, DayPlan> {
  const todayPlan = ctx.planning.days[ctx.today];
  const exclude = new Set((todayPlan?.tasks ?? []).map((t) => t.personalId).filter((x): x is string => !!x));
  const alloc = allocatePersonal(ctx, todayPlan ? addDays(ctx.today, 1) : ctx.today, exclude);
  const res = new Map<string, DayPlan>();
  for (const d of dates) res.set(d, planDay(d, ctx, { personal: alloc.get(d) ?? [] }));
  return res;
}

// ---------- Alertes ----------

export interface PlanWarning {
  date: string;
  text: string;
}

/** Épreuves qui tombent un jour d'IUT ou d'entreprise : prévoir l'absence. */
export function examConflicts(ctx: PlannerContext): PlanWarning[] {
  const res: PlanWarning[] = [];
  for (const d of ctx.deadlines) {
    if (!d.date || !['toeic', 'psy1', 'psy2', 'autre'].includes(d.kind)) continue;
    const end = d.endDate && d.endDate > d.date ? d.endDate : d.date;
    for (let x = d.date; x <= end; x = addDays(x, 1)) {
      if (x < ctx.today) continue;
      const info = dayInfo(x, ctx.planning);
      if ((info.base === 'iut' || info.base === 'entreprise') && !info.uncertain && !info.exception)
        res.push({ date: x, text: `${d.label} : ${info.base === 'iut' ? 'cours à l’IUT' : `journée ${ctx.planning.settings.companyName}`} ce jour-là (${info.label}). Pensez à prévoir l’absence.` });
    }
  }
  return res;
}

/** Jours sans événement dans le calendrier importé (vacances scolaires) dans les `days` prochains jours. */
export function uncertainDays(ctx: PlannerContext, days = 21): string[] {
  const res: string[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(ctx.today, i);
    const info = dayInfo(d, ctx.planning);
    if (info.uncertain && !info.exception) res.push(d);
  }
  return res;
}

/** Recalcule le plan du jour (réglages modifiés) en gardant ce qui est coché, passé ou reporté. */
export function regenerateToday(ctx: PlannerContext): PlanDay {
  const old = ctx.planning.days[ctx.today];
  if (!old) return buildToday(ctx).day;
  const kept = old.tasks.filter((t) => t.done || t.skipped || t.carriedFrom);
  const carried = kept.filter((t) => t.carriedFrom && !t.done && !t.skipped);
  const exclude = new Set(kept.map((t) => t.personalId).filter((x): x is string => !!x));
  const personal = allocatePersonal(ctx, ctx.today, exclude).get(ctx.today) ?? [];
  const fresh = planDay(ctx.today, ctx, { carried, personal }).tasks;
  const ids = new Set(fresh.map((t) => t.id));
  const finished = kept.filter((t) => (t.done || t.skipped) && !ids.has(t.id));
  const tasks = fresh.map((t) => old.tasks.find((o) => o.id === t.id && (o.done || o.skipped)) ?? t);
  return { date: ctx.today, tasks: [...tasks, ...finished], generatedAt: new Date().toISOString() };
}

/**
 * Oublie la liste du jour si rien n'y est encore coché ni passé (après l'import d'un profil ou d'un
 * calendrier) : elle sera recalculée avec les nouveaux réglages, reports compris.
 */
export function resetUntouchedToday(p: PlanningData, today: string): PlanningData {
  const d = p.days[today];
  if (!d || d.tasks.some((t) => t.done || t.skipped)) return p;
  const days = { ...p.days };
  delete days[today];
  const prev = Object.keys(days).filter((x) => x < today).sort().pop();
  if (prev) days[prev] = { ...days[prev], tasks: days[prev].tasks.map((t) => ({ ...t, carried: false })) };
  return { ...p, days };
}
