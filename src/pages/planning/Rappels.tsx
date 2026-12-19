// Rappels : fichier .ics des séances à ajouter au calendrier (iPhone, Google, Outlook).
import { useMemo, useState } from 'react';
import { addDays, formatDate, todayStr } from '../../lib/dates';
import { downloadText } from '../../lib/files';
import type { PlannerContext } from '../../lib/planner';
import { buildReminderIcs, reminderEvents } from '../../lib/reminders';
import { useStore } from '../../lib/store';

export function RemindersCard({ ctx }: { ctx: PlannerContext }) {
  const until = useStore((s) => s.planning.remindersUntil);
  const setUntil = useStore((s) => s.setRemindersUntil);
  const today = todayStr();
  const nextFrom = until && until >= today ? addDays(until, 1) : today;
  const [from, setFrom] = useState(nextFrom);
  const [weeks, setWeeks] = useState(4);
  const [runs, setRuns] = useState(true);
  const [alert, setAlert] = useState(0);
  const [msg, setMsg] = useState('');
  const opts = { from: from || today, days: weeks * 7, runs, alertBefore: alert };
  const events = useMemo(() => reminderEvents(ctx, opts), [ctx, opts.from, opts.days, opts.runs]); // eslint-disable-line react-hooks/exhaustive-deps
  const last = addDays(opts.from, opts.days - 1);
  const fileName = `rappels-prepa-enac-${opts.from}.ics`;
  const ics = () => buildReminderIcs(events, alert);
  const done = () => {
    setUntil(last);
    setMsg(`Fichier créé : ${events.length} rappels du ${formatDate(opts.from)} au ${formatDate(last)}. Prochain fichier à partir du ${formatDate(addDays(last, 1))}.`);
  };
  const file = () => new File([ics()], fileName, { type: 'text/calendar' });
  const canShare = typeof navigator !== 'undefined' && !!navigator.canShare && (() => { try { return navigator.canShare({ files: [file()] }); } catch { return false; } })();

  return (
    <div className="card">
      <h2>🔔 Rappels dans le calendrier du téléphone</h2>
      <p className="small muted">
        L’appli crée un fichier des séances prévues (heure, durée, contenu), avec une alerte. Ajoutez-le au Calendrier de l’iPhone : il vous préviendra même appli fermée.
        Rien n’est envoyé en ligne. Si vous changez vos réglages ou vos exceptions, refaites un fichier pour les semaines suivantes.
      </p>
      <div className="form-grid">
        <label><span>À partir du</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label><span>Durée</span>
          <select value={weeks} onChange={(e) => setWeeks(+e.target.value)}>
            {[1, 2, 4, 8].map((w) => <option key={w} value={w}>{w} semaine{w > 1 ? 's' : ''}</option>)}
          </select>
        </label>
        <label><span>Alerte</span>
          <select value={alert} onChange={(e) => setAlert(+e.target.value)}>
            <option value={0}>À l’heure de la séance</option>
            <option value={10}>10 min avant</option>
            <option value={30}>30 min avant</option>
          </select>
        </label>
        <label className="check" style={{ alignSelf: 'end' }}><input type="checkbox" checked={runs} onChange={(e) => setRuns(e.target.checked)} /> Inclure les courses à pied</label>
      </div>
      <p className="small">{events.length} rappel{events.length > 1 ? 's' : ''} du {formatDate(opts.from)} au {formatDate(last)}.</p>
      <div className="row">
        <button className="primary" disabled={!events.length} onClick={() => { downloadText(fileName, ics(), 'text/calendar'); done(); }}>⬇ Créer le fichier de rappels (.ics)</button>
        {canShare && <button disabled={!events.length} onClick={() => navigator.share({ files: [file()], title: 'Rappels Prépa ENAC' }).then(done).catch(() => {})}>Partager…</button>}
      </div>
      {msg && <div className="notice good" style={{ marginTop: 12, marginBottom: 0 }}>{msg}</div>}
      <details style={{ marginTop: 12 }}>
        <summary>Comment l’ajouter au Calendrier de l’iPhone ?</summary>
        <ol className="small">
          <li>Sur l’iPhone, dans l’appli (depuis son icône ou dans Safari), touchez « Créer le fichier de rappels ».</li>
          <li>L’iPhone affiche les événements : touchez <b>« Ajouter tout »</b>, puis choisissez un calendrier (créez-en un nommé « Prépa ENAC » pour pouvoir tout supprimer d’un coup).</li>
          <li>Si rien ne s’affiche, touchez le fichier dans les Téléchargements (ou dans l’appli Fichiers).</li>
          <li>Ne réimportez pas deux fois la même période (sinon les séances apparaissent en double) : l’appli propose de reprendre après la dernière période.</li>
        </ol>
      </details>
    </div>
  );
}
