// Types et valeurs par défaut du module 2 (planning) et du module oral.
// Aucune donnée personnelle ici : les valeurs propres à l'utilisateur viennent de ses réglages
// ou d'un fichier profil importé (Paramètres), jamais du code.

export type DayKind = 'iut' | 'entreprise';

/** Un jour du calendrier importé (.ics), réduit à l'essentiel : type et horaires de cours. */
export interface CalendarDay {
  kind: DayKind;
  start?: string; // HH:MM, premier cours (jours IUT)
  end?: string; // HH:MM, fin du dernier cours (jours IUT)
}

export interface ImportedCalendar {
  fileName: string;
  importedAt: string;
  from: string; // premier jour couvert
  to: string; // dernier jour couvert
  eventCount: number;
  days: Record<string, CalendarDay>;
}

export type ExceptionMode = 'libre' | 'leger' | 'aucun';

export const EXCEPTION_MODES: Record<ExceptionMode, string> = {
  libre: 'Journée libre (séance longue le matin)',
  leger: 'Révision légère (30 min)',
  aucun: 'Rien de prévu (absent, repos)',
};

export interface PlanException {
  id: string;
  from: string;
  to: string;
  label: string;
  mode: ExceptionMode;
}

export interface PersonalTask {
  id: string;
  title: string;
  minutes: number;
  due?: string; // à faire avant cette date (incluse)
  done?: boolean;
  doneAt?: string;
}

export type TaskKind = 'toeic' | 'pilotest' | 'oral' | 'entretien' | 'dossier' | 'course';

export const TASK_KIND_LABELS: Record<TaskKind, string> = {
  toeic: 'TOEIC',
  pilotest: 'Psy 1 · Pilotest',
  oral: 'Oral d’anglais',
  entretien: 'Psy 2 · Entretien',
  dossier: 'Dossier',
  course: 'Course à pied',
};

export interface PlanTask {
  id: string;
  kind: TaskKind;
  title: string;
  detail?: string;
  minutes: number;
  route?: string;
  time?: string; // heure indicative
  done?: boolean;
  skipped?: boolean;
  carriedFrom?: string; // date d'origine si la tâche a été reportée
  carried?: boolean; // déjà reportée à un jour suivant
  personalId?: string;
}

export interface PlanDay {
  date: string;
  tasks: PlanTask[];
  generatedAt: string;
}

export interface PlanningSettings {
  reviewed: boolean; // l'utilisateur a vérifié toutes les valeurs proposées
  confirmed: string[]; // réglages saisis ou importés (non signalés « proposé »)
  companyName: string; // nom affiché pour les journées en entreprise
  workEnd: string; // fin de journée en entreprise
  commuteWork: number;
  commuteIut: number;
  pauseAfter: number; // minutes entre l'arrivée et le début du créneau
  eveningStart: string; // début des révisions le soir (course et dîner avant) ; '' = dès le retour
  eveningEnd: string; // heure limite de fin des révisions le soir
  dinner: number; // minutes réservées au dîner
  weekdayMinutes: number; // durée maximale de révision en semaine
  saturdayMinutes: number;
  saturdayStart: string;
  restDays: number[]; // 0 = dimanche … 6 = samedi
  runsPerWeek: number;
  runMinutes: number;
  runRecovery: number; // douche, retour au calme
  runDays: number[]; // jours imposés ; vide = choix automatique
  blankDays: 'entreprise' | 'libre'; // jours de semaine sans événement dans le calendrier
  entrepriseKeyword: string; // titre des événements « entreprise » dans le .ics
  typicalWeek: Record<string, DayKind | 'libre'>; // hors calendrier importé, '1' = lundi
  typicalIutEnd: string;
}


export interface PlanningData {
  settings: PlanningSettings;
  calendar: ImportedCalendar | null;
  exceptions: PlanException[];
  personalTasks: PersonalTask[];
  days: Record<string, PlanDay>;
  remindersUntil?: string; // dernier jour couvert par le dernier fichier de rappels
}

export function defaultPlanningSettings(): PlanningSettings {
  // Valeurs de départ neutres : chacune est signalée « ◆ proposé » tant qu'elle n'est pas
  // confirmée (saisie dans les réglages ou importée avec un fichier profil).
  return {
    reviewed: false,
    confirmed: [],
    companyName: 'Entreprise',
    workEnd: '17:00',
    commuteWork: 30,
    commuteIut: 30,
    pauseAfter: 20,
    eveningStart: '',
    eveningEnd: '21:30',
    dinner: 45,
    weekdayMinutes: 90,
    saturdayMinutes: 180,
    saturdayStart: '09:00',
    restDays: [0],
    runsPerWeek: 0,
    runMinutes: 40,
    runRecovery: 15,
    runDays: [],
    blankDays: 'entreprise',
    entrepriseKeyword: 'Entreprise',
    typicalWeek: { '1': 'entreprise', '2': 'entreprise', '3': 'entreprise', '4': 'entreprise', '5': 'entreprise' },
    typicalIutEnd: '17:45',
  };
}

/** Réglages déjà vérifiés avant le schéma 4 (les autres étaient signalés « proposé »). */
export const LEGACY_PROPOSED: (keyof PlanningSettings)[] = ['pauseAfter', 'dinner', 'saturdayStart', 'runRecovery'];

export function defaultPlanning(): PlanningData {
  return {
    settings: defaultPlanningSettings(),
    calendar: null,
    exceptions: [],
    personalTasks: [],
    days: {},
  };
}

// ---------- Oral d'anglais et entretien Psy 2 ----------

export type OralType = 'simulation' | 'express' | 'externe';

export const ORAL_TYPE_LABELS: Record<OralType, string> = {
  simulation: 'Simulation complète',
  express: 'Résumé express',
  externe: 'Séance externe (podcast…)',
};

export interface OralGrades {
  fluidite: number;
  vocabulaire: number;
  grammaire: number;
  prononciation: number;
  structure: number;
}

export const GRADE_LABELS: Record<keyof OralGrades, string> = {
  fluidite: 'Fluidité',
  vocabulaire: 'Vocabulaire',
  grammaire: 'Grammaire',
  prononciation: 'Prononciation',
  structure: 'Structure du résumé',
};

export interface OralSession {
  id: string;
  date: string;
  type: OralType;
  bulletinIds: string[];
  covered: number; // points clés restitués
  total: number;
  grades?: OralGrades;
  minutes: number;
  source?: string;
  note?: string;
}

export type InterviewStatus = 'a-preparer' | 'en-cours' | 'pret';

export const INTERVIEW_STATUS_LABELS: Record<InterviewStatus, string> = {
  'a-preparer': 'À préparer',
  'en-cours': 'En cours',
  pret: 'Prêt',
};

export interface InterviewEntry {
  notes: string;
  status: InterviewStatus;
  practiced?: number;
  lastPractice?: string;
}

export interface OralData {
  sessions: OralSession[];
  interview: Record<string, InterviewEntry>;
  bulletinUses: Record<string, number>;
  prepMinutes: number; // notice : 20 min de préparation
  talkMinutes: number; // notice : 15 min de passage au plus
  maxListens: number; // 0 = illimité (non précisé)
}

export function defaultOral(): OralData {
  return { sessions: [], interview: {}, bulletinUses: {}, prepMinutes: 20, talkMinutes: 15, maxListens: 0 };
}
