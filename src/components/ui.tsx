import { useState, type ReactNode } from 'react';
import type { Deadline } from '../lib/store';
import { daysBetween, formatDate, todayStr } from '../lib/dates';

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
}

export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="row">{children}</div>}
    </div>
  );
}

/** Bouton qui demande une confirmation (deuxième clic) avant une action irréversible. */
export function ConfirmButton({ onConfirm, children, label = 'Confirmer ?', className = 'danger small' }: { onConfirm: () => void; children: ReactNode; label?: string; className?: string }) {
  const [armed, setArmed] = useState(false);
  return armed ? (
    <span className="row" style={{ gap: 4 }}>
      <button className={className} onClick={() => { setArmed(false); onConfirm(); }}>{label}</button>
      <button className="small ghost" onClick={() => setArmed(false)}>Annuler</button>
    </span>
  ) : (
    <button className={className} onClick={() => setArmed(true)}>{children}</button>
  );
}

/** Liste des échéances avec compte à rebours. */
export function Countdowns({ deadlines, compact = false }: { deadlines: Deadline[]; compact?: boolean }) {
  const today = todayStr();
  const dated = deadlines.filter((d) => d.date).sort((a, b) => a.date.localeCompare(b.date));
  const undated = deadlines.filter((d) => !d.date);
  const nextId = dated.find((d) => (d.endDate ?? d.date) >= today)?.id;
  return (
    <div className="countdown-list">
      {dated.map((d) => {
        const n = daysBetween(today, d.date);
        const past = (d.endDate ?? d.date) < today;
        const ongoing = !past && n <= 0;
        return (
          <div key={d.id} className={`countdown-item ${past ? 'past' : ''} ${d.id === nextId ? 'next' : ''}`}>
            <div className="days">
              {past ? <small>passé</small> : ongoing ? <small>en cours</small> : (<><b>{n}</b><small>{n > 1 ? 'jours' : 'jour'}</small></>)}
            </div>
            <div>
              <div style={{ fontWeight: 600 }}>{d.label}</div>
              <div className="small muted">
                {formatDate(d.date, true)}{d.endDate ? ` → ${formatDate(d.endDate, true)}` : ''}
                {!compact && d.note ? ` · ${d.note}` : ''}
              </div>
            </div>
          </div>
        );
      })}
      {undated.map((d) => (
        <div key={d.id} className="countdown-item">
          <div className="days"><small>date ?</small></div>
          <div>
            <div style={{ fontWeight: 600 }}>{d.label}</div>
            <div className="small muted">{d.note ?? 'À compléter dans Paramètres'}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
