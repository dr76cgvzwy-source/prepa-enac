// Oral d'anglais (résumé de journaux radio + discussion) et entretien Psy 2.
// Format repris de la notice 2027 : 20 min de préparation sur 2 des 4
// enregistrements de type journal radio, puis résumé et discussion, 15 min au plus.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import bulletinsData from '../../data/oral/bulletins.json';
import entretienData from '../../data/oral/entretien.json';
import type { VoiceCode } from '../../data/types';
import { LineChart } from '../../components/Charts';
import { ConfirmButton, Empty, PageHead, Stat } from '../../components/ui';
import { formatClock, formatDate, parseDateStr, todayStr } from '../../lib/dates';
import {
  GRADE_LABELS, INTERVIEW_STATUS_LABELS, ORAL_TYPE_LABELS, type InterviewStatus, type OralGrades, type OralSession,
} from '../../lib/planTypes';
import { navigate } from '../../lib/router';
import { englishVoices, loadVoices, play, speechSupported, textUtterances, type PlayHandle, type Utt } from '../../lib/speech';
import { useStore } from '../../lib/store';

export interface Bulletin {
  id: string;
  title: string;
  voice: VoiceCode;
  text: string;
  keyPoints: string[];
  questions: string[];
  vocab: { en: string; fr: string }[];
  words: number;
}
interface InterviewQ {
  id: string;
  theme: string;
  question: string;
  conseils: string;
  pistes: string | null;
  duree: number;
  brief: boolean;
}

export const BULLETINS = bulletinsData as Bulletin[];
const BY_ID = new Map(BULLETINS.map((b) => [b.id, b]));
const QUESTIONS = entretienData as InterviewQ[];
const EXAMINER: VoiceCode = 'M-GB';

// ---------- Outils : audio, minuteur, micro ----------

function useTextAudio() {
  const rate = useStore((s) => s.settings.speechRate);
  const prefs = useStore((s) => s.settings.voices);
  const [playing, setPlaying] = useState<string | null>(null);
  const [silent, setSilent] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const handle = useRef<PlayHandle | null>(null);
  const token = useRef(0);
  const stop = useCallback(() => {
    token.current++;
    handle.current?.stop();
    handle.current = null;
    setPlaying(null);
  }, []);
  const start = useCallback(
    async (key: string, utts: Utt[], onEnd?: () => void) => {
      stop();
      const my = ++token.current;
      await loadVoices();
      if (my !== token.current) return;
      const noVoice = !speechSupported() || englishVoices().length === 0;
      setSilent(noVoice);
      setBlocked(false);
      setPlaying(key);
      handle.current = play(utts, {
        rate, prefs, silent: noVoice,
        onEnd: () => {
          if (my !== token.current) return;
          setPlaying(null);
          onEnd?.();
        },
        onError: (k) => {
          if (my !== token.current) return;
          if (k === 'not-allowed') {
            setBlocked(true);
            setPlaying(null);
          }
        },
      });
    },
    [rate, prefs, stop],
  );
  useEffect(() => stop, [stop]);
  return { playing, silent, blocked, start, stop };
}

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

