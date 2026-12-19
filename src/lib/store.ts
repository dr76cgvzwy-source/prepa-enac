// Données de l'appli, enregistrées uniquement dans le navigateur (IndexedDB), jamais en ligne.
import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import { del, get, set } from 'idb-keyval';
import type { Part } from '../data/types';
import { isListening } from '../data/types';
import { ITEM_BY_ID, QUESTION_BY_ID } from '../data/bank';
import { failCard, passCard, type SrsCard } from './srs';
import { addDays, todayStr } from './dates';
import { estimateSection } from './scoring';
import { resetUntouchedToday } from './planner';
import {
  defaultOral, defaultPlanning, LEGACY_PROPOSED, type ImportedCalendar, type InterviewEntry, type OralData, type OralSession,
  type PersonalTask, type PlanDay, type PlanException, type PlanningData, type PlanningSettings, type PlanTask,
} from './planTypes';

// ---------- Types ----------

export type SessionMode = 'entrainement' | 'mini' | 'examen' | 'revision';

export const MODE_LABELS: Record<SessionMode, string> = {
  entrainement: 'Entraînement',
  mini: 'Mini-test',
  examen: 'Examen blanc',
  revision: 'Révision',
};

export interface Attempt {
  sessionId: string;
  questionId: string;
  itemId: string;
  part: Part;
  correct: boolean;
  chosen: number; // -1 = pas de réponse
  timeMs: number;
  date: string; // ISO
  mode: SessionMode;
}

export interface Tally {
  correct: number;
  total: number;
}

export interface SessionRecord {
  id: string;
  mode: SessionMode;
  label: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  questionIds: string[];
  correct: number;
  total: number;
  listening: Tally;
  reading: Tally;
  byPart: Partial<Record<Part, Tally>>;
  estimate?: { listening?: number; reading?: number; total?: number };
}

export interface VocabCard extends SrsCard {
  id: string;
  en: string;
  fr: string;
  note?: string;
  source?: string;
}

export interface ExternalScore {
  id: string;
  date: string;
  source: string;
  listening?: number;
  reading?: number;
  total: number;
  note?: string;
}

export type DeadlineKind = 'toeic' | 'dossier' | 'psy1' | 'psy2' | 'autre';

export interface Deadline {
  id: string;
  label: string;
  date: string; // AAAA-MM-JJ, vide si inconnue
  endDate?: string;
  note?: string;
  kind: DeadlineKind;
}

export type ScoreUnit = '%' | 'points' | 'percentile';

export interface PilotestCategory {
  id: string;
  name: string;
  unit: ScoreUnit;
  maxPoints?: number; // pour ramener des points en %
  archived?: boolean;
  epreuve?: Epreuve; // épreuve concernée (planning) ; absent = Psy 1
}

export type Epreuve = 'psy1' | 'psy2' | 'les-deux';
export const EPREUVE_LABELS: Record<Epreuve, string> = { psy1: 'Psy 1', psy2: 'Psy 2', 'les-deux': 'Psy 1 et Psy 2' };

export interface PilotestSession {
  id: string;
  date: string;
  categoryId: string;
  testName?: string;
  score: number;
  unit: ScoreUnit;
  maxScore?: number;
  durationMin?: number;
  difficulty?: string;
  feeling?: number; // 1 à 5
  comment?: string;
}

export interface Settings {
  toeicTarget: number;
  deadlines: Deadline[];
  voices: Record<string, string>; // "W-US" -> voiceURI
  speechRate: number;
  lastExport?: string;
}

export interface ActiveSession {
  id: string;
  mode: SessionMode;
  label: string;
  itemIds: string[];
  /** Révision : seules ces questions sont posées. */
  questionFilter?: string[];
  answers: Record<string, number>;
  itemTimeMs: Record<string, number>;
  index: number;
  startedAt: number;
  phase: 'listening' | 'reading';
  readingMinutes?: number; // temps imparti pour le Reading (mini-test / examen)
  readingDeadline?: number; // horodatage de fin du Reading
  immediateFeedback: boolean;
}

