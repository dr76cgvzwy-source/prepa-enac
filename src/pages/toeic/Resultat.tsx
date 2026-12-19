import { useMemo, useState } from 'react';
import type { Part } from '../../data/types';
import { isListening, PART_LABELS } from '../../data/types';
import { QUESTION_BY_ID } from '../../data/bank';
import { MODE_LABELS, useStore } from '../../lib/store';
import { formatDateTime, formatDuration } from '../../lib/dates';
import { pct } from '../../lib/stats';
import { reliabilityLabel, percentNeededFor } from '../../lib/scoring';
import { GraphicView, Passages, QuestionBlock, Scene, Transcript } from '../../components/QuestionViews';
import { Empty, PageHead, Stat } from '../../components/ui';

export default function ResultatPage({ id }: { id: string }) {
  const session = useStore((s) => s.sessions.find((x) => x.id === id));
  const allAttempts = useStore((s) => s.attempts);
  const target = useStore((s) => s.settings.toeicTarget);
  const [filter, setFilter] = useState<'erreurs' | 'toutes'>('erreurs');
  const attempts = useMemo(() => allAttempts.filter((a) => a.sessionId === id), [allAttempts, id]);

  if (!session) return <div className="card"><Empty>Séance introuvable. <a href="#/toeic">Retour</a></Empty></div>;

  const shown = attempts.filter((a) => filter === 'toutes' || !a.correct);
  const parts = Object.entries(session.byPart).map(([p, t]) => ({ part: Number(p) as Part, ...t! }));
  const e = session.estimate;
  const need = percentNeededFor(target);

  return (
    <div>
      <PageHead title={`Résultats · ${MODE_LABELS[session.mode]}`} sub={`${session.label} · ${formatDateTime(session.finishedAt)} · durée ${formatDuration(session.durationMs)}`}>
        <a className="btn" href="#/toeic">Tableau de bord</a>
        <a className="btn primary" href="#/toeic/revision">Réviser mes erreurs</a>
      </PageHead>

      <div className="grid grid-4" style={{ marginBottom: '1rem' }}>
        <Stat label="Bonnes réponses" value={`${session.correct}/${session.total}`} sub={`${pct(session.correct, session.total)} %`} />
        {e && (
          <>
            <Stat label="Score estimé" value={e.total ?? '—'} sub={e.total !== undefined ? `/990 · ${reliabilityLabel(session.total)}` : 'une seule section'} />
            <Stat label="Listening estimé" value={e.listening ?? '—'} sub={session.listening.total ? `/495 · ${session.listening.correct}/${session.listening.total}` : 'non testé'} />
            <Stat label="Reading estimé" value={e.reading ?? '—'} sub={session.reading.total ? `/495 · ${session.reading.correct}/${session.reading.total}` : 'non testé'} />
          </>
        )}
      </div>
      {e && <p className="small muted">Conversion approximative, ramenée sur 100 questions par section. Pour viser {target}, il faut environ {need} % de bonnes réponses.</p>}

      <div className="card">
        <h2>Par partie</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Partie</th><th className="num">Bonnes réponses</th><th className="num">Taux</th></tr></thead>
            <tbody>
              {parts.map((p) => (
                <tr key={p.part}>
                  <td>{PART_LABELS[p.part]}</td>
                  <td className="num">{p.correct}/{p.total}</td>
                  <td className="num">
                    {pct(p.correct, p.total)} %{' '}
                    {pct(p.correct, p.total) >= need ? <span className="badge good">✓ niveau visé</span> : <span className="badge warn">▲ à travailler</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted" style={{ marginTop: 8 }}>Les questions ratées ont été ajoutées au carnet d’erreurs (révision dès demain) et leur vocabulaire à la liste de mots.</p>
      </div>

      <div className="card">
        <div className="row between">
          <h2 style={{ margin: 0 }}>Correction</h2>
          <div className="seg">
            <button className={filter === 'erreurs' ? 'on' : ''} onClick={() => setFilter('erreurs')}>Erreurs ({attempts.filter((a) => !a.correct).length})</button>
            <button className={filter === 'toutes' ? 'on' : ''} onClick={() => setFilter('toutes')}>Toutes ({attempts.length})</button>
          </div>
        </div>
        {shown.length === 0 && <Empty>Aucune erreur : bravo !</Empty>}
        {shown.map((a) => {
          const found = QUESTION_BY_ID.get(a.questionId);
          if (!found) return null;
          const { q, item } = found;
          const number = attempts.indexOf(a) + 1;
          return (
            <div key={a.questionId} style={{ borderTop: '1px solid var(--border)', paddingTop: '0.8rem', marginTop: '0.8rem' }}>
              <div className="small muted">{PART_LABELS[item.part]} · {item.theme}</div>
              <QuestionBlock item={item} q={q} number={number} chosen={a.chosen} reveal />
              {(item.part === 1 || isListening(item.part) || item.passages) && (
                <details>
                  <summary>{isListening(item.part) ? 'Transcription' : 'Document'}{item.part === 1 ? ' et photo' : ''}</summary>
                  {item.part === 1 && <Scene item={item} />}
                  {item.graphic && <GraphicView item={item} />}
                  {isListening(item.part) ? <Transcript item={item} /> : <Passages item={item} />}
                </details>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
