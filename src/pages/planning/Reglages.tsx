import { useRef, useState, type ReactNode } from 'react';
import { ConfirmButton, PageHead } from '../../components/ui';
import { formatDate, formatDateTime } from '../../lib/dates';
import { readFile } from '../../lib/files';
import { buildCalendar, parseIcs } from '../../lib/ics';
import { toMin } from '../../lib/planner';
import { EXCEPTION_MODES, type ExceptionMode, type PlanningSettings } from '../../lib/planTypes';
import { navigate } from '../../lib/router';
import { uid, useStore } from '../../lib/store';

const JOURS_JS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

function Field({ k, label, children, hint }: { k?: keyof PlanningSettings; label: string; children: ReactNode; hint?: string }) {
  const reviewed = useStore((s) => s.planning.settings.reviewed);
  const confirmed = useStore((s) => s.planning.settings.confirmed);
  const proposed = !!k && !reviewed && !confirmed.includes(k);
  return (
    <label>
      <span>
        {label} {proposed && <span className="badge warn" title="Valeur proposée : à vérifier">◆ proposé</span>}
      </span>
      {children}
      {hint && <span className="small muted">{hint}</span>}
    </label>
  );
}

function CalendarCard() {
  const cal = useStore((s) => s.planning.calendar);
  const keyword = useStore((s) => s.planning.settings.entrepriseKeyword);
  const setCalendar = useStore((s) => s.setCalendar);
  const update = useStore((s) => s.updatePlanningSettings);
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ kind: string; text: string } | null>(null);

  async function onFile(f: File) {
    try {
      const r = parseIcs(await readFile(f));
      if (!r.events.length) throw new Error('Aucun événement trouvé dans ce fichier.');
      const c = buildCalendar(r.events, f.name, keyword);
      const vals = Object.values(c.days);
      setCalendar(c);
      useStore.getState().resetToday();
      const extra = [r.recurring && `${r.recurring} événement(s) répétitif(s) ignoré(s)`, r.invalid && `${r.invalid} illisible(s)`].filter(Boolean).join(', ');
      setMsg({
        kind: 'good',
        text: `Calendrier importé : ${vals.filter((v) => v.kind === 'iut').length} jours de cours, ${vals.filter((v) => v.kind === 'entreprise').length} jours entreprise, du ${formatDate(c.from)} au ${formatDate(c.to)}.${extra ? ` (${extra})` : ''}`,
      });
    } catch (e) {
      setMsg({ kind: 'bad', text: (e as Error).message || 'Fichier illisible.' });
    }
    if (fileRef.current) fileRef.current.value = '';
  }

  return (
    <div className="card">
      <h2>1. Calendrier IUT / entreprise (.ics)</h2>
      <p className="small muted">
        Le fichier est lu sur cet ordinateur, rien n’est envoyé. L’appli ne garde que le type de chaque jour (cours ou entreprise) et les heures de début et de fin des cours : ni les intitulés, ni les salles, ni les noms.
        Réimportez le fichier si votre emploi du temps change.
      </p>
      {cal ? (
        <div className="notice good">
          <b>{cal.fileName}</b> : du {formatDate(cal.from)} au {formatDate(cal.to)}, importé le {formatDateTime(cal.importedAt)}.
        </div>
      ) : (
        <div className="notice warn">Aucun calendrier importé : le planning utilise la semaine type ci-dessous.</div>
      )}
      {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
      <div className="row">
        <label className="btn primary" style={{ flexDirection: 'row', color: '#fff' }}>
          📅 {cal ? 'Réimporter' : 'Importer'} un fichier .ics…
          <input ref={fileRef} type="file" accept=".ics,text/calendar" style={{ display: 'none' }} onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </label>
        {cal && <ConfirmButton onConfirm={() => setCalendar(null)} label="Retirer le calendrier ?">Retirer</ConfirmButton>}
      </div>
      <div className="form-grid" style={{ marginTop: 10 }}>
        <Field label="Titre des journées entreprise dans le .ics" hint="Avant l’import. Dans votre export IUT : « Entreprise ».">
          <input value={keyword} onChange={(e) => update({ entrepriseKeyword: e.target.value })} />
        </Field>
      </div>
    </div>
  );
}