export interface DataState {
  schema: number;
  settings: Settings;
  attempts: Attempt[];
  sessions: SessionRecord[];
  srs: Record<string, SrsCard>;
  vocab: Record<string, VocabCard>;
  externalScores: ExternalScore[];
  pilotest: { categories: PilotestCategory[]; sessions: PilotestSession[] };
  activeSession: ActiveSession | null;
  planning: PlanningData;
  oral: OralData;
  /** Données personnelles importées (fichier profil) : pistes d'entretien par question. */
  profile: UserProfile;
}

export interface UserProfile {
  pistes: Record<string, string>;
}

interface Actions {
  startSession: (s: Omit<ActiveSession, 'answers' | 'itemTimeMs' | 'index' | 'startedAt' | 'phase' | 'id'>) => void;
  patchSession: (p: Partial<ActiveSession>) => void;
  answer: (questionId: string, choice: number) => void;
  addItemTime: (itemId: string, ms: number) => void;
  finishSession: () => string | null;
  abandonSession: () => void;
  deleteSession: (id: string) => void;
  addVocab: (en: string, fr: string, note?: string, source?: string) => void;
  updateVocab: (id: string, p: Partial<VocabCard>) => void;
  deleteVocab: (id: string) => void;
  reviewVocab: (id: string, known: boolean) => void;
  removeSrsCard: (questionId: string) => void;
  addExternalScore: (s: Omit<ExternalScore, 'id'>) => void;
  deleteExternalScore: (id: string) => void;
  updateSettings: (p: Partial<Settings>) => void;
  setDeadlines: (d: Deadline[]) => void;
  setPilotestCategories: (c: PilotestCategory[]) => void;
  addPilotestSession: (s: Omit<PilotestSession, 'id'>) => void;
  updatePilotestSession: (id: string, s: Omit<PilotestSession, 'id'>) => void;
  deletePilotestSession: (id: string) => void;
  importPilotestSessions: (list: Omit<PilotestSession, 'id'>[]) => void;
  updatePlanningSettings: (p: Partial<PlanningSettings>) => void;
  setCalendar: (c: ImportedCalendar | null) => void;
  setRemindersUntil: (d: string) => void;
  resetToday: () => void;
  setExceptions: (e: PlanException[]) => void;
  setPersonalTasks: (t: PersonalTask[]) => void;
  setPlanDay: (d: PlanDay, carriedIds?: { date: string; ids: string[] }[]) => void;
  patchPlanTask: (date: string, taskId: string, p: Partial<PlanTask>) => void;
  addOralSession: (s: Omit<OralSession, 'id'>) => void;
  deleteOralSession: (id: string) => void;
  updateInterview: (qid: string, p: Partial<InterviewEntry>) => void;
  markBulletinsUsed: (ids: string[]) => void;
  updateOralSettings: (p: Partial<Pick<OralData, 'prepMinutes' | 'talkMinutes' | 'maxListens'>>) => void;
  replaceAll: (d: DataState) => void;
  markExported: () => void;
}

// ---------- Valeurs par défaut (notice 2027, toutes modifiables dans Paramètres) ----------

export const NOTICE_URL = 'https://concours.enac.fr/concours/c13649/N_fr_EPLUP27WEB.pdf';

const PSY2_NOTE = '14 ou 15 juin : mettez la date exacte dès réception de la convocation. Oral d’anglais noté, < 10/20 éliminatoire.';

export function defaultDeadlines(): Deadline[] {
  return [
    { id: 'toeic', kind: 'toeic', label: 'TOEIC Listening & Reading', date: '', note: 'Date de votre session à compléter.' },
    { id: 'depot-perso', kind: 'dossier', label: 'Dépôt du dossier (objectif perso)', date: '', note: 'Marge avant la date limite : date à choisir.' },
    { id: 'limite', kind: 'dossier', label: 'Date limite d’inscription et de dépôt', date: '2027-01-28', note: 'Site concours.enac.fr coupé de 20 h à 8 h 30.' },
    { id: 'preselection', kind: 'dossier', label: 'Résultat de la présélection sur dossier', date: '', note: 'Date à compléter.' },
    { id: 'psy1', kind: 'psy1', label: 'Psy 1 : tests psychotechniques et psychomoteurs', date: '2027-05-19', endDate: '2027-05-21', note: 'Éliminatoires.' },
    { id: 'psy2', kind: 'psy2', label: 'Psy 2 : tests psychologiques + oral d’anglais', date: '2027-06-14', endDate: '2027-06-15', note: PSY2_NOTE },
    { id: 'medicale', kind: 'autre', label: 'Visite médicale classe 1', date: '', note: 'Fin juin / début juillet 2027 : date précise à compléter.' },
  ];
}

