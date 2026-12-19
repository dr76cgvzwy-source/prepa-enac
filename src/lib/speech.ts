// Synthèse vocale du navigateur (Web Speech API) pour le Listening.
// Les voix disponibles dépendent du système (Windows, macOS, Android...) et du navigateur.
import type { Item, VoiceCode } from '../data/types';
import { LETTERS } from '../data/types';

export type Accent = 'US' | 'GB' | 'AU' | 'CA';
export const ACCENTS: Accent[] = ['US', 'GB', 'AU', 'CA'];
export const ACCENT_LABELS: Record<Accent, string> = { US: 'Américain', GB: 'Britannique', AU: 'Australien', CA: 'Canadien' };

export const speechSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

let voicesCache: SpeechSynthesisVoice[] = [];

/** Charge la liste des voix (elle arrive parfois avec un peu de retard). */
export function loadVoices(timeoutMs = 2000): Promise<SpeechSynthesisVoice[]> {
  if (!speechSupported()) return Promise.resolve([]);
  const now = window.speechSynthesis.getVoices();
  if (now.length) return Promise.resolve((voicesCache = now));
  return new Promise((resolve) => {
    const done = () => {
      voicesCache = window.speechSynthesis.getVoices();
      resolve(voicesCache);
    };
    window.speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, timeoutMs);
  });
}

const normLang = (l: string) => l.replace('_', '-').toLowerCase();

export function englishVoices(): SpeechSynthesisVoice[] {
  return voicesCache.filter((v) => normLang(v.lang).startsWith('en'));
}

export function accentOf(v: SpeechSynthesisVoice): Accent | null {
  const l = normLang(v.lang);
  if (l === 'en-us') return 'US';
  if (l === 'en-gb') return 'GB';
  if (l === 'en-au') return 'AU';
  if (l === 'en-ca') return 'CA';
  return null;
}

const FEMALE = ['female', 'woman', 'samantha', 'victoria', 'karen', 'moira', 'tessa', 'fiona', 'serena', 'kate', 'susan', 'zira', 'hazel', 'libby', 'sonia', 'natasha', 'aria', 'jenny', 'michelle', 'catherine', 'emma', 'olivia', 'amy', 'joanna', 'kendra', 'kimberly', 'salli', 'ivy', 'nicole', 'clara', 'linda', 'heather', 'sarah', 'allison', 'ava', 'zoe', 'nora', 'martha', 'shelley', 'sandy', 'flo', 'grandma', 'maisie', 'elsa', 'ruby', 'eva', 'freya', 'ana ', 'heera', 'veena'];
const MALE = ['male', ' man', 'daniel', 'alex', 'fred', 'tom', 'oliver', 'george', 'ryan', 'guy', 'david', 'mark', 'james', 'william', 'rishi', 'aaron', 'arthur', 'gordon', 'lee', 'brian', 'matthew', 'joey', 'justin', 'russell', 'eric', 'liam', 'thomas', 'reed', 'rocko', 'eddy', 'grandpa', 'ralph', 'junior', 'albert', 'christopher', 'andrew', 'roger', 'steffan', 'connor', 'william', 'ravi'];

/** Devine le genre d'une voix d'après son nom (les navigateurs ne le donnent pas). */
export function guessGender(v: SpeechSynthesisVoice): 'M' | 'W' | '?' {
  const n = ` ${v.name.toLowerCase()} `;
  if (n.includes('female')) return 'W';
  if (MALE.some((m) => n.includes(m))) return FEMALE.some((f) => n.includes(f)) ? '?' : 'M';
  if (FEMALE.some((f) => n.includes(f))) return 'W';
  if (n.includes('google us english')) return 'W';
  return '?';
}

export interface ParsedCode {
  gender: 'M' | 'W';
  rank: number; // 1, 2...
  accent: Accent;
}

