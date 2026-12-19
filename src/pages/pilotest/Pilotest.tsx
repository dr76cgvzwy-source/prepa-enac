import { useMemo, useRef, useState } from 'react';
import { EPREUVE_LABELS, uid, useStore, type Epreuve, type PilotestCategory, type PilotestSession, type ScoreUnit } from '../../lib/store';
import { formatDate, todayStr, parseDateStr } from '../../lib/dates';
import { downloadText, parseCSV, parseDateInput, parseNum, readFile, toCSV } from '../../lib/files';
import { categoryStats, normalized, PILOTEST_CSV_HEADER, rollingAverage, ROLLING, weakCategories } from '../../lib/pilotest';
import { LineChart } from '../../components/Charts';
import { ConfirmButton, Empty, PageHead } from '../../components/ui';

const UNIT_LABELS: Record<ScoreUnit, string> = { '%': '%', points: 'points', percentile: 'percentile' };
const FEELINGS = ['', '😣 très difficile', '😕 difficile', '😐 moyen', '🙂 bien', '😄 très bien'];

const fmt = (n: number | undefined, unit?: ScoreUnit) =>
  n === undefined ? '—' : `${Math.round(n * 10) / 10}${unit === '%' ? ' %' : unit === 'percentile' ? 'ᵉ pct' : unit === 'points' ? ' pts' : ''}`;

type Draft = {
  date: string; categoryId: string; testName: string; score: string; unit: ScoreUnit; maxScore: string;
  durationMin: string; difficulty: string; feeling: string; comment: string;
};

const emptyDraft = (cat?: PilotestCategory): Draft => ({
  date: todayStr(), categoryId: cat?.id ?? '', testName: '', score: '', unit: cat?.unit ?? '%',
  maxScore: cat?.maxPoints ? String(cat.maxPoints) : '', durationMin: '', difficulty: '', feeling: '', comment: '',
});

