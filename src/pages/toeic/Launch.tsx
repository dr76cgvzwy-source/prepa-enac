import { useMemo, useState } from 'react';
import type { Part } from '../../data/types';
import { DIFFICULTY_LABELS, PART_LABELS } from '../../data/types';
import { countQuestions, itemsOfPart, themesOfPart } from '../../data/bank';
import { useStore } from '../../lib/store';
import { navigate } from '../../lib/router';
import { buildExam, buildMini, buildTraining, MINI_RECIPES, type MiniKind } from '../../lib/testBuilder';
import { pct } from '../../lib/stats';
import { PageHead } from '../../components/ui';

function ActiveWarning() {
  const active = useStore((s) => s.activeSession);
  if (!active) return null;
  return (
    <div className="notice warn row between">
      <span>Une séance est déjà en cours (<b>{active.label}</b>). En commencer une nouvelle l’abandonnera.</span>
      <a className="btn small" href="#/toeic/session">Reprendre</a>
    </div>
  );
}

const PARTS: Part[] = [1, 2, 3, 4, 5, 6, 7];

export function TrainingPage() {
  const attempts = useStore((s) => s.attempts);
  const startSession = useStore((s) => s.startSession);
  const [part, setPart] = useState<Part>(5);
  const [difficulty, setDifficulty] = useState<0 | 1 | 2 | 3>(0);
  const [theme, setTheme] = useState('');
  const [questions, setQuestions] = useState(10);
  const [priority, setPriority] = useState<'nouvelles' | 'erreurs'>('nouvelles');
  const [warning, setWarning] = useState<string[]>([]);

  const themes = useMemo(() => themesOfPart(part), [part]);
  const partStats = useMemo(() => {
    const m = new Map<Part, { c: number; t: number; seen: Set<string> }>();
    for (const a of attempts) {
      const s = m.get(a.part) ?? { c: 0, t: 0, seen: new Set() };
      s.t++;
      if (a.correct) s.c++;
      s.seen.add(a.itemId);
      m.set(a.part, s);
    }
    return m;
  }, [attempts]);

  const start = () => {
    const r = buildTraining({ part, difficulty, theme, questions, priority }, attempts);
    if (!r.itemIds.length) return setWarning(r.warnings);
    startSession({
      mode: 'entrainement',
      label: `${PART_LABELS[part]}${theme ? ' · ' + theme : ''}${difficulty ? ' · ' + DIFFICULTY_LABELS[difficulty] : ''}`,
      itemIds: r.itemIds, immediateFeedback: true,
    });
    navigate('/toeic/session');
  };

  return (
    <div>
      <PageHead title="Entraînement ciblé" sub="Correction et explication immédiates après chaque réponse. Pas de chronomètre." />
      <ActiveWarning />
      <div className="card">
        <h2>1. Choisir une partie</h2>
        <div className="grid grid-2">
          {PARTS.map((p) => {
            const s = partStats.get(p);
            const n = countQuestions(itemsOfPart(p));
            return (
              <button key={p} className={`option ${p === part ? 'chosen' : ''}`} onClick={() => { setPart(p); setTheme(''); setQuestions(p >= 3 && p !== 5 ? 9 : 10); }}>
                <span className="letter">{p}</span>
                <span style={{ flex: 1 }}>
                  {PART_LABELS[p].split(' · ')[1]}
                  <span className="small muted" style={{ display: 'block' }}>
                    {n} questions dans la banque{s ? ` · ${s.seen.size} éléments vus · réussite ${pct(s.c, s.t)} %` : ''}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="card">
        <h2>2. Options</h2>
        <div className="form-grid">
          <label>Difficulté
            <select value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value) as 0 | 1 | 2 | 3)}>
              <option value={0}>Toutes</option>
              <option value={1}>Facile</option>
              <option value={2}>Moyen</option>
              <option value={3}>Difficile</option>
            </select>
          </label>
          <label>Thème
            <select value={theme} onChange={(e) => setTheme(e.target.value)}>
              <option value="">Tous les thèmes</option>
              {themes.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label>Nombre de questions (environ)
            <select value={questions} onChange={(e) => setQuestions(Number(e.target.value))}>
              {[5, 9, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label>Priorité
            <select value={priority} onChange={(e) => setPriority(e.target.value as 'nouvelles' | 'erreurs')}>
              <option value="nouvelles">Questions jamais vues d’abord</option>
              <option value="erreurs">Questions déjà ratées d’abord</option>
            </select>
          </label>
        </div>
        {warning.length > 0 && <div className="notice warn" style={{ marginTop: 12 }}>{warning.join(' ')}</div>}
        <div style={{ marginTop: 16 }}>
          <button className="primary" onClick={start}>Commencer</button>
        </div>
      </div>
    </div>
  );
}

export function MiniPage() {
  const attempts = useStore((s) => s.attempts);
  const startSession = useStore((s) => s.startSession);
  const [kind, setKind] = useState<MiniKind>('mixte');
  const labels: Record<MiniKind, string> = { mixte: 'Mixte (Listening + Reading)', L: 'Listening seul', R: 'Reading seul' };
  const recipe = MINI_RECIPES[kind];
  const nL = recipe.filter((r) => r.part <= 4).reduce((n, r) => n + r.questions, 0);
  const nR = recipe.filter((r) => r.part >= 5).reduce((n, r) => n + r.questions, 0);

  const start = () => {
    const r = buildMini(kind, attempts);
    startSession({ mode: 'mini', label: `Mini-test ${labels[kind].toLowerCase()}`, itemIds: r.itemIds, readingMinutes: r.readingMinutes, immediateFeedback: false });
    navigate('/toeic/session');
  };

  return (
    <div>
      <PageHead title="Mini-test chronométré" sub="Environ 30 questions, corrigées à la fin, avec un score estimé." />
      <ActiveWarning />
      <div className="card">
        <div className="seg" role="group" aria-label="Type de mini-test">
          {(Object.keys(labels) as MiniKind[]).map((k) => (
            <button key={k} className={k === kind ? 'on' : ''} onClick={() => setKind(k)}>{labels[k]}</button>
          ))}
        </div>
        <ul style={{ marginTop: 16 }}>
          {nL > 0 && <li><b>Listening : {nL} questions</b> (parties {recipe.filter((r) => r.part <= 4).map((r) => r.part).join(', ')}). Chaque audio n’est joué <b>qu’une fois</b> ; après l’écoute, vous avez 6 s (parties 1-2) ou 10 s par question (parties 3-4) pour répondre, puis on passe automatiquement. Pas de retour en arrière.</li>}
          {nR > 0 && <li><b>Reading : environ {nR} questions en ≈ {Math.ceil(nR * 0.75)} minutes</b> (même rythme que l’examen : 75 min pour 100 questions). Navigation libre entre les questions.</li>}
          <li>Durée totale indicative : ≈ 20 à 25 minutes. Les questions jamais vues sont choisies en priorité.</li>
        </ul>
        <button className="primary" onClick={start}>Commencer le mini-test</button>
      </div>
    </div>
  );
}

export function ExamPage() {
  const attempts = useStore((s) => s.attempts);
  const startSession = useStore((s) => s.startSession);
  const preview = useMemo(() => buildExam(attempts), [attempts]);

  const start = () => {
    const r = buildExam(attempts);
    startSession({ mode: 'examen', label: 'Examen blanc complet', itemIds: r.itemIds, readingMinutes: 75, immediateFeedback: false });
    navigate('/toeic/session');
  };

  return (
    <div>
      <PageHead title="Examen blanc complet" sub="200 questions · environ 2 heures · corrigé à la fin." />
      <ActiveWarning />
      <div className="card">
        <h2>Déroulement</h2>
        <ol>
          <li><b>Listening (≈ 45 min, 100 questions)</b> : parties 1 à 4. Chaque audio est joué une seule fois, au rythme de l’examen, sans retour en arrière.</li>
          <li>Écran de transition : le chronomètre du Reading démarre quand vous cliquez.</li>
          <li><b>Reading (75 min, 100 questions)</b> : parties 5 à 7, navigation libre. La copie est rendue automatiquement à la fin du temps.</li>
        </ol>
        <p className="muted small">Conseils : casque ou écouteurs, téléphone loin, pas de pause. Si vous fermez la page, la séance reprend où vous en étiez (le chronomètre du Reading continue de tourner).</p>
        {preview.warnings.length > 0 && (
          <div className="notice warn">
            La banque ne contient pas encore assez de questions pour un examen tout à fait complet :
            <ul style={{ margin: '0.3rem 0 0' }}>{preview.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          </div>
        )}
        <p className="small muted">La banque actuelle permet environ un examen complet sans répétition ; les examens suivants réutilisent en priorité les questions les moins vues. Ajoutez des questions pour plus de variété (voir « Banque de questions »).</p>
        <button className="primary" onClick={start}>Commencer l’examen blanc</button>
      </div>
    </div>
  );
}