export function parseCode(code: VoiceCode): ParsedCode {
  const m = /^([MW])(\d?)-(US|GB|AU|CA)$/.exec(code);
  if (!m) return { gender: 'W', rank: 1, accent: 'US' };
  return { gender: m[1] as 'M' | 'W', rank: Number(m[2] || 1), accent: m[3] as Accent };
}

/** Choisit une voix pour un code, en évitant si possible celles déjà prises dans le même extrait. */
export function resolveVoice(code: VoiceCode, prefs: Record<string, string>, taken: Set<string>): SpeechSynthesisVoice | null {
  const { gender, accent } = parseCode(code);
  const en = englishVoices();
  if (!en.length) return null;
  const pref = prefs[`${gender}-${accent}`];
  if (pref && !taken.has(pref)) {
    const v = en.find((x) => x.voiceURI === pref);
    if (v) return v;
  }
  const score = (v: SpeechSynthesisVoice) => {
    let s = 0;
    if (accentOf(v) === accent) s += 8;
    const g = guessGender(v);
    if (g === gender) s += 4;
    else if (g === '?') s += 1;
    if (taken.has(v.voiceURI)) s -= 10;
    if (v.localService) s += 1; // fonctionne hors ligne
    return s;
  };
  return [...en].sort((a, b) => score(b) - score(a))[0] ?? null;
}

// ---------- Découpage en phrases à prononcer ----------

export interface Utt {
  text: string;
  code: VoiceCode;
  pauseAfterMs: number;
}