export default function PilotestPage() {
  const { categories, sessions } = useStore((s) => s.pilotest);
  const { addPilotestSession, updatePilotestSession, deletePilotestSession } = useStore.getState();
  const active = categories.filter((c) => !c.archived);
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(active[0]));
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  const formRef = useRef<HTMLFormElement>(null);

  const stats = useMemo(() => active.map((c) => categoryStats(c, sessions)), [active, sessions]);
  const weak = useMemo(() => weakCategories(categories, sessions), [categories, sessions]);
  const catById = new Map(categories.map((c) => [c.id, c]));

  const setCat = (id: string) => {
    const c = catById.get(id);
    setDraft((d) => ({ ...d, categoryId: id, unit: c?.unit ?? d.unit, maxScore: c?.maxPoints ? String(c.maxPoints) : d.maxScore }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const score = parseNum(draft.score);
    if (!draft.categoryId) return setError('Choisissez une catégorie (ou créez-en une plus bas).');
    if (score === undefined) return setError('Le score est obligatoire.');
    if ((draft.unit === '%' || draft.unit === 'percentile') && (score < 0 || score > 100)) return setError('Un pourcentage ou un percentile doit être entre 0 et 100.');
    const s: Omit<PilotestSession, 'id'> = {
      date: draft.date, categoryId: draft.categoryId, testName: draft.testName.trim() || undefined, score, unit: draft.unit,
      maxScore: draft.unit === 'points' ? parseNum(draft.maxScore) : undefined,
      durationMin: parseNum(draft.durationMin), difficulty: draft.difficulty.trim() || undefined,
      feeling: draft.feeling ? Number(draft.feeling) : undefined, comment: draft.comment.trim() || undefined,
    };
    if (editing) updatePilotestSession(editing, s);
    else addPilotestSession(s);
    setEditing(null);
    setError('');
    setDraft({ ...emptyDraft(catById.get(draft.categoryId)), date: draft.date, testName: draft.testName });
  };

  const edit = (s: PilotestSession) => {
    setEditing(s.id);
    setDraft({
      date: s.date, categoryId: s.categoryId, testName: s.testName ?? '', score: String(s.score), unit: s.unit,
      maxScore: s.maxScore ? String(s.maxScore) : '', durationMin: s.durationMin ? String(s.durationMin) : '',
      difficulty: s.difficulty ?? '', feeling: s.feeling ? String(s.feeling) : '', comment: s.comment ?? '',
    });
    formRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const list = [...sessions].filter((s) => !filter || s.categoryId === filter).sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div>
      <PageHead title="Suivi Pilotest" sub="Saisie manuelle de vos séances Pilotest (aucune connexion au site). Un score plus élevé = meilleure performance." />

      <form ref={formRef} className="card" onSubmit={submit}>
        <h2>{editing ? 'Modifier la séance' : 'Nouvelle séance'}</h2>
        <div className="form-grid">
          <label>Date<input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} required /></label>
          <label>Catégorie
            <select value={draft.categoryId} onChange={(e) => setCat(e.target.value)}>
              <option value="">— choisir —</option>
              {active.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label>Test (nom Pilotest)<input value={draft.testName} onChange={(e) => setDraft({ ...draft, testName: e.target.value })} placeholder="facultatif" /></label>
          <label>Score<input inputMode="decimal" value={draft.score} onChange={(e) => setDraft({ ...draft, score: e.target.value })} required /></label>
          <label>Unité
            <select value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value as ScoreUnit })}>
              {(Object.keys(UNIT_LABELS) as ScoreUnit[]).map((u) => <option key={u} value={u}>{UNIT_LABELS[u]}</option>)}
            </select>
          </label>
          {draft.unit === 'points' && (
            <label>Score maximum<input inputMode="decimal" value={draft.maxScore} onChange={(e) => setDraft({ ...draft, maxScore: e.target.value })} placeholder="pour comparer en %" /></label>
          )}
          <label>Durée (min)<input inputMode="decimal" value={draft.durationMin} onChange={(e) => setDraft({ ...draft, durationMin: e.target.value })} /></label>
          <label>Difficulté<input value={draft.difficulty} onChange={(e) => setDraft({ ...draft, difficulty: e.target.value })} placeholder="ex. niveau 3" /></label>
          <label>Ressenti
            <select value={draft.feeling} onChange={(e) => setDraft({ ...draft, feeling: e.target.value })}>
              {FEELINGS.map((f, i) => <option key={i} value={i ? String(i) : ''}>{f || '—'}</option>)}
            </select>
          </label>
          <label style={{ gridColumn: '1 / -1' }}>Commentaire<input value={draft.comment} onChange={(e) => setDraft({ ...draft, comment: e.target.value })} /></label>
        </div>
        {error && <div className="notice bad" style={{ marginTop: 12, marginBottom: 0 }}>{error}</div>}
        <div className="row" style={{ marginTop: 12 }}>
          <button className="primary" type="submit">{editing ? 'Enregistrer les modifications' : 'Ajouter la séance'}</button>
          {editing && <button type="button" onClick={() => { setEditing(null); setDraft(emptyDraft(active[0])); }}>Annuler</button>}
        </div>
      </form>

      <div className="card">
        <h2>À travailler en priorité</h2>
        {sessions.length === 0 ? (
          <Empty>Les catégories faibles ou en baisse apparaîtront ici après quelques séances.</Empty>
        ) : weak.length === 0 ? (
          <p>✓ Aucune catégorie ne se détache comme faible ou en baisse.</p>
        ) : (
          <ul className="stack" style={{ paddingLeft: 0, listStyle: 'none', margin: 0 }}>
            {weak.map((w) => (
              <li key={w.categoryId} className="row">
                <span className="badge warn">▲ priorité</span>
                <b>{w.name}</b>
                <span className="small muted">{w.reasons.join(' · ')}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="small muted" style={{ marginTop: 8 }}>Ce classement alimentera le planning quotidien (module 2).</p>
      </div>

      <h2>Évolution par catégorie</h2>
      <div className="grid grid-2">
        {stats.map((s) => {
          const isWeak = weak.some((w) => w.categoryId === s.category.id && s.n > 0);
          const pts = s.sessions.map((x, i) => ({ t: parseDateStr(x.date).getTime() + i * 1000, y: s.normalizable ? s.values[i]! : x.score, note: x.testName }));
          const avg = rollingAverage(pts.map((p) => p.y));
          const ys = pts.map((p) => p.y);
          const yMax = s.normalizable ? 100 : Math.max(10, Math.ceil(Math.max(...ys, 0) * 1.1));
          const unit = s.normalizable ? '%' : s.category.unit;
          return (
            <div className="card" key={s.category.id}>
              <div className="row between">
                <h3 style={{ margin: 0 }}>{s.category.name}</h3>
                {isWeak && <span className="badge warn">▲ à travailler</span>}
                {s.trend !== undefined && s.trend > 1 && <span className="badge good">↗ en progrès</span>}
              </div>
              <div className="small muted" style={{ margin: '4px 0 8px' }}>
                {s.n} séance{s.n > 1 ? 's' : ''}
                {s.last && ` · dernière : ${fmt(s.last.score, s.last.unit)} le ${formatDate(s.last.date)}`}
                {s.best && ` · meilleure : ${fmt(s.best.score, s.best.unit)}`}
                {s.level !== undefined && ` · moyenne des ${Math.min(ROLLING, s.n)} dernières : ${Math.round(s.level)} %`}
              </div>
              {s.n === 0 ? <Empty>Aucune séance.</Empty> : (
                <LineChart
                  ariaLabel={`Évolution ${s.category.name}`}
                  height={170}
                  yMin={0} yMax={yMax} yTicks={s.normalizable ? [0, 50, 100] : [0, Math.round(yMax / 2), yMax]}
                  formatY={(n) => fmt(n, unit)}
                  series={[
                    { key: 'score', label: s.normalizable ? 'Score (%)' : `Score (${UNIT_LABELS[s.category.unit]})`, color: 'var(--series-1)', points: pts },
                    { key: 'avg', label: `Moyenne glissante (${ROLLING})`, color: 'var(--series-2)', points: pts.map((p, i) => ({ t: p.t, y: avg[i] })) },
                  ]}
                />
              )}
              {!s.normalizable && s.n > 0 && s.category.unit === 'points' && (
                <p className="small muted">Renseignez un score maximum (catégorie ou séance) pour comparer cette catégorie aux autres en %.</p>
              )}
            </div>
          );
        })}
      </div>

      <div className="card">
        <div className="row between">
          <h2 style={{ margin: 0 }}>Toutes les séances</h2>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Toutes les catégories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        {list.length === 0 ? <Empty>Aucune séance enregistrée.</Empty> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Catégorie</th><th>Test</th><th className="num">Score</th><th className="num">Durée</th><th>Ressenti</th><th>Commentaire</th><th></th></tr></thead>
              <tbody>
                {list.map((s) => {
                  const cat = catById.get(s.categoryId);
                  const norm = normalized(s, cat);
                  return (
                    <tr key={s.id}>
                      <td>{formatDate(s.date)}</td>
                      <td>{cat?.name ?? '(supprimée)'}</td>
                      <td>{s.testName ?? ''}{s.difficulty && <div className="small muted">{s.difficulty}</div>}</td>
                      <td className="num">{fmt(s.score, s.unit)}{s.unit === 'points' && norm !== undefined && <div className="small muted">{Math.round(norm)} %</div>}</td>
                      <td className="num">{s.durationMin ? `${s.durationMin} min` : ''}</td>
                      <td className="small">{s.feeling ? FEELINGS[s.feeling] : ''}</td>
                      <td className="small">{s.comment ?? ''}</td>
                      <td className="row" style={{ flexWrap: 'nowrap' }}>
                        <button className="small" onClick={() => edit(s)}>Modifier</button>
                        <ConfirmButton onConfirm={() => deletePilotestSession(s.id)} label="Supprimer ?">✕</ConfirmButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CategoriesEditor />
      <CsvTools />
    </div>
  );
}

function CategoriesEditor() {
  const { categories, sessions } = useStore((s) => s.pilotest);
  const setCategories = useStore((s) => s.setPilotestCategories);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<ScoreUnit>('%');
  const [max, setMax] = useState('');

  const update = (id: string, p: Partial<PilotestCategory>) => setCategories(categories.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCategories([...categories, { id: uid(), name: name.trim(), unit, maxPoints: unit === 'points' ? parseNum(max) : undefined }]);
    setName(''); setMax('');
  };

  return (
    <div className="card">
      <h2>Catégories</h2>
      <p className="small muted">Les six catégories de départ sont des exemples : renommez-les, archivez-les ou ajoutez celles des tests Pilotest que vous utilisez.</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Nom</th><th>Épreuve (planning)</th><th>Unité par défaut</th><th>Score max (points)</th><th className="num">Séances</th><th></th></tr></thead>
          <tbody>
            {categories.map((c) => {
              const n = sessions.filter((s) => s.categoryId === c.id).length;
              return (
                <tr key={c.id} style={{ opacity: c.archived ? 0.55 : 1 }}>
                  <td><input value={c.name} onChange={(e) => update(c.id, { name: e.target.value })} aria-label="Nom de la catégorie" /></td>
                  <td>
                    <select value={c.epreuve ?? 'psy1'} onChange={(e) => update(c.id, { epreuve: e.target.value as Epreuve })} aria-label="Épreuve concernée">
                      {Object.entries(EPREUVE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                  <td>
                    <select value={c.unit} onChange={(e) => update(c.id, { unit: e.target.value as ScoreUnit })} aria-label="Unité">
                      {(Object.keys(UNIT_LABELS) as ScoreUnit[]).map((u) => <option key={u} value={u}>{UNIT_LABELS[u]}</option>)}
                    </select>
                  </td>
                  <td>{c.unit === 'points' && <input inputMode="decimal" style={{ width: 90 }} value={c.maxPoints ?? ''} onChange={(e) => update(c.id, { maxPoints: parseNum(e.target.value) })} aria-label="Score maximum" />}</td>
                  <td className="num">{n}</td>
                  <td className="row" style={{ flexWrap: 'nowrap' }}>
                    <button className="small" onClick={() => update(c.id, { archived: !c.archived })}>{c.archived ? 'Réactiver' : 'Archiver'}</button>
                    {n === 0 && <ConfirmButton onConfirm={() => setCategories(categories.filter((x) => x.id !== c.id))} label="Supprimer ?">✕</ConfirmButton>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <form className="form-grid" style={{ marginTop: 12 }} onSubmit={add}>
        <label>Nouvelle catégorie<input value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Tracking" /></label>
        <label>Unité
          <select value={unit} onChange={(e) => setUnit(e.target.value as ScoreUnit)}>
            {(Object.keys(UNIT_LABELS) as ScoreUnit[]).map((u) => <option key={u} value={u}>{UNIT_LABELS[u]}</option>)}
          </select>
        </label>
        {unit === 'points' && <label>Score max<input inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} /></label>}
        <button type="submit">Ajouter la catégorie</button>
      </form>
    </div>
  );
}

function CsvTools() {
  const { categories, sessions } = useStore((s) => s.pilotest);
  const { setPilotestCategories, importPilotestSessions } = useStore.getState();
  const [msg, setMsg] = useState<{ kind: 'good' | 'bad'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const catById = new Map(categories.map((c) => [c.id, c]));

  const exportCsv = () => {
    const rows = [...sessions].sort((a, b) => a.date.localeCompare(b.date)).map((s) => [
      s.date, catById.get(s.categoryId)?.name ?? '', s.testName ?? '', String(s.score).replace('.', ','), s.unit,
      s.maxScore ?? '', s.durationMin ?? '', s.difficulty ?? '', s.feeling ?? '', s.comment ?? '',
    ]);
    downloadText(`pilotest-${todayStr()}.csv`, toCSV(PILOTEST_CSV_HEADER, rows), 'text/csv');
  };

  const importCsv = async (file: File) => {
    try {
      const rows = parseCSV(await readFile(file));
      if (rows.length < 2) throw new Error('Fichier vide.');
      const head = rows[0].map((h) => h.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
      const col = (name: string) => head.indexOf(name);
      if (col('date') < 0 || col('categorie') < 0 || col('score') < 0) throw new Error('Colonnes attendues : date, categorie, score (voir le modèle).');
      const cats = [...categories];
      const out: Omit<PilotestSession, 'id'>[] = [];
      let skipped = 0;
      for (const r of rows.slice(1)) {
        const get = (n: string) => (col(n) >= 0 ? r[col(n)]?.trim() : undefined);
        const date = parseDateInput(get('date') ?? '');
        const score = parseNum(get('score'));
        const catName = get('categorie');
        if (!date || score === undefined || !catName) { skipped++; continue; }
        const unitRaw = (get('unite') ?? '%').toLowerCase();
        const unit: ScoreUnit = unitRaw.startsWith('point') || unitRaw === 'pts' ? 'points' : unitRaw.startsWith('perc') ? 'percentile' : '%';
        let cat = cats.find((c) => c.name.toLowerCase() === catName.toLowerCase());
        if (!cat) {
          cat = { id: uid(), name: catName, unit };
          cats.push(cat);
        }
        out.push({
          date, categoryId: cat.id, score, unit, testName: get('test') || undefined, maxScore: parseNum(get('score_max')),
          durationMin: parseNum(get('duree_min')), difficulty: get('difficulte') || undefined,
          feeling: parseNum(get('ressenti')), comment: get('commentaire') || undefined,
        });
      }
      if (cats.length !== categories.length) setPilotestCategories(cats);
      importPilotestSessions(out);
      setMsg({ kind: 'good', text: `${out.length} séance(s) importée(s)${skipped ? `, ${skipped} ligne(s) ignorée(s) (date, catégorie ou score illisible)` : ''}.` });
    } catch (e) {
      setMsg({ kind: 'bad', text: (e as Error).message });
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const template = () =>
    downloadText('modele-pilotest.csv', toCSV(PILOTEST_CSV_HEADER, [['2027-02-01', 'Calcul mental', 'Nom du test', '72', '%', '', '10', 'niveau 2', '4', 'exemple à remplacer']]), 'text/csv');

  return (
    <div className="card">
      <h2>Import / export CSV</h2>
      <p className="small muted">
        Format d’import : une ligne par séance, colonnes <code>{PILOTEST_CSV_HEADER.join(';')}</code> (séparateur « ; » ou « , »).
        Seules date, categorie et score sont obligatoires ; les catégories inconnues sont créées. Si Pilotest propose un export, il faudra peut-être renommer ses colonnes.
      </p>
      <div className="row">
        <button onClick={exportCsv} disabled={!sessions.length}>Exporter mes séances</button>
        <button onClick={template}>Télécharger un modèle</button>
        <label className="btn" style={{ flexDirection: 'row', color: 'var(--text)' }}>
          Importer un CSV…
          <input ref={fileRef} type="file" accept=".csv,text/csv" style={{ display: 'none' }} onChange={(e) => e.target.files?.[0] && importCsv(e.target.files[0])} />
        </label>
      </div>
      {msg && <div className={`notice ${msg.kind}`} style={{ marginTop: 12, marginBottom: 0 }}>{msg.text}</div>}
    </div>
  );
}
