import { useEffect, useMemo, useRef, useState } from 'react';
import type { Item } from '../../data/types';
import { isListening, PART_LABELS } from '../../data/types';
import { ITEM_BY_ID } from '../../data/bank';
import { MODE_LABELS, sessionQuestionIds, useStore } from '../../lib/store';
import { navigate } from '../../lib/router';
import { formatClock } from '../../lib/dates';
import { useItemAudio } from '../../components/useAudio';
import { GraphicView, partInstruction, Passages, QuestionBlock, Scene, Transcript } from '../../components/QuestionViews';
import { ConfirmButton } from '../../components/ui';

function useNow(active: boolean, ms = 500) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [active, ms]);
  return now;
}

export default function SessionPage() {
  const active = useStore((s) => s.activeSession);
  if (!active) {
    return (
      <div className="card empty">
        <p>Aucune séance en cours.</p>
        <a className="btn primary" href="#/toeic">Retour au TOEIC</a>
      </div>
    );
  }
  return <Runner key={active.id} />;
}

function Runner() {
  const a = useStore((s) => s.activeSession)!;
  const settings = useStore((s) => s.settings);
  const { answer, patchSession, addItemTime, finishSession, abandonSession } = useStore.getState();

  const items = useMemo(() => a.itemIds.map((id) => ITEM_BY_ID.get(id)).filter(Boolean) as Item[], [a.itemIds]);
  const qids = useMemo(() => sessionQuestionIds(a), [a.itemIds, a.questionFilter]);
  const strict = a.mode === 'mini' || a.mode === 'examen';
  const index = Math.min(a.index, items.length - 1);
  const item = items[index];
  const asked = item.questions.filter((q) => !a.questionFilter || a.questionFilter.includes(q.id));
  const listening = isListening(item.part);
  const firstReading = items.findIndex((it) => !isListening(it.part));
  const interstitial = strict && a.phase === 'listening' && !listening;
  const numberOf = (qid: string) => qids.indexOf(qid) + 1;

  // ---- temps passé sur chaque élément ----
  const startRef = useRef(Date.now());
  useEffect(() => {
    if (interstitial) return;
    startRef.current = Date.now();
    const id = item.id;
    return () => useStore.getState().addItemTime(id, Date.now() - startRef.current);
  }, [item.id, interstitial]);

  const finishedRef = useRef(false);
  const finish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (!interstitial) addItemTime(item.id, Date.now() - startRef.current);
    startRef.current = Date.now();
    const id = finishSession();
    navigate(id ? `/toeic/resultat/${id}` : '/toeic');
  };

  const goTo = (i: number) => patchSession({ index: i });
  const goNext = () => (index < items.length - 1 ? goTo(index + 1) : finish());
  const nextRef = useRef(goNext);
  nextRef.current = goNext;

  // ---- chronomètre du Reading ----
  const timed = strict && a.phase === 'reading' && !!a.readingDeadline;
  const now = useNow(timed || strict);
  const remaining = timed ? a.readingDeadline! - now : 0;
  useEffect(() => {
    if (timed && remaining <= 0) finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed, remaining <= 0]);

  // ---- raccourcis clavier (questions uniques) ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (interstitial || asked.length !== 1) return;
      const q = asked[0];
      const k = e.key.toLowerCase();
      const map: Record<string, number> = { a: 0, b: 1, c: 2, d: 3, '1': 0, '2': 1, '3': 2, '4': 3 };
      const revealed = a.immediateFeedback && a.answers[q.id] !== undefined;
      if (k in map && map[k] < q.options.length && !revealed) answer(q.id, map[k]);
      if ((k === 'enter' || k === 'arrowright') && (a.answers[q.id] !== undefined || (strict && !listening))) nextRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [asked, a.answers, a.immediateFeedback, interstitial, strict, listening, answer]);

  const answeredCount = qids.filter((q) => a.answers[q] !== undefined).length;
  const unanswered = qids.length - answeredCount;

  if (interstitial) {
    return (
      <div className="card" style={{ maxWidth: 620 }}>
        <h1>Fin du Listening</h1>
        <p>Vous allez commencer le Reading : <b>{qids.length - firstReadingQuestionIndex(qids, items, firstReading)} questions en {a.readingMinutes} minutes</b>.</p>
        <p className="muted">Comme à l’examen, vous pourrez circuler librement entre les questions du Reading. À la fin du temps, la copie est rendue automatiquement.</p>
        <button className="primary" onClick={() => patchSession({ phase: 'reading', readingDeadline: Date.now() + (a.readingMinutes ?? 75) * 60000 })}>
          Commencer le Reading
        </button>
      </div>
    );
  }

  const allAnswered = asked.every((q) => a.answers[q.id] !== undefined);
  const readingItems = strict ? items.slice(Math.max(0, firstReading)) : [];

  return (
    <div>
      <div className="q-head">
        <div>
          <div className="small muted">{MODE_LABELS[a.mode]} · {a.label}</div>
          <h2 style={{ margin: 0 }}>{PART_LABELS[item.part]}</h2>
        </div>
        <div className="row">
          <span className="badge">Question{asked.length > 1 ? 's' : ''} {numberOf(asked[0].id)}{asked.length > 1 ? `–${numberOf(asked[asked.length - 1].id)}` : ''} / {qids.length}</span>
          {timed && <span className={`timer ${remaining < 5 * 60000 ? 'low' : ''}`} title="Temps restant pour le Reading">⏱ {formatClock(remaining)}</span>}
          {strict && a.phase === 'listening' && <span className="timer" title="Temps écoulé">{formatClock(now - a.startedAt)}</span>}
        </div>
      </div>
      <div className="progress"><div style={{ width: `${(100 * answeredCount) / qids.length}%` }} /></div>
      <p className="small muted">{partInstruction(item)}</p>

      {listening ? (
        <ListeningView key={item.id} item={item} asked={asked} strict={strict} numberOf={numberOf}
          answers={a.answers} onAnswer={answer} immediate={a.immediateFeedback}
          rate={settings.speechRate} prefs={settings.voices} onAutoNext={() => nextRef.current()} />
      ) : (
        <ReadingView item={item} asked={asked} numberOf={numberOf} answers={a.answers} onAnswer={answer} immediate={a.immediateFeedback} />
      )}

      <hr />
      <div className="row between">
        <div className="row">
          {strict && !listening && index > firstReading && <button onClick={() => goTo(index - 1)}>← Précédent</button>}
          {(!strict || !listening) && (
            <button className={allAnswered || strict ? 'primary' : ''} onClick={goNext}>
              {index < items.length - 1 ? (allAnswered || strict ? 'Suivant →' : 'Passer →') : strict ? 'Rendre la copie' : 'Voir les résultats'}
            </button>
          )}
          {asked.length === 1 && <span className="kbd-hint">Clavier : A B C D pour répondre, Entrée pour continuer</span>}
        </div>
        <div className="row">
          {strict ? (
            <ConfirmButton onConfirm={finish} className="small" label={unanswered ? `Rendre avec ${unanswered} sans réponse ?` : 'Rendre la copie ?'}>Rendre la copie</ConfirmButton>
          ) : (
            <ConfirmButton onConfirm={finish} className="small" label="Terminer et enregistrer ?">Terminer la séance</ConfirmButton>
          )}
          <ConfirmButton onConfirm={() => { abandonSession(); navigate('/toeic'); }} label="Abandonner sans enregistrer ?">Abandonner</ConfirmButton>
        </div>
      </div>

      {strict && !listening && readingItems.length > 0 && (
        <div className="card" style={{ marginTop: '1rem' }}>
          <div className="small muted" style={{ marginBottom: 6 }}>Navigation dans le Reading ({unanswered} sans réponse)</div>
          <div className="qgrid">
            {readingItems.flatMap((it) => {
              const i = items.indexOf(it);
              return it.questions.map((q) => (
                <button key={q.id} className={`${a.answers[q.id] !== undefined ? 'answered' : ''} ${i === index ? 'current' : ''}`}
                  onClick={() => goTo(i)} title={`Question ${numberOf(q.id)}`}>{numberOf(q.id)}</button>
              ));
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function firstReadingQuestionIndex(qids: string[], items: Item[], firstReading: number) {
  if (firstReading < 0) return qids.length;
  const firstQ = items[firstReading].questions[0].id;
  const i = qids.indexOf(firstQ);
  return i < 0 ? qids.length : i;
}

// ---------------- Listening ----------------

interface ListeningProps {
  item: Item;
  asked: Item['questions'];
  strict: boolean;
  numberOf: (qid: string) => number;
  answers: Record<string, number>;
  onAnswer: (qid: string, choice: number) => void;
  immediate: boolean;
  rate: number;
  prefs: Record<string, string>;
  onAutoNext: () => void;
}

function ListeningView({ item, asked, strict, numberOf, answers, onAnswer, immediate, rate, prefs, onAutoNext }: ListeningProps) {
  const audio = useItemAudio(item, { autoPlay: true, rate: strict ? 1 : rate, prefs });
  const [windowEnd, setWindowEnd] = useState<number | null>(null);
  const now = useNow(windowEnd !== null, 250);
  const allAnswered = asked.every((q) => answers[q.id] !== undefined);

  // À l'examen : après l'audio, un temps limité pour répondre, puis on passe automatiquement.
  useEffect(() => {
    if (!strict || audio.state !== 'ended') return;
    const ms = item.part <= 2 ? 6000 : asked.length * 10000;
    setWindowEnd(Date.now() + ms);
    const t = setTimeout(onAutoNext, ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audio.state, strict]);

  const showTranscript = (!strict && immediate && allAnswered) || audio.silent;

  return (
    <div>
      <div className="audio-box" aria-live="polite">
        {audio.state === 'playing' && <><span className="pulse" /> <b>Écoute en cours…</b></>}
        {audio.state === 'loading' && <span>Préparation de l’audio…</span>}
        {audio.state === 'blocked' && (
          <>
            <span>Le navigateur attend un clic pour lancer le son.</span>
            <button className="primary" onClick={audio.start}>▶ Lancer l’écoute</button>
          </>
        )}
        {audio.state === 'ended' && strict && windowEnd && (
          <span><b>Répondez</b> · question suivante dans {Math.max(0, Math.ceil((windowEnd - now) / 1000))} s</span>
        )}
        {audio.state === 'ended' && !strict && <span>Écoute terminée.</span>}
        {audio.state === 'idle' && <span>…</span>}
        <span style={{ flex: 1 }} />
        {!strict && (audio.state === 'ended' || audio.state === 'playing') && (
          <button className="small" onClick={audio.start}>↻ Réécouter</button>
        )}
        {strict && audio.state === 'ended' && <button className="small primary" onClick={onAutoNext}>Question suivante →</button>}
      </div>
      {audio.silent && (
        <div className="notice warn">
          Aucune voix anglaise n’est disponible dans ce navigateur : le texte est affiché à la place du son.
          Voir <a href="#/parametres">Paramètres → Voix</a> pour installer des voix.
        </div>
      )}
      {audio.failed && !audio.silent && (
        <div className="notice warn">La synthèse vocale a rencontré un problème. Essayez « Réécouter », ou changez de voix dans les Paramètres.</div>
      )}

      {item.part === 1 && <Scene item={item} />}
      {item.graphic && <GraphicView item={item} />}

      {asked.map((q) => (
        <QuestionBlock key={q.id} item={item} q={q} number={numberOf(q.id)} chosen={answers[q.id]}
          onChoose={(i) => onAnswer(q.id, i)}
          reveal={immediate && answers[q.id] !== undefined}
          lettersOnly={item.part <= 2} />
      ))}

      {showTranscript && (
        <details open>
          <summary>Transcription</summary>
          <Transcript item={item} />
        </details>
      )}
    </div>
  );
}

// ---------------- Reading ----------------

interface ReadingProps {
  item: Item;
  asked: Item['questions'];
  numberOf: (qid: string) => number;
  answers: Record<string, number>;
  onAnswer: (qid: string, choice: number) => void;
  immediate: boolean;
}

function ReadingView({ item, asked, numberOf, answers, onAnswer, immediate }: ReadingProps) {
  const questions = asked.map((q) => (
    <QuestionBlock key={q.id} item={item} q={q} number={numberOf(q.id)} chosen={answers[q.id]}
      onChoose={(i) => onAnswer(q.id, i)} reveal={immediate && answers[q.id] !== undefined} />
  ));
  if (item.part === 5) return <div className="card">{questions}</div>;
  const numbers = item.questions.map((q) => numberOf(q.id) || 0);
  const current = item.questions.findIndex((q) => answers[q.id] === undefined);
  return (
    <div className="reading-layout">
      <div className="passages">
        <Passages item={item} numbers={numbers} currentQ={current} />
      </div>
      <div>{questions}</div>
    </div>
  );
}