function num(v: string, min = 0, max = 600) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
}

function HoursCard() {
  const s = useStore((st) => st.planning.settings);
  const update = useStore((st) => st.updatePlanningSettings);
  const toggle = (list: number[], d: number) => (list.includes(d) ? list.filter((x) => x !== d) : [...list, d].sort());
  return (
    <div className="card">
      <h2>2. Horaires et préférences</h2>
      {!s.reviewed && (
        <div className="notice warn">
          Les champs marqués <span className="badge warn">◆ proposé</span> sont des valeurs que vous ne m’aviez pas données : ajustez-les, puis cliquez sur « J’ai vérifié ».
        </div>
      )}
      {s.eveningStart && toMin(s.eveningEnd) - toMin(s.eveningStart) < 30 && (
        <div className="notice warn">L’heure limite ({s.eveningEnd}) laisse moins de 30 min après le début des révisions ({s.eveningStart}) : il ne restera presque rien le soir.</div>
      )}
      <div className="form-grid">
        <Field k="companyName" label="Nom de l’entreprise (affichage)"><input value={s.companyName} onChange={(e) => update({ companyName: e.target.value || 'Entreprise' })} /></Field>
        <Field k="workEnd" label={`Fin de journée (${s.companyName})`}><input type="time" value={s.workEnd} onChange={(e) => update({ workEnd: e.target.value })} /></Field>
        <Field k="commuteWork" label={`Trajet ${s.companyName} → maison (min)`}><input inputMode="numeric" value={s.commuteWork} onChange={(e) => update({ commuteWork: num(e.target.value, 0, 180) })} /></Field>
        <Field k="commuteIut" label="Trajet IUT → maison (min)"><input inputMode="numeric" value={s.commuteIut} onChange={(e) => update({ commuteIut: num(e.target.value, 0, 180) })} /></Field>
        <Field k="pauseAfter" label="Pause à l’arrivée (min)"><input inputMode="numeric" value={s.pauseAfter} onChange={(e) => update({ pauseAfter: num(e.target.value, 0, 180) })} /></Field>
        <Field k="eveningStart" label="Début des révisions le soir" hint="Course et dîner avant. Laissez vide pour réviser dès le retour.">
          <input type="time" value={s.eveningStart} onChange={(e) => update({ eveningStart: e.target.value })} />
        </Field>
        <Field k="eveningEnd" label="Fin des révisions au plus tard"><input type="time" value={s.eveningEnd} onChange={(e) => update({ eveningEnd: e.target.value })} /></Field>
        <Field k="dinner" label="Temps du dîner (min)"><input inputMode="numeric" value={s.dinner} onChange={(e) => update({ dinner: num(e.target.value, 0, 180) })} /></Field>
        <Field k="weekdayMinutes" label="Révision max en semaine (min)" hint="En 4 ou 5 blocs courts."><input inputMode="numeric" value={s.weekdayMinutes} onChange={(e) => update({ weekdayMinutes: num(e.target.value, 0, 300) })} /></Field>
        <Field k="saturdayStart" label="Début le samedi matin"><input type="time" value={s.saturdayStart} onChange={(e) => update({ saturdayStart: e.target.value })} /></Field>
        <Field k="saturdayMinutes" label="Révision le samedi (min)"><input inputMode="numeric" value={s.saturdayMinutes} onChange={(e) => update({ saturdayMinutes: num(e.target.value, 0, 480) })} /></Field>
        <Field k="blankDays" label="Jours de semaine sans événement dans le .ics" hint="Vacances scolaires : au travail ou libre ?">
          <select value={s.blankDays} onChange={(e) => update({ blankDays: e.target.value as PlanningSettings['blankDays'] })}>
            <option value="entreprise">Journée {s.companyName}</option>
            <option value="libre">Journée libre</option>
          </select>
        </Field>
      </div>
      <div style={{ marginTop: 12 }}>
        <div className="small muted" style={{ marginBottom: 4 }}>Jours de repos (aucune révision, aucune course)</div>
        <div className="seg">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <button key={d} className={s.restDays.includes(d) ? 'on' : ''} onClick={() => update({ restDays: toggle(s.restDays, d) })}>{JOURS_JS[d]}</button>
          ))}
        </div>
      </div>
      <details style={{ marginTop: 12 }}>
        <summary>Semaine type (utilisée hors de la période du calendrier importé)</summary>
        <div className="form-grid" style={{ marginTop: 8 }}>
          {[1, 2, 3, 4, 5].map((d) => (
            <Field key={d} label={JOURS_JS[d]}>
              <select value={s.typicalWeek[String(d)] ?? 'entreprise'} onChange={(e) => update({ typicalWeek: { ...s.typicalWeek, [String(d)]: e.target.value as 'iut' | 'entreprise' | 'libre' } })}>
                <option value="entreprise">{s.companyName}</option>
                <option value="iut">IUT</option>
                <option value="libre">Libre</option>
              </select>
            </Field>
          ))}
          <Field label="Fin des cours (semaine type)"><input type="time" value={s.typicalIutEnd} onChange={(e) => update({ typicalIutEnd: e.target.value })} /></Field>
        </div>
      </details>
      <div className="row" style={{ marginTop: 12 }}>
        {s.reviewed ? <span className="badge good">✓ Réglages vérifiés</span> : <button className="primary" onClick={() => update({ reviewed: true })}>J’ai vérifié ces réglages</button>}
      </div>
    </div>
  );
}

