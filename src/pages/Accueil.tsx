import { useMemo } from 'react';
import { toeicDeadline, useStore } from '../lib/store';
import { daysBetween, formatDate, toDateStr, todayStr } from '../lib/dates';
import { scoreSeries } from '../lib/stats';
import { dueQuestionIds } from '../lib/testBuilder';
import { isDue } from '../lib/srs';
import { weakCategories } from '../lib/pilotest';
import { Countdowns, PageHead, Stat } from '../components/ui';
import { TaskList } from './planning/Planning';
import { useEnsureToday, usePlannerContext } from './planning/usePlanner';
import { PHASE_LABELS, keyDates, phaseOf } from '../lib/planner';

function TodayCard() {
  const ctx = usePlannerContext();
  useEnsureToday(ctx);
  const day = ctx.planning.days[ctx.today];
  const tasks = day?.tasks ?? [];
  const study = tasks.filter((t) => t.kind !== 'course' && !t.skipped);
  const done = study.filter((t) => t.done).reduce((a, t) => a + t.minutes, 0);
  const total = study.reduce((a, t) => a + t.minutes, 0);
  return (
    <div className="card">
      <div className="row between">
        <h2 style={{ margin: 0 }}>À faire aujourd’hui</h2>
        <div className="row">
          {total > 0 && <span className="badge accent">{done} / {total} min</span>}
          <a className="btn small" href="#/planning">Planning →</a>
        </div>
      </div>
      <p className="small muted" style={{ margin: '6px 0 10px' }}>Phase : {PHASE_LABELS[phaseOf(ctx.today, keyDates(ctx.deadlines))]}</p>
      {day ? <TaskList date={ctx.today} tasks={tasks} editable /> : <p className="muted">Préparation de la liste…</p>}
    </div>
  );
}

export default function Accueil() {
  const settings = useStore((s) => s.settings);
  const sessions = useStore((s) => s.sessions);
  const external = useStore((s) => s.externalScores);
  const srs = useStore((s) => s.srs);
  const vocab = useStore((s) => s.vocab);
  const pilotest = useStore((s) => s.pilotest);
  const attempts = useStore((s) => s.attempts);
  const active = useStore((s) => s.activeSession);

  const today = todayStr();
  const toeic = toeicDeadline(settings);
  const days = toeic?.date ? daysBetween(today, toeic.date) : undefined;
  const series = useMemo(() => scoreSeries(sessions, external).filter((p) => p.total !== undefined), [sessions, external]);
  const last = series[series.length - 1];
  const due = dueQuestionIds(srs).length + Object.values(vocab).filter((v) => isDue(v)).length;
  const weak = useMemo(() => weakCategories(pilotest.categories, pilotest.sessions), [pilotest]);
  const lastPilotest = [...pilotest.sessions].sort((a, b) => b.date.localeCompare(a.date))[0];
  const hasData = attempts.length > 0 || pilotest.sessions.length > 0 || external.length > 0;
  const exportAge = settings.lastExport ? daysBetween(toDateStr(new Date(settings.lastExport)), today) : undefined;
  const answeredToday = attempts.filter((a) => toDateStr(new Date(a.date)) === today).length;

  return (
    <div>
      <PageHead title="Prépa ENAC EPL/U 2027" sub={`Aujourd’hui : ${formatDate(today, true)}`} />

      {hasData && (exportAge === undefined || exportAge > 7) && (
        <div className="notice warn row between">
          <span>{exportAge === undefined ? 'Vous n’avez encore jamais exporté de sauvegarde.' : `Dernière sauvegarde il y a ${exportAge} jours.`} Vos données ne sont stockées que dans ce navigateur.</span>
          <a className="btn small" href="#/parametres">Sauvegarder</a>
        </div>
      )}
      {active && (
        <div className="notice info row between">
          <span>Séance TOEIC en cours : <b>{active.label}</b>.</span>
          <a className="btn primary small" href="#/toeic/session">Reprendre</a>
        </div>
      )}

      <TodayCard />

      <div className="grid grid-2">
        <div className="card">
          <h2>Échéances</h2>
          <Countdowns deadlines={settings.deadlines} compact />
          <p className="small muted" style={{ marginTop: 10 }}><a href="#/parametres">Modifier les dates</a></p>
        </div>

        <div className="stack">
          <div className="card">
            <div className="row between"><h2 style={{ margin: 0 }}>TOEIC</h2><a className="btn small" href="#/toeic">Tableau de bord →</a></div>
            <div className="grid grid-2" style={{ marginTop: 10 }}>
              <Stat label="Jours restants" value={days === undefined ? '—' : days >= 0 ? days : 'passé'} sub={toeic?.date ? formatDate(toeic.date) : undefined} />
              <Stat label="Dernier score estimé" value={last?.total ?? '—'} sub={`objectif ${settings.toeicTarget}`} />
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              <a className="btn primary" href="#/toeic/revision">🔁 Révision du jour ({due})</a>
              <a className="btn" href="#/toeic/entrainement">🎯 Entraînement</a>
              <a className="btn" href="#/toeic/mini">⏱ Mini-test</a>
            </div>
            <p className="small muted" style={{ marginTop: 8, marginBottom: 0 }}>{answeredToday} question{answeredToday > 1 ? 's' : ''} faite{answeredToday > 1 ? 's' : ''} aujourd’hui.</p>
          </div>

          <div className="card">
            <div className="row between"><h2 style={{ margin: 0 }}>Pilotest</h2><a className="btn small" href="#/pilotest">Suivi →</a></div>
            {pilotest.sessions.length === 0 ? (
              <p className="muted" style={{ marginTop: 10 }}>Aucune séance saisie pour l’instant.</p>
            ) : (
              <>
                <p className="small muted" style={{ marginTop: 8 }}>{pilotest.sessions.length} séances · dernière le {formatDate(lastPilotest.date)}</p>
                {weak.length > 0 && (
                  <div className="stack">
                    {weak.slice(0, 3).map((w) => (
                      <div key={w.categoryId} className="row"><span className="badge warn">▲ priorité</span> <b>{w.name}</b> <span className="small muted">{w.reasons[0]}</span></div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="card">
            <div className="row between"><h2 style={{ margin: 0 }}>Oral d’anglais et entretien</h2><a className="btn small" href="#/oral">Ouvrir →</a></div>
            <p className="muted" style={{ marginBottom: 0, marginTop: 8 }}>Résumés de journaux radio en conditions d’examen (20 min de préparation, 15 min de passage) et préparation des entretiens de Psy 2.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