/** Découpe un texte long en phrases (Chrome coupe parfois les énoncés trop longs). */
export function splitSentences(text: string): string[] {
  const parts = text.match(/[^.!?]+[.!?]+["”’)]*\s*|[^.!?]+$/g) ?? [text];
  const out: string[] = [];
  let buf = '';
  for (const p of parts) {
    if ((buf + p).length > 220 && buf) {
      out.push(buf.trim());
      buf = '';
    }
    buf += p;
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

/** Ce qui doit être entendu pour un élément (le texte n'est pas affiché pendant l'écoute à l'examen). */
export function buildUtterances(item: Item): Utt[] {
  const utts: Utt[] = [];
  const push = (text: string, code: VoiceCode, pauseAfterMs: number) => {
    const s = splitSentences(text);
    s.forEach((t, i) => utts.push({ text: t, code, pauseAfterMs: i === s.length - 1 ? pauseAfterMs : 150 }));
  };
  if (item.part === 1) {
    const v = item.voices?.[0] ?? 'W-US';
    item.questions[0].options.forEach((o, i) => push(`${LETTERS[i]}. ${o}`, v, 1300));
  } else if (item.part === 2) {
    const [vq, va] = [item.voices?.[0] ?? 'W-US', item.voices?.[1] ?? 'M-GB'];
    const q = item.questions[0];
    push(q.prompt ?? '', vq, 1200);
    q.options.forEach((o, i) => push(`${LETTERS[i]}. ${o}`, va, 1100));
  } else {
    for (const line of item.audio ?? []) push(line.t, line.v, 450);
  }
  return utts;
}

/** Un texte libre (journal radio, question d'examinateur) découpé en phrases pour la synthèse vocale. */
export function textUtterances(text: string, code: VoiceCode, pauseMs = 350): Utt[] {
  return splitSentences(text).map((t) => ({ text: t, code, pauseAfterMs: pauseMs }));
}

/** Durée estimée (ms) d'un texte à l'oral, pour les filets de sécurité et le mode sans voix. */
export function estimateMs(text: string, rate: number): number {
  const words = text.trim().split(/\s+/).length;
  return (words / (2.6 * rate)) * 1000;
}

// ---------- Lecteur ----------

export interface PlayHandle {
  stop: () => void;
}

export interface PlayOptions {
  rate: number;
  prefs: Record<string, string>;
  onEnd: () => void;
  onError?: (kind: 'not-allowed' | 'failed') => void;
  /** Sans voix : on attend la durée estimée, pour garder le rythme. */
  silent?: boolean;
}

export function play(utts: Utt[], opts: PlayOptions): PlayHandle {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let safety: ReturnType<typeof setTimeout> | undefined;
  const synth = speechSupported() ? window.speechSynthesis : null;
  const silent = opts.silent || !synth || englishVoices().length === 0;

  // une voix par code, différente pour chaque personne si possible ; sinon on change la hauteur
  const taken = new Set<string>();
  const voiceFor = new Map<string, SpeechSynthesisVoice | null>();
  const codes = [...new Set(utts.map((u) => u.code))];
  for (const c of codes) {
    const v = silent ? null : resolveVoice(c, opts.prefs, taken);
    if (v) taken.add(v.voiceURI);
    voiceFor.set(c, v);
  }
  const pitchFor = (code: string) => {
    const v = voiceFor.get(code);
    const sameVoice = codes.filter((c) => voiceFor.get(c)?.voiceURI === v?.voiceURI).length > 1;
    const { gender, rank } = parseCode(code);
    if (!sameVoice && (!v || guessGender(v) === gender || guessGender(v) === '?')) return 1;
    return gender === 'M' ? (rank > 1 ? 0.75 : 0.85) : rank > 1 ? 1.3 : 1.2;
  };

  if (synth) synth.cancel();

  const next = (i: number) => {
    if (stopped) return;
    if (i >= utts.length) {
      opts.onEnd();
      return;
    }
    const u = utts[i];
    const goOn = () => {
      if (stopped) return;
      clearTimeout(safety);
      timer = setTimeout(() => next(i + 1), u.pauseAfterMs);
    };
    if (silent) {
      timer = setTimeout(goOn, estimateMs(u.text, opts.rate));
      return;
    }
    const ut = new SpeechSynthesisUtterance(u.text);
    const v = voiceFor.get(u.code);
    if (v) {
      ut.voice = v;
      ut.lang = v.lang;
    } else ut.lang = 'en-US';
    ut.rate = opts.rate;
    ut.pitch = pitchFor(u.code);
    let ended = false;
    ut.onend = () => {
      if (!ended) {
        ended = true;
        goOn();
      }
    };
    ut.onerror = (e) => {
      if (ended || stopped) return;
      ended = true;
      if (e.error === 'interrupted' || e.error === 'canceled') return;
      if (e.error === 'not-allowed') {
        stopped = true;
        opts.onError?.('not-allowed');
        return;
      }
      opts.onError?.('failed');
      timer = setTimeout(goOn, estimateMs(u.text, opts.rate));
    };
    // filet de sécurité : certains navigateurs n'envoient jamais l'événement de fin
    const limit = estimateMs(u.text, opts.rate) * 2 + 4000;
    let extended = false;
    const check = () => {
      if (ended || stopped) return;
      if (synth!.speaking && !extended) {
        extended = true; // encore en train de parler : on laisse une seconde chance
        safety = setTimeout(check, limit);
        return;
      }
      ended = true;
      if (synth!.speaking) synth!.cancel();
      goOn();
    };
    safety = setTimeout(check, limit);
    synth!.speak(ut);
  };
  next(0);

  return {
    stop: () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(safety);
      if (synth) synth.cancel();
    },
  };
}

/** Lecture d'une phrase d'essai (page Paramètres). */
export function testVoice(code: VoiceCode, prefs: Record<string, string>, rate: number, text?: string) {
  const { accent } = parseCode(code);
  const names: Record<Accent, string> = { US: 'American', GB: 'British', AU: 'Australian', CA: 'Canadian' };
  const t = text ?? `Hello, this is a test of the ${names[accent]} voice. The meeting has been moved to Thursday.`;
  return play([{ text: t, code, pauseAfterMs: 0 }], { rate, prefs, onEnd: () => {} });
}