export function defaultPilotestCategories(): PilotestCategory[] {
  // Exemples : à adapter aux tests Pilotest réellement utilisés.
  return [
    { id: 'calcul', name: 'Calcul mental', unit: '%', epreuve: 'psy1' },
    { id: 'logique', name: 'Raisonnement logique', unit: '%', epreuve: 'psy1' },
    { id: 'spatial', name: 'Orientation spatiale', unit: '%', epreuve: 'psy1' },
    { id: 'memoire', name: 'Mémoire', unit: '%', epreuve: 'psy1' },
    { id: 'attention', name: 'Attention et multitâche', unit: '%', epreuve: 'psy1' },
    { id: 'psychomoteur', name: 'Coordination psychomotrice', unit: '%', epreuve: 'psy1' },
  ];
}

export function initialData(): DataState {
  return {
    schema: SCHEMA,
    settings: { toeicTarget: 900, deadlines: defaultDeadlines(), voices: {}, speechRate: 1 },
    attempts: [],
    sessions: [],
    srs: {},
    vocab: {},
    externalScores: [],
    pilotest: { categories: defaultPilotestCategories(), sessions: [] },
    activeSession: null,
    planning: defaultPlanning(),
    oral: defaultOral(),
    profile: { pistes: {} },
  };
}

export const SCHEMA = 4;

/**
 * Complète des données anciennes ou partielles (sauvegarde, version précédente de l'appli).
 * Schéma 1 → 2 : ajout du planning et de l'oral.
 * Schéma 3 → 4 : réglages du planning renommés (workEnd, commuteWork), liste des réglages confirmés,
 * profil personnel séparé du code.
 */
export function normalizeData(d: Partial<DataState>): DataState {
  const base = initialData();
  const old = (d.schema ?? 1) < 2;
  const settings = { ...base.settings, ...(d.settings ?? {}) };
  if (old) {
    settings.deadlines = settings.deadlines.map((x) =>
      x.kind === 'psy2' && x.date === '2027-06-14' && !x.endDate
          ? { ...x, endDate: '2027-06-15', note: PSY2_NOTE }
          : x,
    );
  }
  const defaultIds = new Set(base.pilotest.categories.map((c) => c.id));
  const categories = (d.pilotest?.categories ?? base.pilotest.categories).map((c) =>
    old && !c.epreuve && defaultIds.has(c.id) ? { ...c, epreuve: 'psy1' as const } : c,
  );
  const pl = d.planning;
  // Seuls les réglages connus sont gardés (les anciens noms disparaissent ; le fichier profil les remet).
  const known = Object.keys(base.planning.settings);
  const legacy = Object.fromEntries(Object.entries(pl?.settings ?? {}).filter(([k]) => known.includes(k))) as Record<string, unknown>;
  if ((d.schema ?? 1) < 4 && pl?.settings) {
    // Avant le schéma 4, les réglages hors « proposé » venaient des réponses de l'utilisateur.
    legacy.confirmed = Object.keys(pl.settings).filter(
      (k) => known.includes(k) && !(LEGACY_PROPOSED as string[]).includes(k) && !['reviewed', 'confirmed'].includes(k),
    );
  }
  const planningSettings = { ...base.planning.settings, ...legacy } as PlanningSettings;
  const exceptions = pl?.exceptions ?? base.planning.exceptions;
  return {
    ...base,
    ...d,
    schema: SCHEMA,
    settings,
    pilotest: { categories, sessions: d.pilotest?.sessions ?? [] },
    planning: {
      ...base.planning,
      ...(pl ?? {}),
      settings: planningSettings,
      exceptions,
    },
    oral: { ...base.oral, ...(d.oral ?? {}) },
    profile: { ...base.profile, ...(d.profile ?? {}) },
  } as DataState;
}

