// Fichier « profil » : les informations personnelles (horaires, congés, dossier, pistes d'entretien)
// vivent dans un fichier JSON que l'utilisateur importe (Paramètres), jamais dans le code publié.
import type { PersonalTask, PlanException, PlanningSettings } from './planTypes';
import { normalizeData, type DataState, type Deadline } from './store';

export interface ProfileFile {
  app: 'prepa-enac';
  format: 'profil';
  version: 1;
  profil: {
    toeicTarget?: number;
    /** Échéances à compléter, repérées par leur id (toeic, depot-perso…). */
    deadlines?: Partial<Deadline>[];
    /** Réglages du planning : marqués comme confirmés. */
    planningSettings?: Partial<PlanningSettings>;
    exceptions?: PlanException[];
    personalTasks?: PersonalTask[];
    /** Pistes d'entretien Psy 2, par id de question. */
    pistes?: Record<string, string>;
  };
}

export function parseProfile(text: string): ProfileFile['profil'] {
  let d: unknown;
  try {
    d = JSON.parse(text);
  } catch {
    throw new Error('Ce fichier n’est pas un fichier JSON valide.');
  }
  const f = d as Partial<ProfileFile>;
  if (!f || f.app !== 'prepa-enac' || f.format !== 'profil' || typeof f.profil !== 'object' || !f.profil)
    throw new Error('Ce fichier n’est pas un profil Prépa ENAC (pour une sauvegarde complète, utilisez « Importer une sauvegarde »).');
  return f.profil;
}

const byId = <T extends { id: string }>(cur: T[], add: T[] = []): T[] => {
  const ids = new Set(cur.map((x) => x.id));
  return [...cur, ...add.filter((x) => x && typeof x.id === 'string' && !ids.has(x.id))];
};

/** Complète les données avec le profil, sans rien effacer (sessions, scores, cases cochées gardés). */
export function applyProfile(data: DataState, p: ProfileFile['profil']): DataState {
  const deadlines = data.settings.deadlines.map((x) => {
    const patch = p.deadlines?.find((y) => y.id === x.id);
    return patch ? { ...x, ...patch, id: x.id, kind: x.kind } : x;
  });
  const extra = (p.deadlines ?? []).filter((y) => y.id && y.kind && y.label && !deadlines.some((x) => x.id === y.id)) as Deadline[];
  const ps = { ...(p.planningSettings ?? {}) };
  delete ps.confirmed;
  delete ps.reviewed;
  const settings = data.planning.settings;
  return normalizeData({
    ...data,
    settings: { ...data.settings, toeicTarget: p.toeicTarget ?? data.settings.toeicTarget, deadlines: [...deadlines, ...extra] },
    planning: {
      ...data.planning,
      settings: { ...settings, ...ps, confirmed: [...new Set([...settings.confirmed, ...Object.keys(ps)])] },
      exceptions: byId(data.planning.exceptions, p.exceptions),
      personalTasks: byId(data.planning.personalTasks, p.personalTasks),
    },
    profile: { ...data.profile, pistes: { ...data.profile.pistes, ...(p.pistes ?? {}) } },
  });
}
