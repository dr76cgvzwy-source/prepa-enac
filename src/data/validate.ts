import type { Item } from './types';

const VOICE_RE = /^[MW]\d?-(US|GB|AU|CA)$/;

/** Vérifie un élément de la banque. Renvoie la liste des problèmes (vide si tout va bien). */
export function validateItem(raw: unknown): string[] {
  const errs: string[] = [];
  const it = raw as Partial<Item>;
  const where = `« ${it?.id ?? '(sans id)'} »`;
  if (!it || typeof it !== 'object') return ['élément qui n’est pas un objet'];
  if (!it.id || typeof it.id !== 'string') errs.push(`${where} : id manquant`);
  if (![1, 2, 3, 4, 5, 6, 7].includes(it.part as number)) errs.push(`${where} : part doit valoir 1 à 7`);
  if (![1, 2, 3].includes(it.difficulty as number)) errs.push(`${where} : difficulty doit valoir 1, 2 ou 3`);
  if (!it.theme) errs.push(`${where} : theme manquant`);
  if (!Array.isArray(it.questions) || it.questions.length === 0) {
    errs.push(`${where} : aucune question`);
    return errs;
  }
  const nbOptions = it.part === 2 ? 3 : 4;
  for (const q of it.questions) {
    const qw = `${where} question « ${q?.id ?? '?'} »`;
    if (!q.id) errs.push(`${qw} : id manquant`);
    if (!Array.isArray(q.options) || q.options.length !== nbOptions)
      errs.push(`${qw} : il faut ${nbOptions} options`);
    if (typeof q.answer !== 'number' || q.answer < 0 || q.answer >= (q.options?.length ?? 0))
      errs.push(`${qw} : answer hors limites`);
    if (!q.explanation) errs.push(`${qw} : explication manquante`);
  }
  switch (it.part) {
    case 1:
      if (!it.scene) errs.push(`${where} : scene (description de la photo) manquante`);
      if (it.questions.length !== 1) errs.push(`${where} : une seule question en partie 1`);
      break;
    case 2:
      if (it.questions.length !== 1) errs.push(`${where} : une seule question en partie 2`);
      if (!it.questions[0]?.prompt) errs.push(`${where} : prompt (question entendue) manquant`);
      break;
    case 3:
    case 4:
      if (!Array.isArray(it.audio) || it.audio.length === 0) errs.push(`${where} : audio manquant`);
      it.audio?.forEach((l, i) => {
        if (!VOICE_RE.test(l.v)) errs.push(`${where} : voix « ${l.v} » invalide (ligne ${i + 1})`);
        if (!l.t) errs.push(`${where} : texte vide (ligne ${i + 1})`);
      });
      break;
    case 5:
      if (it.questions.length !== 1) errs.push(`${where} : une seule question en partie 5`);
      if (!it.questions[0]?.prompt?.includes('___')) errs.push(`${where} : la phrase doit contenir ___`);
      break;
    case 6: {
      const text = it.passages?.[0]?.text ?? '';
      if (!text) errs.push(`${where} : texte manquant`);
      it.questions.forEach((_, i) => {
        if (!text.includes(`{{${i + 1}}}`)) errs.push(`${where} : blanc {{${i + 1}}} absent du texte`);
      });
      break;
    }
    case 7:
      if (!it.passages?.length) errs.push(`${where} : documents manquants`);
      if (it.set && !['simple', 'double', 'triple'].includes(it.set)) errs.push(`${where} : set invalide`);
      break;
  }
  for (const v of it.voices ?? []) if (!VOICE_RE.test(v)) errs.push(`${where} : voix « ${v} » invalide`);
  return errs;
}

export interface BankLoadResult {
  items: Item[];
  errors: string[];
}

/** Assemble et vérifie le contenu de plusieurs fichiers JSON. */
export function buildBank(files: Record<string, unknown>): BankLoadResult {
  const items: Item[] = [];
  const errors: string[] = [];
  const itemIds = new Set<string>();
  const qIds = new Set<string>();
  for (const [file, content] of Object.entries(files)) {
    const name = file.split('/').pop();
    const list = Array.isArray(content) ? content : (content as { items?: unknown[] })?.items;
    if (!Array.isArray(list)) {
      errors.push(`${name} : le fichier doit contenir { "items": [ ... ] }`);
      continue;
    }
    for (const raw of list) {
      const errs = validateItem(raw);
      const it = raw as Item;
      if (it?.id && itemIds.has(it.id)) errs.push(`« ${it.id} » : id en double`);
      for (const q of it?.questions ?? []) if (q?.id && qIds.has(q.id)) errs.push(`question « ${q.id} » : id en double`);
      if (errs.length) {
        errors.push(...errs.map((e) => `${name} : ${e}`));
        continue;
      }
      itemIds.add(it.id);
      it.questions.forEach((q) => qIds.add(q.id));
      if (it.part === 7 && !it.set) it.set = it.passages!.length >= 3 ? 'triple' : it.passages!.length === 2 ? 'double' : 'simple';
      items.push(it);
    }
  }
  return { items, errors };
}