function RunCard() {
  const s = useStore((st) => st.planning.settings);
  const update = useStore((st) => st.updatePlanningSettings);
  return (
    <div className="card">
      <h2>3. Course à pied</h2>
      <div className="form-grid">
        <Field k="runsPerWeek" label="Séances par semaine"><input inputMode="numeric" value={s.runsPerWeek} onChange={(e) => update({ runsPerWeek: num(e.target.value, 0, 6) })} /></Field>
        <Field k="runMinutes" label="Durée (min)"><input inputMode="numeric" value={s.runMinutes} onChange={(e) => update({ runMinutes: num(e.target.value, 10, 180) })} /></Field>
        <Field k="runRecovery" label="Douche / retour au calme (min)"><input inputMode="numeric" value={s.runRecovery} onChange={(e) => update({ runRecovery: num(e.target.value, 0, 90) })} /></Field>
      </div>
      <div style={{ marginTop: 12 }}>
        <div className="small muted" style={{ marginBottom: 4 }}>Jours imposés (aucun = l’appli répartit les séances, en évitant deux jours de suite et les soirs les plus chargés)</div>
        <div className="seg">
          {[1, 2, 3, 4, 5, 6].map((d) => (
            <button key={d} className={s.runDays.includes(d) ? 'on' : ''} onClick={() => update({ runDays: s.runDays.includes(d) ? s.runDays.filter((x) => x !== d) : [...s.runDays, d].sort() })}>{JOURS_JS[d]}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ExceptionsCard() {
  const list = useStore((s) => s.planning.exceptions);
  const setList = useStore((s) => s.setExceptions);
  const patch = (id: string, p: Partial<(typeof list)[number]>) => setList(list.map((x) => (x.id === id ? { ...x, ...p } : x)));
  return (
    <div className="card">
      <h2>4. Exceptions (congés, ski, examens de BUT, jours de vol…)</h2>
      <p className="small muted">Elles remplacent le calendrier pour les jours concernés.</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Du</th><th>Au</th><th>Intitulé</th><th>Ces jours-là</th><th /></tr></thead>
          <tbody>
            {list.map((x) => (
              <tr key={x.id}>
                <td><input type="date" value={x.from} onChange={(e) => patch(x.id, { from: e.target.value, to: x.to < e.target.value ? e.target.value : x.to })} /></td>
                <td><input type="date" value={x.to} onChange={(e) => patch(x.id, { to: e.target.value })} /></td>
                <td><input value={x.label} onChange={(e) => patch(x.id, { label: e.target.value })} /></td>
                <td>
                  <select value={x.mode} onChange={(e) => patch(x.id, { mode: e.target.value as ExceptionMode })}>
                    {Object.entries(EXCEPTION_MODES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </td>
                <td><ConfirmButton onConfirm={() => setList(list.filter((y) => y.id !== x.id))} label="Supprimer ?">✕</ConfirmButton></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length && <p className="muted">Aucune exception.</p>}
      <button style={{ marginTop: 8 }} onClick={() => setList([...list, { id: uid(), from: '', to: '', label: 'Nouvelle exception', mode: 'aucun' }])}>+ Ajouter une exception</button>
    </div>
  );
}

function PersonalCard() {
  const list = useStore((s) => s.planning.personalTasks);
  const setList = useStore((s) => s.setPersonalTasks);
  const patch = (id: string, p: Partial<(typeof list)[number]>) => setList(list.map((x) => (x.id === id ? { ...x, ...p } : x)));
  return (
    <div className="card">
      <h2>5. Tâches ponctuelles (dossier…)</h2>
      <p className="small muted">Réparties automatiquement dans vos journées avant leur échéance. Ajoutez-les ici ou via votre fichier profil (Paramètres). Durées à ajuster.</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Fait</th><th>Tâche</th><th>Durée (min)</th><th>Avant le</th><th /></tr></thead>
          <tbody>
            {list.map((x) => (
              <tr key={x.id}>
                <td><input type="checkbox" checked={!!x.done} onChange={(e) => patch(x.id, { done: e.target.checked })} aria-label="Fait" /></td>
                <td><input value={x.title} onChange={(e) => patch(x.id, { title: e.target.value })} /></td>
                <td style={{ width: 90 }}><input inputMode="numeric" value={x.minutes} onChange={(e) => patch(x.id, { minutes: num(e.target.value, 5, 240) })} /></td>
                <td><input type="date" value={x.due ?? ''} onChange={(e) => patch(x.id, { due: e.target.value || undefined })} /></td>
                <td><ConfirmButton onConfirm={() => setList(list.filter((y) => y.id !== x.id))} label="Supprimer ?">✕</ConfirmButton></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button style={{ marginTop: 8 }} onClick={() => setList([...list, { id: uid(), title: 'Nouvelle tâche', minutes: 30 }])}>+ Ajouter une tâche</button>
    </div>
  );
}

export default function PlanningReglagesPage() {
  return (
    <div>
      <PageHead title="Réglages du planning" sub="Tout est modifiable à tout moment. Après un changement, cliquez sur « Recalculer la liste du jour » dans le planning.">
        <button onClick={() => navigate('/planning')}>← Retour au planning</button>
      </PageHead>
      <CalendarCard />
      <HoursCard />
      <RunCard />
      <ExceptionsCard />
      <PersonalCard />
      <div className="card">
        <h2>6. Pilotest et échéances</h2>
        <p>
          Le planning cible vos catégories Pilotest faibles ou en baisse. Indiquez pour chaque catégorie l’épreuve concernée (Psy 1 ou Psy 2) dans{' '}
          <a href="#/pilotest">Pilotest → Catégories</a>. Les dates des épreuves (et donc les phases) se règlent dans <a href="#/parametres">Paramètres → Échéances</a>.
        </p>
      </div>
    </div>
  );
}
