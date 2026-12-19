import { useMemo, useState } from 'react';
import { PART_SHORT } from '../../data/types';
import { QUESTION_BY_ID } from '../../data/bank';
import { useStore } from '../../lib/store';
import { navigate } from '../../lib/router';
import { buildRevision, dueQuestionIds } from '../../lib/testBuilder';
import { boxLabel, isDue, MASTERED_BOX } from '../../lib/srs';
import { formatDate, todayStr } from '../../lib/dates';
import { downloadText, toCSV } from '../../lib/files';
import { ConfirmButton, Empty, PageHead, Stat } from '../../components/ui';

export function RevisionPage() {
  const srs = useStore((s) => s.srs);
  const vocab = useStore((s) => s.vocab);
  const startSession = useStore((s) => s.startSession);
  const removeSrsCard = useStore((s) => s.removeSrsCard);
  const [limit, setLimit] = useState(20);
  const [showAll, setShowAll] = useState(false);

  const due = dueQuestionIds(srs);
  const cards = Object.entries(srs).filter(([qid]) => QUESTION_BY_ID.has(qid));
  const mastered = cards.filter(([, c]) => c.box >= MASTERED_BOX).length;
  const dueVocab = Object.values(vocab).filter((v) => isDue(v));
  const nextDue = cards.filter(([, c]) => c.box < MASTERED_BOX && c.due > todayStr()).map(([, c]) => c.due).sort()[0];

  const start = () => {
    const r = buildRevision(srs, limit);
    if (!r.itemIds.length) return;
    startSession({ mode: 'revision', label: `Révision de ${r.questionFilter!.length} question(s)`, itemIds: r.itemIds, questionFilter: r.questionFilter, immediateFeedback: true });
    navigate('/toeic/session');
  };

  const list = showAll ? cards : cards.filter(([, c]) => c.box < MASTERED_BOX);

  return (
    <div>
      <PageHead title="Révision espacée" sub="Chaque erreur revient le lendemain, puis à intervalles croissants (3, 7, 14, 30, 60 jours) tant que vous répondez juste." />
      <div className="grid grid-4" style={{ marginBottom: '1rem' }}>
        <Stat label="Questions à revoir aujourd’hui" value={due.length} sub={nextDue && !due.length ? `prochaine : ${formatDate(nextDue)}` : undefined} />
        <Stat label="Carnet d’erreurs" value={cards.length} sub={`${mastered} maîtrisée${mastered > 1 ? 's' : ''}`} />
        <Stat label="Mots à revoir aujourd’hui" value={dueVocab.length} sub={`${Object.keys(vocab).length} mots dans la liste`} />
        <div className="stat stack">
          <a className="btn" href="#/toeic/vocabulaire">Liste de vocabulaire</a>
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <h2>Questions ratées</h2>
          {due.length ? (
            <div className="row">
              <label>Nombre maximum
                <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
                  {[10, 20, 40, 100].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <button className="primary" style={{ alignSelf: 'flex-end' }} onClick={start}>Réviser {Math.min(limit, due.length)} question{due.length > 1 ? 's' : ''}</button>
            </div>
          ) : (
            <Empty>{cards.length ? 'Rien à revoir aujourd’hui. Revenez demain !' : 'Aucune erreur enregistrée pour l’instant.'}</Empty>
          )}
        </div>
        <VocabReview />
      </div>

      {cards.length > 0 && (
        <div className="card">
          <div className="row between">
            <h2 style={{ margin: 0 }}>Carnet d’erreurs</h2>
            <label className="row" style={{ flexDirection: 'row' }}><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> afficher aussi les questions maîtrisées</label>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Question</th><th>Partie</th><th>État</th><th>Prochaine révision</th><th className="num">Erreurs</th><th></th></tr></thead>
              <tbody>
                {list.sort((a, b) => (a[1].due || '9').localeCompare(b[1].due || '9')).map(([qid, c]) => {
                  const { q, item } = QUESTION_BY_ID.get(qid)!;
                  const text = q.prompt ?? item.scene ?? item.theme;
                  return (
                    <tr key={qid}>
                      <td>{text.length > 90 ? text.slice(0, 90) + '…' : text}</td>
                      <td>{PART_SHORT[item.part]}</td>
                      <td>{boxLabel(c.box)}</td>
                      <td>{c.due ? formatDate(c.due) : '—'} {isDue(c) && <span className="badge accent">à revoir</span>}</td>
                      <td className="num">{c.lapses}</td>
                      <td><ConfirmButton onConfirm={() => removeSrsCard(qid)} label="Retirer ?">Retirer</ConfirmButton></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function VocabReview() {
  const vocab = useStore((s) => s.vocab);
  const reviewVocab = useStore((s) => s.reviewVocab);
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState(0);
  const due = useMemo(() => Object.values(vocab).filter((v) => isDue(v)).sort((a, b) => a.due.localeCompare(b.due)), [vocab]);
  const card = due[0];

  const grade = (known: boolean) => {
    reviewVocab(card.id, known);
    setRevealed(false);
    setDone((n) => n + 1);
  };

  return (
    <div className="card">
      <h2>Vocabulaire</h2>
      {!card ? (
        <Empty>{done ? `Terminé : ${done} mot${done > 1 ? 's' : ''} revu${done > 1 ? 's' : ''}.` : 'Aucun mot à revoir aujourd’hui.'}</Empty>
      ) : (
        <>
          <div className="small muted">{due.length} mot{due.length > 1 ? 's' : ''} à revoir</div>
          <div className="flashcard">
            <div>{card.en}</div>
            {revealed && <div className="fr">{card.fr}</div>}
            {revealed && card.note && <div className="small muted">{card.note}</div>}
          </div>
          {!revealed ? (
            <button className="primary" style={{ width: '100%' }} onClick={() => setRevealed(true)}>Voir la traduction</button>
          ) : (
            <div className="grid grid-2">
              <button onClick={() => grade(false)}>✗ À revoir</button>
              <button className="primary" onClick={() => grade(true)}>✓ Je savais</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function VocabPage() {
  const vocab = useStore((s) => s.vocab);
  const addVocab = useStore((s) => s.addVocab);
  const deleteVocab = useStore((s) => s.deleteVocab);
  const [en, setEn] = useState('');
  const [fr, setFr] = useState('');
  const [note, setNote] = useState('');
  const [query, setQuery] = useState('');
  const list = Object.values(vocab)
    .filter((v) => !query || `${v.en} ${v.fr}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => a.en.localeCompare(b.en));

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!en.trim() || !fr.trim()) return;
    addVocab(en, fr, note.trim() || undefined, 'ajout manuel');
    setEn(''); setFr(''); setNote('');
  };

  const exportCsv = () =>
    downloadText('vocabulaire-toeic.csv', toCSV(['anglais', 'français', 'note', 'boîte', 'prochaine révision'], list.map((v) => [v.en, v.fr, v.note ?? '', v.box + 1, v.due])), 'text/csv');

  return (
    <div>
      <PageHead title="Liste de vocabulaire" sub="Les mots des questions ratées s’ajoutent automatiquement. Vous pouvez aussi en ajouter.">
        <button onClick={exportCsv} disabled={!list.length}>Exporter (CSV)</button>
      </PageHead>
      <form className="card form-grid" onSubmit={add}>
        <label>Anglais<input value={en} onChange={(e) => setEn(e.target.value)} placeholder="to postpone" /></label>
        <label>Français<input value={fr} onChange={(e) => setFr(e.target.value)} placeholder="reporter" /></label>
        <label>Note (facultatif)<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="exemple, contexte…" /></label>
        <button className="primary" type="submit">Ajouter</button>
      </form>
      <div className="card">
        <input placeholder="Rechercher…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ marginBottom: 10, width: '100%' }} />
        {list.length === 0 ? <Empty>Aucun mot pour l’instant.</Empty> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Anglais</th><th>Français</th><th>Révision</th><th></th></tr></thead>
              <tbody>
                {list.map((v) => (
                  <tr key={v.id}>
                    <td><b>{v.en}</b>{v.note && <div className="small muted">{v.note}</div>}</td>
                    <td>{v.fr}</td>
                    <td className="small">{boxLabel(v.box)}{v.due && ` · ${formatDate(v.due)}`}</td>
                    <td><ConfirmButton onConfirm={() => deleteVocab(v.id)} label="Supprimer ?">✕</ConfirmButton></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