function useRecorder() {
  const [state, setState] = useState<'idle' | 'recording' | 'done' | 'error'>('idle');
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState('');
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stop = useCallback(() => {
    if (rec.current?.state === 'recording') rec.current.stop();
  }, []);
  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Enregistrement impossible ici. Sur téléphone, le micro ne fonctionne que si l’appli est ouverte à l’adresse http://localhost.');
      setState('error');
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      const r = new MediaRecorder(s);
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        const blob = new Blob(chunks.current, { type: r.mimeType || 'audio/webm' });
        setUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return URL.createObjectURL(blob);
        });
        setState('done');
        s.getTracks().forEach((t) => t.stop());
      };
      r.start();
      rec.current = r;
      setState('recording');
      setError('');
    } catch {
      setError('Micro refusé ou indisponible : autorisez le micro dans le navigateur pour vous enregistrer.');
      setState('error');
    }
  }, []);
  useEffect(
    () => () => {
      if (rec.current?.state === 'recording') rec.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  return { state, url, error, start, stop };
}

function RecorderBox({ recorder }: { recorder: ReturnType<typeof useRecorder> }) {
  const { state, url, error, start, stop } = recorder;
  return (
    <div className="recorder">
      <div className="row">
        {state === 'recording' ? (
          <button className="danger" onClick={stop}>■ Arrêter l’enregistrement</button>
        ) : (
          <button onClick={start}>🎙 {url ? 'Recommencer l’enregistrement' : 'M’enregistrer (facultatif)'}</button>
        )}
        {state === 'recording' && <span className="badge bad rec-dot">● enregistrement</span>}
      </div>
      {error && <div className="small" style={{ color: 'var(--bad)' }}>{error}</div>}
      {url && state !== 'recording' && (
        <div className="row" style={{ marginTop: 6 }}>
          <audio controls src={url} />
          <a className="btn small" href={url} download={`oral-anglais-${todayStr()}.webm`}>Télécharger</a>
        </div>
      )}
      <div className="small muted">L’enregistrement reste sur cet ordinateur et disparaît quand vous quittez la page (téléchargez-le pour le garder).</div>
    </div>
  );
}

function AudioNotice({ silent, blocked }: { silent: boolean; blocked: boolean }) {
  if (blocked) return <div className="notice warn">Le navigateur a bloqué la lecture : cliquez de nouveau sur « Écouter ».</div>;
  if (silent) return <div className="notice warn">Aucune voix anglaise n’est installée : la lecture est simulée (voir Paramètres → Voix). Lisez le texte à la place, en vous chronométrant.</div>;
  return null;
}

function pickBulletins(n: number, uses: Record<string, number>): Bulletin[] {
  return [...BULLETINS]
    .map((b) => ({ b, k: (uses[b.id] ?? 0) + Math.random() * 0.9 }))
    .sort((a, b) => a.k - b.k)
    .slice(0, n)
    .map((x) => x.b);
}

function GradesInput({ grades, setGrades }: { grades: Partial<OralGrades>; setGrades: (g: Partial<OralGrades>) => void }) {
  return (
    <div className="grades">
      {(Object.keys(GRADE_LABELS) as (keyof OralGrades)[]).map((k) => (
        <div key={k} className="row between">
          <span>{GRADE_LABELS[k]}</span>
          <div className="seg" role="group" aria-label={GRADE_LABELS[k]}>
            {[1, 2, 3, 4, 5].map((v) => (
              <button key={v} className={grades[k] === v ? 'on' : ''} onClick={() => setGrades({ ...grades, [k]: v })}>{v}</button>
            ))}
          </div>
        </div>
      ))}
      <div className="small muted">1 = très difficile · 3 = correct · 5 = excellent. Réécoutez votre enregistrement pour vous noter plus justement.</div>
    </div>
  );
}

const fullGrades = (g: Partial<OralGrades>): OralGrades | undefined =>
  (Object.keys(GRADE_LABELS) as (keyof OralGrades)[]).every((k) => g[k]) ? (g as OralGrades) : undefined;

function Debrief({ b, label, checked, setChecked, audio }: { b: Bulletin; label?: string; checked: boolean[]; setChecked: (c: boolean[]) => void; audio: ReturnType<typeof useTextAudio> }) {
  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>{label ? `${label} : ` : ''}{b.title}</h3>
      <p className="small muted">Cochez les points clés que vous avez restitués dans votre résumé.</p>
      <ul className="keypoints">
        {b.keyPoints.map((k, i) => (
          <li key={i}>
            <label className="check">
              <input type="checkbox" checked={!!checked[i]} onChange={(e) => setChecked(b.keyPoints.map((_, j) => (j === i ? e.target.checked : !!checked[j])))} />
              <span>{k}</span>
            </label>
          </li>
        ))}
      </ul>
      <details>
        <summary>Texte du bulletin</summary>
        <p className="passage" style={{ whiteSpace: 'normal' }}>{b.text}</p>
      </details>
      <details>
        <summary>Vocabulaire utile</summary>
        <ul>{b.vocab.map((v) => <li key={v.en}><b>{v.en}</b> : {v.fr}</li>)}</ul>
      </details>
      <details>
        <summary>Questions de discussion (à travailler à voix haute)</summary>
        <ol>
          {b.questions.map((q, i) => (
            <li key={i} style={{ marginBottom: 6 }}>
              {q}{' '}
              <button className="small ghost" onClick={() => audio.start(`${b.id}-dq-${i}`, textUtterances(q, EXAMINER))}>{audio.playing === `${b.id}-dq-${i}` ? '…' : '🔊'}</button>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}

// ---------- Accueil de l'oral ----------

function ExternalForm() {
  const add = useStore((s) => s.addOralSession);
  const [date, setDate] = useState(todayStr());
  const [source, setSource] = useState('');
  const [minutes, setMinutes] = useState('15');
  const [note, setNote] = useState('');
  const [grades, setGrades] = useState<Partial<OralGrades>>({});
  const [ok, setOk] = useState(false);
  return (
    <div className="card">
      <h2>Noter une séance externe</h2>
      <p className="small muted">Par exemple un vrai journal radio (BBC, NPR) résumé à voix haute, ou une séance avec un professeur.</p>
      <div className="form-grid">
        <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="span-2">Source<input value={source} onChange={(e) => setSource(e.target.value)} placeholder="ex. BBC Global News, 18 déc." /></label>
        <label>Durée (min)<input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
        <label className="span-2">Remarque<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
      </div>
      <details style={{ marginTop: 8 }}>
        <summary>Auto-évaluation (facultatif)</summary>
        <GradesInput grades={grades} setGrades={setGrades} />
      </details>
      <div className="row" style={{ marginTop: 10 }}>
        <button
          className="primary"
          disabled={!date}
          onClick={() => {
            add({ date, type: 'externe', bulletinIds: [], covered: 0, total: 0, minutes: Math.max(1, parseInt(minutes, 10) || 0), source: source.trim() || undefined, note: note.trim() || undefined, grades: fullGrades(grades) });
            setSource('');
            setNote('');
            setGrades({});
            setOk(true);
          }}
        >
          Enregistrer la séance
        </button>
        {ok && <span className="badge good">✓ Enregistrée</span>}
      </div>
    </div>
  );
}

const avgGrade = (g?: OralGrades) => (g ? (g.fluidite + g.vocabulaire + g.grammaire + g.prononciation + g.structure) / 5 : undefined);

export function OralHomePage() {
  const oral = useStore((s) => s.oral);
  const del = useStore((s) => s.deleteOralSession);
  const updateOral = useStore((s) => s.updateOralSettings);
  const sessions = useMemo(() => [...oral.sessions].sort((a, b) => a.date.localeCompare(b.date)), [oral.sessions]);
  const withPoints = sessions.filter((s) => s.total > 0);
  const totalMin = sessions.reduce((a, s) => a + s.minutes, 0);
  const lastGrade = [...sessions].reverse().find((s) => s.grades);
  // Un point par jour : total des points clés restitués ce jour-là.
  const byDay = new Map<string, { c: number; t: number; n: number }>();
  for (const x of withPoints) {
    const d = byDay.get(x.date) ?? { c: 0, t: 0, n: 0 };
    byDay.set(x.date, { c: d.c + x.covered, t: d.t + x.total, n: d.n + 1 });
  }
  const series = [
    { key: 'pts', label: 'Points clés restitués (%)', color: 'var(--series-1)', points: [...byDay.entries()].map(([d, v]) => ({ t: parseDateStr(d).getTime() + 43200000, y: Math.round((100 * v.c) / v.t), note: `${v.n} séance${v.n > 1 ? 's' : ''}` })) },
  ];
  return (
    <div>
      <PageHead title="Oral d’anglais" sub="Seule épreuve notée de Psy 2 : elle fait le classement, et une note sous 10/20 est éliminatoire (d’après la notice 2027, à revérifier)." />
      <div className="card">
        <h2>L’épreuve</h2>
        <p>
          <b>20 minutes de préparation</b> sur <b>2 des 4 enregistrements</b> de type journal radio, puis <b>résumé et discussion</b> avec le jury, <b>15 minutes au plus</b>.
        </p>
        <p className="small muted">
          Les 12 bulletins de l’appli sont des textes fictifs écrits pour l’entraînement, lus par la synthèse vocale. Complétez avec de vrais journaux radio anglophones (BBC, NPR) et notez ces séances ci-dessous.
        </p>
        <div className="grid grid-3" style={{ marginTop: 10 }}>
          <button className="action-card" onClick={() => navigate('/oral/simulation')}><b>🎯 Simulation complète</b><span className="small muted">4 bulletins, 20 min de préparation, 15 min de passage</span></button>
          <button className="action-card" onClick={() => navigate('/oral/express')}><b>⚡ Résumé express</b><span className="small muted">1 bulletin, 2 écoutes, 2 min de résumé, environ 15 min</span></button>
          <button className="action-card" onClick={() => navigate('/oral/entretien')}><b>🤝 Entretien Psy 2</b><span className="small muted">Présentation, motivation, questions types</span></button>
        </div>
      </div>

      <div className="grid grid-3">
        <Stat label="Séances" value={sessions.length} sub={sessions.length ? `dernière le ${formatDate(sessions[sessions.length - 1].date)}` : undefined} />
        <Stat label="Temps d’entraînement" value={`${totalMin} min`} />
        <Stat label="Dernière auto-évaluation" value={lastGrade ? `${avgGrade(lastGrade.grades)!.toFixed(1)} / 5` : '—'} />
      </div>

      <div className="card">
        <h2>Progression</h2>
        {withPoints.length ? (
          <LineChart series={series} yMin={0} yMax={100} yTicks={[0, 25, 50, 75, 100]} formatY={(v) => `${v} %`} height={200} ariaLabel="Points clés restitués par séance" />
        ) : (
          <Empty>Faites un résumé express ou une simulation pour voir votre progression.</Empty>
        )}
      </div>

      <ExternalForm />

      <div className="card">
        <h2>Historique</h2>
        {sessions.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Type</th><th>Contenu</th><th className="num">Points clés</th><th className="num">Auto-éval.</th><th className="num">Durée</th><th /></tr></thead>
              <tbody>
                {[...sessions].reverse().map((s: OralSession) => (
                  <tr key={s.id}>
                    <td>{formatDate(s.date)}</td>
                    <td>{ORAL_TYPE_LABELS[s.type]}</td>
                    <td className="small">{s.bulletinIds.map((id) => BY_ID.get(id)?.title ?? id).join(' · ') || s.source || '—'}{s.note ? <div className="muted">{s.note}</div> : null}</td>
                    <td className="num">{s.total ? `${s.covered}/${s.total}` : '—'}</td>
                    <td className="num">{s.grades ? avgGrade(s.grades)!.toFixed(1) : '—'}</td>
                    <td className="num">{s.minutes} min</td>
                    <td><ConfirmButton onConfirm={() => del(s.id)} label="Supprimer ?">✕</ConfirmButton></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>Aucune séance pour l’instant.</Empty>
        )}
      </div>

      <details className="card">
        <summary><b>Réglages de la simulation</b></summary>
        <div className="form-grid" style={{ marginTop: 10 }}>
          <label>Préparation (min)<input inputMode="numeric" value={oral.prepMinutes} onChange={(e) => updateOral({ prepMinutes: Math.max(1, parseInt(e.target.value, 10) || 1) })} /></label>
          <label>Passage (min)<input inputMode="numeric" value={oral.talkMinutes} onChange={(e) => updateOral({ talkMinutes: Math.max(1, parseInt(e.target.value, 10) || 1) })} /></label>
          <label>Écoutes par enregistrement (0 = illimité)<input inputMode="numeric" value={oral.maxListens} onChange={(e) => updateOral({ maxListens: Math.max(0, parseInt(e.target.value, 10) || 0) })} /></label>
        </div>
        <p className="small muted">Le nombre d’écoutes autorisé n’est pas précisé ici : vérifiez-le dans la notice et réglez-le ici.</p>
      </details>
    </div>
  );
}

// ---------- Résumé express ----------

export function OralExpressPage() {
  const uses = useStore((s) => s.oral.bulletinUses);
  const add = useStore((s) => s.addOralSession);
  const markUsed = useStore((s) => s.markBulletinsUsed);
  const audio = useTextAudio();
  const recorder = useRecorder();
  const [b, setB] = useState<Bulletin | null>(null);
  const [phase, setPhase] = useState<'choisir' | 'ecoute' | 'resume' | 'bilan' | 'fini'>('choisir');
  const [listens, setListens] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [talkStart, setTalkStart] = useState(0);
  const [checked, setChecked] = useState<boolean[]>([]);
  const [grades, setGrades] = useState<Partial<OralGrades>>({});
  const [note, setNote] = useState('');
  const now = useNow(phase === 'resume');
  const MAX = 2;

  const begin = (x: Bulletin) => {
    setB(x);
    setPhase('ecoute');
    setListens(0);
    setChecked([]);
    setGrades({});
    setNote('');
    setStartedAt(Date.now());
  };

  if (phase === 'choisir' || !b) {
    return (
      <div>
        <PageHead title="Résumé express" sub="Un bulletin, 2 écoutes au plus, puis 2 minutes pour le résumer à voix haute en anglais." />
        <div className="card">
          <button className="primary" onClick={() => begin(pickBulletins(1, uses)[0])}>Commencer avec un bulletin au hasard</button>
          <p className="small muted" style={{ marginTop: 8 }}>L’appli choisit en priorité les bulletins que vous avez le moins travaillés. Le titre reste caché jusqu’au bilan.</p>
          <details>
            <summary>Choisir un bulletin précis</summary>
            <ul>
              {BULLETINS.map((x, i) => (
                <li key={x.id} style={{ margin: '4px 0' }}>
                  <button className="small" onClick={() => begin(x)}>Bulletin {i + 1}</button> <span className="small muted">{uses[x.id] ? `déjà fait ${uses[x.id]} fois` : 'jamais fait'} · {x.words} mots</span>
                </li>
              ))}
            </ul>
          </details>
        </div>
      </div>
    );
  }

  const talkLeft = 120000 - (now - talkStart);
  const save = () => {
    add({ date: todayStr(), type: 'express', bulletinIds: [b.id], covered: checked.filter(Boolean).length, total: b.keyPoints.length, grades: fullGrades(grades), minutes: Math.max(1, Math.round((Date.now() - startedAt) / 60000)), note: note.trim() || undefined });
    markUsed([b.id]);
    setPhase('fini');
  };

  return (
    <div>
      <PageHead title="Résumé express" sub="Écoutez, prenez quelques notes, puis résumez à voix haute.">
        <button className="ghost" onClick={() => { audio.stop(); recorder.stop(); setPhase('choisir'); }}>Abandonner</button>
      </PageHead>
      <AudioNotice silent={audio.silent} blocked={audio.blocked} />
      {phase === 'ecoute' && (
        <div className="card">
          <h2>1. Écoute ({listens}/{MAX})</h2>
          <div className="audio-box">
            <button className="primary" disabled={listens >= MAX && audio.playing !== 'b'} onClick={() => (audio.playing === 'b' ? audio.stop() : (setListens((n) => n + 1), audio.start('b', textUtterances(b.text, b.voice))))}>
              {audio.playing === 'b' ? '■ Arrêter' : listens ? '🔊 Réécouter' : '🔊 Écouter le bulletin'}
            </button>
            <span className="small muted">≈ {Math.round(b.words / 2.6 / 60 * 10) / 10} min · voix {b.voice.split('-')[1]}</span>
          </div>
          {audio.silent && <details><summary>Lire le texte (pas de voix disponible)</summary><p>{b.text}</p></details>}
          <textarea rows={4} placeholder="Vos notes (mots clés, chiffres, noms)…" style={{ width: '100%', marginTop: 8 }} />
          <div className="row" style={{ marginTop: 8 }}>
            <button className="primary" disabled={!listens} onClick={() => { audio.stop(); setTalkStart(Date.now()); setPhase('resume'); }}>Je suis prêt : résumer (2 min)</button>
          </div>
        </div>
      )}
      {phase === 'resume' && (
        <div className="card">
          <h2>2. Résumé à voix haute</h2>
          <div className={`big-timer ${talkLeft <= 0 ? 'over' : ''}`}>{talkLeft > 0 ? formatClock(talkLeft) : `+${formatClock(-talkLeft)}`}</div>
          <p className="small muted">Structure conseillée : sujet en une phrase, 3 à 4 faits importants (chiffres, causes, conséquences), puis les réactions ou la suite annoncée.</p>
          <RecorderBox recorder={recorder} />
          <div className="row" style={{ marginTop: 10 }}>
            <button className="primary" onClick={() => { recorder.stop(); setPhase('bilan'); }}>Terminer et faire le bilan</button>
          </div>
        </div>
      )}
      {(phase === 'bilan' || phase === 'fini') && (
        <>
          <Debrief b={b} checked={checked} setChecked={setChecked} audio={audio} />
          {recorder.url && <div className="card"><h3 style={{ marginTop: 0 }}>Votre enregistrement</h3><audio controls src={recorder.url} /></div>}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Auto-évaluation (facultatif)</h3>
            <GradesInput grades={grades} setGrades={setGrades} />
            <label style={{ marginTop: 8 }}>Remarque<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
            <div className="row" style={{ marginTop: 10 }}>
              {phase === 'bilan' ? <button className="primary" onClick={save}>Enregistrer la séance</button> : <span className="badge good">✓ Séance enregistrée</span>}
              <button onClick={() => begin(pickBulletins(1, { ...uses, [b.id]: (uses[b.id] ?? 0) + 1 })[0])}>Nouveau bulletin</button>
              <button className="ghost" onClick={() => navigate('/oral')}>Retour</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ---------- Simulation complète ----------

export function OralSimulationPage() {
  const oral = useStore((s) => s.oral);
  const add = useStore((s) => s.addOralSession);
  const markUsed = useStore((s) => s.markBulletinsUsed);
  const audio = useTextAudio();
  const recorder = useRecorder();
  const [phase, setPhase] = useState<'intro' | 'prepa' | 'passage' | 'bilan' | 'fini'>('intro');
  const [drawn, setDrawn] = useState<Bulletin[]>([]);
  const [listens, setListens] = useState<Record<string, number>>({});
  const [chosen, setChosen] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [prepEnd, setPrepEnd] = useState(0);
  const [talkStart, setTalkStart] = useState(0);
  const [talkEnd, setTalkEnd] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [qIndex, setQIndex] = useState(0);
  const [checked, setChecked] = useState<Record<string, boolean[]>>({});
  const [grades, setGrades] = useState<Partial<OralGrades>>({});
  const [note, setNote] = useState('');
  const now = useNow(phase === 'prepa' || phase === 'passage');
  const max = oral.maxListens;

  const startPassage = useCallback(() => {
    audio.stop();
    setChosen((c) => (c.length >= 2 ? c.slice(0, 2) : [...c, ...drawn.map((d) => d.id).filter((id) => !c.includes(id))].slice(0, 2)));
    setTalkStart(Date.now());
    setPhase('passage');
  }, [audio, drawn]);

  useEffect(() => {
    if (phase === 'prepa' && now >= prepEnd) startPassage();
  }, [phase, now, prepEnd, startPassage]);

  if (phase === 'intro') {
    return (
      <div>
        <PageHead title="Simulation complète" sub="Dans les conditions décrites par la notice : 4 enregistrements, vous en préparez 2." />
        <div className="card">
          <ol>
            <li><b>Préparation ({oral.prepMinutes} min)</b> : écoutez les 4 enregistrements{max ? ` (${max} écoute${max > 1 ? 's' : ''} chacun au plus)` : ''}, choisissez-en 2 et prenez des notes.</li>
            <li><b>Passage ({oral.talkMinutes} min au plus)</b> : résumez les 2 enregistrements à voix haute, puis répondez aux questions de discussion, que l’appli lit comme un examinateur.</li>
            <li><b>Bilan</b> : cochez les points clés restitués, réécoutez-vous, auto-évaluez-vous.</li>
          </ol>
          <p className="small muted">Installez-vous au calme avec un casque ou des écouteurs. Le micro (facultatif) permet de vous réécouter.</p>
          <button
            className="primary"
            onClick={() => {
              setDrawn(pickBulletins(4, oral.bulletinUses));
              setListens({});
              setChosen([]);
              setNotes('');
              setChecked({});
              setGrades({});
              setNote('');
              setQIndex(0);
              setStartedAt(Date.now());
              setPrepEnd(Date.now() + oral.prepMinutes * 60000);
              setPhase('prepa');
            }}
          >
            Tirer 4 enregistrements et démarrer ({oral.prepMinutes} min)
          </button>
        </div>
      </div>
    );
  }

  const chosenB = chosen.map((id) => BY_ID.get(id)!).filter(Boolean);
  const discussion = chosenB.flatMap((b) => b.questions.map((q) => ({ b, q })));
  const talkLeft = oral.talkMinutes * 60000 - ((phase === 'passage' ? now : talkEnd) - talkStart);
  const label = (id: string) => `Enregistrement ${drawn.findIndex((d) => d.id === id) + 1}`;

  const save = () => {
    const covered = chosenB.reduce((a, b) => a + (checked[b.id] ?? []).filter(Boolean).length, 0);
    const total = chosenB.reduce((a, b) => a + b.keyPoints.length, 0);
    add({ date: todayStr(), type: 'simulation', bulletinIds: chosen, covered, total, grades: fullGrades(grades), minutes: Math.max(1, Math.round(((talkEnd || Date.now()) - startedAt) / 60000)), note: note.trim() || undefined });
    markUsed(chosen);
    setPhase('fini');
  };

  return (
    <div>
      <PageHead title="Simulation complète" sub={phase === 'prepa' ? 'Préparation' : phase === 'passage' ? 'Passage devant le jury' : 'Bilan'}>
        {(phase === 'prepa' || phase === 'passage') && <ConfirmButton onConfirm={() => { audio.stop(); recorder.stop(); setPhase('intro'); }} label="Abandonner la simulation ?" className="ghost">Abandonner</ConfirmButton>}
      </PageHead>
      <AudioNotice silent={audio.silent} blocked={audio.blocked} />

      {phase === 'prepa' && (
        <>
          <div className="card row between">
            <div>
              <div className="small muted">Temps de préparation restant</div>
              <div className="big-timer">{formatClock(prepEnd - now)}</div>
            </div>
            <button className="primary" disabled={chosen.length !== 2} onClick={startPassage}>{chosen.length === 2 ? 'Je suis prêt : passer devant le jury' : `Choisissez 2 enregistrements (${chosen.length}/2)`}</button>
          </div>
          <div className="grid grid-2">
            {drawn.map((b, i) => {
              const n = listens[b.id] ?? 0;
              const key = `sim-${b.id}`;
              const isOn = chosen.includes(b.id);
              return (
                <div key={b.id} className={`card ${isOn ? 'chosen-card' : ''}`}>
                  <div className="row between">
                    <h3 style={{ margin: 0 }}>Enregistrement {i + 1}</h3>
                    <span className="small muted">{n} écoute{n > 1 ? 's' : ''}{max ? ` / ${max}` : ''}</span>
                  </div>
                  <div className="row" style={{ marginTop: 8 }}>
                    <button
                      className={audio.playing === key ? '' : 'primary'}
                      disabled={!!max && n >= max && audio.playing !== key}
                      onClick={() => (audio.playing === key ? audio.stop() : (setListens({ ...listens, [b.id]: n + 1 }), audio.start(key, textUtterances(b.text, b.voice))))}
                    >
                      {audio.playing === key ? '■ Arrêter' : '🔊 Écouter'}
                    </button>
                    <label className="check">
                      <input type="checkbox" checked={isOn} disabled={!isOn && chosen.length >= 2} onChange={(e) => setChosen(e.target.checked ? [...chosen, b.id] : chosen.filter((x) => x !== b.id))} />
                      <span>Je le choisis</span>
                    </label>
                  </div>
                  {audio.silent && <details><summary className="small">Lire le texte (pas de voix disponible)</summary><p className="small">{b.text}</p></details>}
                </div>
              );
            })}
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Brouillon</h3>
            <textarea rows={8} style={{ width: '100%' }} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes pour vos deux résumés : mots clés, chiffres, noms, idées pour la discussion…" />
          </div>
        </>
      )}

      {phase === 'passage' && (
        <>
          <div className="card row between">
            <div>
              <div className="small muted">Temps de passage restant</div>
              <div className={`big-timer ${talkLeft <= 0 ? 'over' : ''}`}>{talkLeft > 0 ? formatClock(talkLeft) : `+${formatClock(-talkLeft)}`}</div>
            </div>
            <button className="primary" onClick={() => { audio.stop(); recorder.stop(); setTalkEnd(Date.now()); setPhase('bilan'); }}>Terminer le passage</button>
          </div>
          <div className="card">
            <ol>
              {chosenB.map((b) => <li key={b.id}>Résumez l’<b>{label(b.id).toLowerCase()}</b> (2 à 3 min).</li>)}
              <li>Discussion : répondez aux questions de l’examinateur.</li>
            </ol>
            <RecorderBox recorder={recorder} />
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Discussion ({Math.min(qIndex + 1, discussion.length)}/{discussion.length})</h3>
            {discussion[qIndex] && (
              <>
                <p className="small muted">À propos de l’{label(discussion[qIndex].b.id).toLowerCase()}</p>
                <p style={{ fontSize: '1.1rem' }}>{discussion[qIndex].q}</p>
                <div className="row">
                  <button onClick={() => audio.start(`q-${qIndex}`, textUtterances(discussion[qIndex].q, EXAMINER))}>{audio.playing === `q-${qIndex}` ? '…' : '🔊 Écouter la question'}</button>
                  <button className="ghost" disabled={qIndex >= discussion.length - 1} onClick={() => { audio.stop(); setQIndex(qIndex + 1); }}>Question suivante →</button>
                </div>
              </>
            )}
          </div>
          {notes && (
            <details className="card">
              <summary>Mon brouillon</summary>
              <p style={{ whiteSpace: 'pre-wrap' }}>{notes}</p>
            </details>
          )}
        </>
      )}

      {(phase === 'bilan' || phase === 'fini') && (
        <>
          {chosenB.map((b) => (
            <Debrief key={b.id} b={b} label={label(b.id)} checked={checked[b.id] ?? []} setChecked={(c) => setChecked({ ...checked, [b.id]: c })} audio={audio} />
          ))}
          {recorder.url && <div className="card"><h3 style={{ marginTop: 0 }}>Votre enregistrement</h3><audio controls src={recorder.url} /></div>}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Auto-évaluation</h3>
            <GradesInput grades={grades} setGrades={setGrades} />
            <label style={{ marginTop: 8 }}>Remarque<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
            <div className="row" style={{ marginTop: 10 }}>
              {phase === 'bilan' ? <button className="primary" onClick={save}>Enregistrer la simulation</button> : <span className="badge good">✓ Simulation enregistrée</span>}
              <button className="ghost" onClick={() => navigate('/oral')}>Retour</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ---------- Entretien Psy 2 ----------

const STATUS_BADGE: Record<InterviewStatus, string> = { 'a-preparer': '', 'en-cours': 'warn', pret: 'good' };

export function EntretienPage() {
  const interview = useStore((s) => s.oral.interview);
  const pistes = useStore((s) => s.profile.pistes);
  const update = useStore((s) => s.updateInterview);
  const [current, setCurrent] = useState<InterviewQ | null>(null);
  const [startAt, setStartAt] = useState(0);
  const [showNotes, setShowNotes] = useState(false);
  const now = useNow(!!current);
  const themes = [...new Set(QUESTIONS.map((q) => q.theme))];
  const ready = QUESTIONS.filter((q) => interview[q.id]?.status === 'pret').length;

  const draw = () => {
    const ranked = [...QUESTIONS]
      .map((q) => {
        const e = interview[q.id];
        const statusW = e?.status === 'pret' ? 2 : e?.status === 'en-cours' ? 0 : 1;
        return { q, k: statusW * 10 + (e?.practiced ?? 0) + Math.random() * 2 };
      })
      .sort((a, b) => a.k - b.k);
    setCurrent(ranked[0].q);
    setStartAt(Date.now());
    setShowNotes(false);
  };
  const mark = (status: InterviewStatus) => {
    if (!current) return;
    const e = interview[current.id];
    update(current.id, { status, practiced: (e?.practiced ?? 0) + 1, lastPractice: todayStr() });
    draw();
  };
  const left = current ? current.duree * 1000 - (now - startAt) : 0;

  return (
    <div>
      <PageHead title="Entretien Psy 2" sub="D’après la notice : exercices de groupe et entretiens avec un pilote et un psychologue. Préparez vos réponses par écrit, puis répétez-les à voix haute." />
      <div className="grid grid-3">
        <Stat label="Questions prêtes" value={`${ready} / ${QUESTIONS.length}`} />
        <Stat label="En cours" value={QUESTIONS.filter((q) => interview[q.id]?.status === 'en-cours').length} />
        <Stat label="Répétitions" value={Object.values(interview).reduce((a, e) => a + (e.practiced ?? 0), 0)} />
      </div>

      <div className="card">
        <h2>Répétition à voix haute</h2>
        {!current ? (
          <>
            <p className="muted">L’appli tire une question (d’abord celles en cours ou à préparer). Répondez à voix haute dans le temps indiqué, puis dites si elle est prête.</p>
            <button className="primary" onClick={draw}>Tirer une question</button>
          </>
        ) : (
          <>
            <div className="small muted">{current.theme}</div>
            <p style={{ fontSize: '1.2rem', fontWeight: 600 }}>{current.question}</p>
            <div className={`big-timer ${left <= 0 ? 'over' : ''}`}>{left > 0 ? formatClock(left) : `+${formatClock(-left)}`}</div>
            <div className="row" style={{ marginTop: 8 }}>
              <button onClick={() => setShowNotes(!showNotes)}>{showNotes ? 'Masquer' : 'Afficher'} mes notes</button>
              <button onClick={() => mark('en-cours')}>À retravailler</button>
              <button className="primary" onClick={() => mark('pret')}>✓ Prête</button>
              <button className="ghost" onClick={() => setCurrent(null)}>Arrêter</button>
            </div>
            {showNotes && <div className="notice info" style={{ marginTop: 10, whiteSpace: 'pre-wrap' }}>{interview[current.id]?.notes || 'Pas encore de notes pour cette question.'}</div>}
          </>
        )}
      </div>

      <div className="card">
        <h2>Exercices de groupe : repères</h2>
        <ul>
          <li>Écoutez et reformulez avant de proposer : montrez que vous tenez compte des autres.</li>
          <li>Proposez une méthode (lire la consigne, partager le temps, désigner un gardien du temps) sans prendre le pouvoir.</li>
          <li>Faites participer ceux qui parlent peu ; ne coupez pas la parole.</li>
          <li>Changez d’avis si un argument est meilleur, et dites-le.</li>
          <li>Visez une décision commune dans le temps imparti, et restez naturel.</li>
        </ul>
      </div>

      {themes.map((t) => (
        <div key={t} className="card">
          <h2>{t}</h2>
          {QUESTIONS.filter((q) => q.theme === t).map((q) => {
            const e = interview[q.id];
            const st = e?.status ?? 'a-preparer';
            return (
              <details key={q.id} className="interview-q">
                <summary>
                  <span>{q.question}</span> <span className={`badge ${STATUS_BADGE[st]}`}>{INTERVIEW_STATUS_LABELS[st]}</span>
                  {q.brief && <span className="badge accent" title="Sujet fréquent">fréquent</span>}
                </summary>
                <p className="small"><b>Conseils :</b> {q.conseils}</p>
                {pistes[q.id] ? (
                  <p className="small"><b>Pistes tirées de votre profil :</b> {pistes[q.id]}</p>
                ) : q.pistes && <p className="small"><b>Pistes :</b> {q.pistes}</p>}
                <textarea rows={5} style={{ width: '100%' }} placeholder="Votre réponse : idées clés, exemple concret, conclusion…" value={e?.notes ?? ''} onChange={(ev) => update(q.id, { notes: ev.target.value })} />
                <div className="row" style={{ marginTop: 6 }}>
                  <select value={st} onChange={(ev) => update(q.id, { status: ev.target.value as InterviewStatus })} aria-label="Statut">
                    {Object.entries(INTERVIEW_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <span className="small muted">Durée visée : {Math.round(q.duree / 60 * 10) / 10} min{e?.lastPractice ? ` · dernière répétition le ${formatDate(e.lastPractice)}` : ''}</span>
                </div>
              </details>
            );
          })}
        </div>
      ))}
    </div>
  );
}
