import { useState } from 'react';
import { useStore } from '../../lib/store';
import { formatDate, todayStr } from '../../lib/dates';
import { downloadText, parseNum, toCSV } from '../../lib/files';
import { scoreSeries } from '../../lib/stats';
import { ConfirmButton, Empty, PageHead } from '../../components/ui';
import { DIFFICULTY_LABELS, PART_LABELS, type Part } from '../../data/types';
import { BANK_ERRORS, ITEMS, countQuestions } from '../../data/bank';
import { EXAM_RECIPE } from '../../lib/testBuilder';

export function ScoresPage() {
  const external = useStore((s) => s.externalScores);
  const sessions = useStore((s) => s.sessions);
  const add = useStore((s) => s.addExternalScore);
  const del = useStore((s) => s.deleteExternalScore);
  const [date, setDate] = useState(todayStr());
  const [source, setSource] = useState('');
  const [L, setL] = useState('');
  const [R, setR] = useState('');
  const [T, setT] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const l = parseNum(L);
  const r = parseNum(R);
  const autoTotal = l !== undefined && r !== undefined ? l + r : undefined;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const total = autoTotal ?? parseNum(T);
    if (!source.trim()) return setError('Indiquez la source (ex. « Test officiel ETS n° 1 », « Livre Hachette test 2 »).');
    if (l !== undefined && (l < 5 || l > 495)) return setError('Le Listening doit être entre 5 et 495.');
    if (r !== undefined && (r < 5 || r > 495)) return setError('Le Reading doit être entre 5 et 495.');
    if (total === undefined || total < 10 || total > 990) return setError('Le total doit être entre 10 et 990 (ou renseignez Listening et Reading).');
    add({ date, source: source.trim(), listening: l, reading: r, total, note: note.trim() || undefined });
    setSource(''); setL(''); setR(''); setT(''); setNote(''); setError('');
  };

  const exportCsv = () => {
    const pts = scoreSeries(sessions, external);
    downloadText('scores-toeic.csv', toCSV(['date', 'origine', 'détail', 'listening', 'reading', 'total'],
      pts.map((p) => [p.date, p.source === 'appli' ? 'appli (estimation)' : 'externe', p.label, p.listening ?? '', p.reading ?? '', p.total ?? ''])), 'text/csv');
  };

  return (
    <div>
      <PageHead title="Scores externes" sub="Tests officiels d’entraînement, livres, sessions blanches de l’IUT… Ils s’ajoutent à la courbe du tableau de bord.">
        <button onClick={exportCsv}>Exporter tous les scores (CSV)</button>
      </PageHead>
      <form className="card" onSubmit={submit}>
        <div className="form-grid">
          <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
          <label className="span-2">Source<input value={source} onChange={(e) => setSource(e.target.value)} placeholder="ex. Test officiel ETS n° 1" /></label>
          <label>Listening /495<input inputMode="numeric" value={L} onChange={(e) => setL(e.target.value)} /></label>
          <label>Reading /495<input inputMode="numeric" value={R} onChange={(e) => setR(e.target.value)} /></label>
          <label>Total /990<input inputMode="numeric" value={autoTotal ?? T} disabled={autoTotal !== undefined} onChange={(e) => setT(e.target.value)} /></label>
          <label className="span-2">Note<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="conditions, remarques…" /></label>
          <button className="primary" type="submit">Enregistrer</button>
        </div>
        {error && <div className="notice bad" style={{ marginTop: 12, marginBottom: 0 }}>{error}</div>}
      </form>
      <div className="card">
        {external.length === 0 ? <Empty>Aucun score externe saisi.</Empty> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Source</th><th className="num">Listening</th><th className="num">Reading</th><th className="num">Total</th><th></th></tr></thead>
              <tbody>
                {[...external].sort((a, b) => b.date.localeCompare(a.date)).map((x) => (
                  <tr key={x.id}>
                    <td>{formatDate(x.date)}</td>
                    <td>{x.source}{x.note && <div className="small muted">{x.note}</div>}</td>
                    <td className="num">{x.listening ?? '—'}</td>
                    <td className="num">{x.reading ?? '—'}</td>
                    <td className="num"><b>{x.total}</b></td>
                    <td><ConfirmButton onConfirm={() => del(x.id)} label="Supprimer ?">✕</ConfirmButton></td>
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

export function BankPage() {
  const parts: Part[] = [1, 2, 3, 4, 5, 6, 7];
  const needed: Record<number, number> = {};
  for (const r of EXAM_RECIPE) needed[r.part] = (needed[r.part] ?? 0) + r.questions;
  return (
    <div>
      <PageHead title="Banque de questions" sub={`${countQuestions(ITEMS)} questions originales, écrites pour l’appli (aucun contenu ETS).`} />
      {BANK_ERRORS.length > 0 && (
        <div className="notice bad">
          <b>Problèmes dans les fichiers de questions</b> (ces éléments sont ignorés) :
          <ul>{BANK_ERRORS.slice(0, 30).map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Partie</th><th className="num">Éléments</th><th className="num">Questions</th><th className="num">Pour 1 examen</th><th>Difficulté</th><th>Thèmes</th></tr></thead>
            <tbody>
              {parts.map((p) => {
                const items = ITEMS.filter((it) => it.part === p);
                const byDiff = [1, 2, 3].map((d) => items.filter((it) => it.difficulty === d).length);
                const themes = [...new Set(items.map((it) => it.theme))];
                return (
                  <tr key={p}>
                    <td>{PART_LABELS[p]}</td>
                    <td className="num">{items.length}</td>
                    <td className="num">{countQuestions(items)}</td>
                    <td className="num">{needed[p]}</td>
                    <td className="small">{byDiff.map((n, i) => `${DIFFICULTY_LABELS[(i + 1) as 1 | 2 | 3]} ${n}`).join(' · ')}</td>
                    <td className="small">{themes.join(', ')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card">
        <h2>Ajouter des questions</h2>
        <p>Les questions sont dans le dossier <code>src/data/questions/</code>, au format JSON. Tout nouveau fichier <code>.json</code> placé dans ce dossier est chargé automatiquement au prochain lancement.</p>
        <p>Le plus simple : demander à Claude Code « ajoute 30 questions de Partie 5 sur les prépositions dans un fichier part5-extra.json », puis relancer l’appli. Le README décrit le format et la commande <code>npm run verifier</code> qui contrôle les fichiers.</p>
      </div>
    </div>
  );
}