// ---------- Stockage IndexedDB ----------

const idbStorage: StateStorage = {
  getItem: async (name) => (await get<string>(name)) ?? null,
  setItem: async (name, value) => set(name, value),
  removeItem: async (name) => del(name),
};

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const vocabId = (en: string) => en.trim().toLowerCase().replace(/\s+/g, ' ');

const emptyTally = (): Tally => ({ correct: 0, total: 0 });

/** Questions effectivement posées dans une session. */
export function sessionQuestionIds(s: Pick<ActiveSession, 'itemIds' | 'questionFilter'>): string[] {
  const ids: string[] = [];
  for (const itemId of s.itemIds) {
    const it = ITEM_BY_ID.get(itemId);
    if (!it) continue;
    for (const q of it.questions) if (!s.questionFilter || s.questionFilter.includes(q.id)) ids.push(q.id);
  }
  return ids;
}

export const useStore = create<DataState & Actions>()(
  persist(
    (setState, getState) => ({
      ...initialData(),

      startSession: (s) =>
        setState({
          activeSession: {
            ...s,
            id: uid(),
            answers: {},
            itemTimeMs: {},
            index: 0,
            startedAt: Date.now(),
            phase: s.itemIds.some((id) => isListening(ITEM_BY_ID.get(id)!.part)) ? 'listening' : 'reading',
            readingDeadline:
              s.readingMinutes && !s.itemIds.some((id) => isListening(ITEM_BY_ID.get(id)!.part))
                ? Date.now() + s.readingMinutes * 60000
                : undefined,
          },
        }),

      patchSession: (p) => {
        const a = getState().activeSession;
        if (a) setState({ activeSession: { ...a, ...p } });
      },

      answer: (questionId, choice) => {
        const a = getState().activeSession;
        if (a) setState({ activeSession: { ...a, answers: { ...a.answers, [questionId]: choice } } });
      },

      addItemTime: (itemId, ms) => {
        const a = getState().activeSession;
        if (a && ms > 0)
          setState({ activeSession: { ...a, itemTimeMs: { ...a.itemTimeMs, [itemId]: (a.itemTimeMs[itemId] ?? 0) + ms } } });
      },

      finishSession: () => {
        const st = getState();
        const a = st.activeSession;
        if (!a) return null;
        const now = new Date();
        const nowIso = now.toISOString();
        const today = todayStr();
        const strict = a.mode === 'mini' || a.mode === 'examen'; // les questions sans réponse comptent comme fausses
        const qids = sessionQuestionIds(a);
        const asked = qids.filter((q) => strict || a.answers[q] !== undefined);

        const attempts: Attempt[] = [];
        const srs = { ...st.srs };
        const vocab = { ...st.vocab };
        const byPart: Partial<Record<Part, Tally>> = {};
        const listening = emptyTally();
        const reading = emptyTally();

        // temps par question = temps passé sur l'élément / nombre de questions posées de cet élément
        const perItemCount: Record<string, number> = {};
        for (const q of asked) {
          const itemId = QUESTION_BY_ID.get(q)!.item.id;
          perItemCount[itemId] = (perItemCount[itemId] ?? 0) + 1;
        }

        for (const qid of asked) {
          const { q, item } = QUESTION_BY_ID.get(qid)!;
          const chosen = a.answers[qid] ?? -1;
          const correct = chosen === q.answer;
          attempts.push({
            sessionId: a.id, questionId: qid, itemId: item.id, part: item.part, correct, chosen,
            timeMs: Math.round((a.itemTimeMs[item.id] ?? 0) / (perItemCount[item.id] || 1)),
            date: nowIso, mode: a.mode,
          });
          const t = (byPart[item.part] ??= emptyTally());
          t.total++;
          const sec = isListening(item.part) ? listening : reading;
          sec.total++;
          if (correct) {
            t.correct++;
            sec.correct++;
            if (a.mode === 'revision' && srs[qid]) srs[qid] = passCard(srs[qid], today);
          } else {
            srs[qid] = failCard(srs[qid], today);
            for (const v of item.vocab ?? []) {
              const id = vocabId(v.en);
              if (!vocab[id]) vocab[id] = { id, en: v.en, fr: v.fr, box: 0, due: today, lapses: 0, addedAt: today, source: item.id };
            }
          }
        }

        let estimate: SessionRecord['estimate'];
        if (strict) {
          const L = estimateSection('L', listening.correct, listening.total);
          const R = estimateSection('R', reading.correct, reading.total);
          estimate = { listening: L, reading: R, total: L !== undefined && R !== undefined ? L + R : undefined };
        }

        const record: SessionRecord = {
          id: a.id, mode: a.mode, label: a.label,
          startedAt: new Date(a.startedAt).toISOString(), finishedAt: nowIso,
          durationMs: now.getTime() - a.startedAt,
          questionIds: asked,
          correct: listening.correct + reading.correct, total: asked.length,
          listening, reading, byPart, estimate,
        };
        setState({
          attempts: [...st.attempts, ...attempts],
          sessions: asked.length ? [...st.sessions, record] : st.sessions,
          srs, vocab, activeSession: null,
        });
        return asked.length ? a.id : null;
      },

      abandonSession: () => setState({ activeSession: null }),

      deleteSession: (id) =>
        setState((s) => ({ sessions: s.sessions.filter((x) => x.id !== id), attempts: s.attempts.filter((x) => x.sessionId !== id) })),

      addVocab: (en, fr, note, source) => {
        const id = vocabId(en);
        if (!id) return;
        const today = todayStr();
        setState((s) => ({ vocab: { ...s.vocab, [id]: { ...(s.vocab[id] ?? { box: 0, due: today, lapses: 0, addedAt: today }), id, en: en.trim(), fr: fr.trim(), note, source } } }));
      },
      updateVocab: (id, p) => setState((s) => (s.vocab[id] ? { vocab: { ...s.vocab, [id]: { ...s.vocab[id], ...p } } } : {})),
      deleteVocab: (id) =>
        setState((s) => {
          const v = { ...s.vocab };
          delete v[id];
          return { vocab: v };
        }),
      reviewVocab: (id, known) =>
        setState((s) => {
          const c = s.vocab[id];
          if (!c) return {};
          const today = todayStr();
          const next = known ? passCard(c, today) : { ...failCard(c, today), due: addDays(today, 1) };
          return { vocab: { ...s.vocab, [id]: { ...c, ...next } } };
        }),
      removeSrsCard: (qid) =>
        setState((s) => {
          const c = { ...s.srs };
          delete c[qid];
          return { srs: c };
        }),

      addExternalScore: (x) => setState((s) => ({ externalScores: [...s.externalScores, { ...x, id: uid() }] })),
      deleteExternalScore: (id) => setState((s) => ({ externalScores: s.externalScores.filter((x) => x.id !== id) })),

      updateSettings: (p) => setState((s) => ({ settings: { ...s.settings, ...p } })),
      setDeadlines: (d) => setState((s) => ({ settings: { ...s.settings, deadlines: d } })),

      setPilotestCategories: (c) => setState((s) => ({ pilotest: { ...s.pilotest, categories: c } })),
      addPilotestSession: (x) => setState((s) => ({ pilotest: { ...s.pilotest, sessions: [...s.pilotest.sessions, { ...x, id: uid() }] } })),
      updatePilotestSession: (id, x) =>
        setState((s) => ({ pilotest: { ...s.pilotest, sessions: s.pilotest.sessions.map((p) => (p.id === id ? { ...x, id } : p)) } })),
      deletePilotestSession: (id) => setState((s) => ({ pilotest: { ...s.pilotest, sessions: s.pilotest.sessions.filter((p) => p.id !== id) } })),
      importPilotestSessions: (list) =>
        setState((s) => ({ pilotest: { ...s.pilotest, sessions: [...s.pilotest.sessions, ...list.map((x) => ({ ...x, id: uid() }))] } })),

      updatePlanningSettings: (p) =>
        setState((s) => {
          const keys = Object.keys(p).filter((k) => k !== 'reviewed' && k !== 'confirmed');
          const confirmed = [...new Set([...s.planning.settings.confirmed, ...keys])];
          return { planning: { ...s.planning, settings: { ...s.planning.settings, ...p, confirmed } } };
        }),
      setCalendar: (c) => setState((s) => ({ planning: { ...s.planning, calendar: c } })),
      resetToday: () => setState((s) => ({ planning: resetUntouchedToday(s.planning, todayStr()) })),
      setRemindersUntil: (d) => setState((s) => ({ planning: { ...s.planning, remindersUntil: d } })),
      setExceptions: (e) => setState((s) => ({ planning: { ...s.planning, exceptions: e } })),
      setPersonalTasks: (t) => setState((s) => ({ planning: { ...s.planning, personalTasks: t } })),
      setPlanDay: (day, carriedIds = []) =>
        setState((s) => {
          const days = { ...s.planning.days, [day.date]: day };
          for (const c of carriedIds) {
            const d = days[c.date];
            if (d) days[c.date] = { ...d, tasks: d.tasks.map((t) => (c.ids.includes(t.id) ? { ...t, carried: true } : t)) };
          }
          return { planning: { ...s.planning, days } };
        }),
      patchPlanTask: (date, taskId, p) =>
        setState((s) => {
          const d = s.planning.days[date];
          if (!d) return {};
          const task = d.tasks.find((t) => t.id === taskId);
          const days = { ...s.planning.days, [date]: { ...d, tasks: d.tasks.map((t) => (t.id === taskId ? { ...t, ...p } : t)) } };
          let personalTasks = s.planning.personalTasks;
          if (task?.personalId && p.done !== undefined) {
            personalTasks = personalTasks.map((x) => (x.id === task.personalId ? { ...x, done: p.done, doneAt: p.done ? todayStr() : undefined } : x));
          }
          return { planning: { ...s.planning, days, personalTasks } };
        }),

      addOralSession: (x) => setState((s) => ({ oral: { ...s.oral, sessions: [...s.oral.sessions, { ...x, id: uid() }] } })),
      deleteOralSession: (id) => setState((s) => ({ oral: { ...s.oral, sessions: s.oral.sessions.filter((x) => x.id !== id) } })),
      updateInterview: (qid, p) =>
        setState((s) => ({
          oral: { ...s.oral, interview: { ...s.oral.interview, [qid]: { ...(s.oral.interview[qid] ?? { notes: '', status: 'a-preparer' }), ...p } } },
        })),
      markBulletinsUsed: (ids) =>
        setState((s) => {
          const u = { ...s.oral.bulletinUses };
          for (const id of ids) u[id] = (u[id] ?? 0) + 1;
          return { oral: { ...s.oral, bulletinUses: u } };
        }),
      updateOralSettings: (p) => setState((s) => ({ oral: { ...s.oral, ...p } })),

      replaceAll: (d) => setState(normalizeData(d)),
      markExported: () => setState((s) => ({ settings: { ...s.settings, lastExport: new Date().toISOString() } })),
    }),
    {
      name: 'prepa-enac-donnees',
      storage: createJSONStorage(() => idbStorage),
      version: SCHEMA,
      migrate: (persisted) => normalizeData(persisted as Partial<DataState>),
      merge: (persisted, current) => ({ ...current, ...normalizeData((persisted ?? {}) as Partial<DataState>) }),
      partialize: (s): DataState => pickData(s),
    },
  ),
);

export function pickData(s: DataState): DataState {
  return {
    schema: s.schema, settings: s.settings, attempts: s.attempts, sessions: s.sessions, srs: s.srs,
    vocab: s.vocab, externalScores: s.externalScores, pilotest: s.pilotest, activeSession: s.activeSession,
    planning: s.planning, oral: s.oral, profile: s.profile,
  };
}

export function toeicDeadline(settings: Settings): Deadline | undefined {
  return settings.deadlines.find((d) => d.kind === 'toeic');
}
