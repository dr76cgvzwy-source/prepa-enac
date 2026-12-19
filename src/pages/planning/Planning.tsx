import { useMemo, useState } from 'react';
import { Countdowns, PageHead } from '../../components/ui';
import { addDays, formatDate, formatShort, parseDateStr } from '../../lib/dates';
import {
  examConflicts, fromMin, mondayOf, PHASE_LABELS, previewDays, regenerateToday, type DayPlan, type PlannerContext,
} from '../../lib/planner';
import { TASK_KIND_LABELS, type PlanTask } from '../../lib/planTypes';
import { navigate } from '../../lib/router';
import { useStore } from '../../lib/store';
import { RemindersCard } from './Rappels';
import { useEnsureToday, usePlannerContext } from './usePlanner';

const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const KIND_BADGE: Record<PlanTask['kind'], string> = { toeic: 'accent', pilotest: 'warn', oral: 'good', entretien: 'good', dossier: 'bad', course: '' };

export function TaskList({ date, tasks, editable }: { date: string; tasks: PlanTask[]; editable: boolean }) {
  const patch = useStore((s) => s.patchPlanTask);
  if (!tasks.length) return <p className="muted">Rien de prévu.</p>;
  return (
    <ul className="tasks">
      {tasks.map((t) => (
        <li key={t.id} className={`task ${t.done ? 'done' : ''} ${t.skipped ? 'skipped' : ''}`}>
          {editable ? (
            <input type="checkbox" checked={!!t.done} aria-label={`Fait : ${t.title}`} onChange={(e) => patch(date, t.id, { done: e.target.checked, skipped: false })} />
          ) : (
            <span className="task-dot" aria-hidden>•</span>
          )}
          <div className="task-body">
            <div className="task-title">
              {t.time && <span className="task-time">{t.time}</span>}
              <span>{t.title}</span>
            </div>
            <div className="row small" style={{ gap: 6 }}>
              <span className={`badge ${KIND_BADGE[t.kind]}`}>{TASK_KIND_LABELS[t.kind]}</span>
              <span className="muted">{t.minutes} min</span>
              {t.carriedFrom && <span className="badge">↪ reporté du {formatShort(t.carriedFrom)}</span>}
              {t.skipped && <span className="badge">passée</span>}
            </div>
            {t.detail && <div className="small muted">{t.detail}</div>}
          </div>
          <div className="task-actions">
            {t.route && <button className="small" onClick={() => navigate(t.route!)}>Ouvrir</button>}
            {editable && !t.done && (
              <button className="small ghost" title={t.skipped ? 'Remettre' : 'Passer cette tâche (elle ne sera pas reportée)'} onClick={() => patch(date, t.id, { skipped: !t.skipped })}>
                {t.skipped ? '↺' : '✕'}
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Titre court pour la vue semaine : « TOEIC · entraînement P3 Conversations ». */
const shortTitle = (t: string) =>
  t.replace(/^(TOEIC|Pilotest|Oral d’anglais|Entretien Psy 2)( \(entretien léger\))? : /, '$1 · ').replace(/ \([^)]*\)$/, '');

function studyMinutes(tasks: PlanTask[]) {
  return tasks.filter((t) => t.kind !== 'course').reduce((a, t) => a + t.minutes, 0);
}

function DaySummary({ plan }: { plan: DayPlan }) {
  const { info, slot } = plan;
  return (
    <div className="small muted" style={{ marginBottom: 8 }}>
      <b>{info.label}</b>
      {info.homeAt !== undefined && info.slot === 'soir' && <> · retour ≈ {fromMin(info.homeAt)}</>}
      {slot.minutes > 0 && slot.start !== undefined && <> · révisions à partir de {fromMin(slot.start)}, {slot.minutes} min max</>}
      <br />Phase : {PHASE_LABELS[plan.phase]}
    </div>
  );
}

function DayView({ ctx, date, setDate, preview }: { ctx: PlannerContext; date: string; setDate: (d: string) => void; preview: Map<string, DayPlan> }) {
  const setPlanDay = useStore((s) => s.setPlanDay);
  const frozen = ctx.planning.days[date];
  const plan = preview.get(date)!;
  const isToday = date === ctx.today;
  const future = date > ctx.today;
  const tasks = frozen && !future ? frozen.tasks : plan.tasks;
  const active = tasks.filter((t) => !t.skipped);
  const doneMin = studyMinutes(active.filter((t) => t.done));
  const total = studyMinutes(active);
  return (
    <div className="card">
      <div className="row between" style={{ marginBottom: 6 }}>
        <div className="day-nav">
          <button className="small" onClick={() => setDate(addDays(date, -1))} aria-label="Jour précédent">◀</button>
          <h2 style={{ margin: 0 }}>{isToday ? 'Aujourd’hui, ' : ''}{formatDate(date, true)}</h2>
          <button className="small" onClick={() => setDate(addDays(date, 1))} aria-label="Jour suivant">▶</button>
          {!isToday && <button className="small ghost" onClick={() => setDate(ctx.today)}>Aujourd’hui</button>}
        </div>
        {total > 0 && !future && <span className="badge accent">{doneMin} / {total} min faites</span>}
      </div>
      <DaySummary plan={plan} />
      {plan.note && <div className="notice info">{plan.note}</div>}
      {date < ctx.today && !frozen ? (
        <p className="muted">Aucune liste enregistrée pour ce jour.</p>
      ) : (
        <TaskList date={date} tasks={tasks} editable={!future && !!frozen} />
      )}
      {future && <p className="small muted">Aperçu : la liste sera fixée le jour même. Les tâches non faites la veille s’y ajouteront.</p>}
      {isToday && frozen && (
        <div className="row" style={{ marginTop: 10 }}>
          <button className="small ghost" onClick={() => setPlanDay(regenerateToday(ctx))} title="Après un changement de réglages : garde ce qui est coché">↻ Recalculer la liste du jour</button>
        </div>
      )}
    </div>
  );
}

function WeekView({ ctx, monday, setMonday, preview, openDay }: { ctx: PlannerContext; monday: string; setMonday: (d: string) => void; preview: Map<string, DayPlan>; openDay: (d: string) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return (
    <div className="card">
      <div className="row between" style={{ marginBottom: 10 }}>
        <div className="day-nav">
          <button className="small" onClick={() => setMonday(addDays(monday, -7))} aria-label="Semaine précédente">◀</button>
          <h2 style={{ margin: 0 }}>Semaine du {formatDate(monday)}</h2>
          <button className="small" onClick={() => setMonday(addDays(monday, 7))} aria-label="Semaine suivante">▶</button>
          {monday !== mondayOf(ctx.today) && <button className="small ghost" onClick={() => setMonday(mondayOf(ctx.today))}>Cette semaine</button>}
        </div>
      </div>
      <div className="week">
        {days.map((d, i) => {
          const plan = preview.get(d)!;
          const frozen = ctx.planning.days[d];
          const tasks = frozen && d <= ctx.today ? frozen.tasks : d < ctx.today ? [] : plan.tasks;
          const run = tasks.find((t) => t.kind === 'course');
          const study = tasks.filter((t) => t.kind !== 'course' && !t.skipped);
          const done = study.filter((t) => t.done).length;
          return (
            <button key={d} className={`week-day ${d === ctx.today ? 'today' : ''} ${d < ctx.today ? 'past' : ''}`} onClick={() => openDay(d)}>
              <div className="wd-head">
                <b>{JOURS[i]}</b> <span className="muted">{parseDateStr(d).getDate()}</span>
              </div>
              <div className="small muted wd-label">{plan.info.label}</div>
              {plan.note && plan.phase.startsWith('jour-') && <div className="small"><b>{PHASE_LABELS[plan.phase]}</b></div>}
              {run && <div className="small">🏃 {run.time ?? 'soir'}</div>}
              <ul className="wd-tasks">
                {study.map((t) => (
                  <li key={t.id} className={t.done ? 'done' : ''}>
                    {shortTitle(t.title)} <span className="muted">{t.minutes}′</span>
                  </li>
                ))}
              </ul>
              {d < ctx.today && !frozen && <div className="small muted">pas de liste</div>}
              {study.length > 0 && <div className="small muted">{studyMinutes(study)} min{frozen && d <= ctx.today ? ` · ${done}/${study.length} faites` : ''}</div>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function PlanningPage() {
  const ctx = usePlannerContext();
  useEnsureToday(ctx);
  const deadlines = useStore((s) => s.settings.deadlines);
  const [view, setView] = useState<'jour' | 'semaine'>('jour');
  const [date, setDate] = useState(ctx.today);
  const [monday, setMonday] = useState(mondayOf(ctx.today));
  const s = ctx.planning.settings;

  const dates = useMemo(() => {
    const set = new Set<string>([date]);
    for (let i = 0; i < 7; i++) set.add(addDays(monday, i));
    return [...set];
  }, [date, monday]);
  const preview = useMemo(() => previewDays(dates, ctx), [dates, ctx]);
  const conflicts = useMemo(() => {
    const groups = new Map<string, { dates: string[]; text: string }>();
    for (const c of examConflicts(ctx)) {
      const key = c.text.split(' : ')[0];
      const what = c.text.includes('cours à l’IUT') ? 'cours à l’IUT' : `journée ${s.companyName}`;
      const g = groups.get(key) ?? { dates: [], text: what };
      g.dates.push(c.date);
      groups.set(key, g);
    }
    return [...groups.entries()].map(([label, g]) => ({ label, text: `${g.text} le${g.dates.length > 1 ? 's' : ''} ${g.dates.map((d) => formatDate(d, true)).join(', ')}` }));
  }, [ctx]);

  return (
    <div>
      <PageHead title="Planning du jour" sub="Une liste courte de tâches qui tient dans vos créneaux libres. Cochez ce qui est fait : le reste est reporté au lendemain.">
        <div className="seg">
          <button className={view === 'jour' ? 'on' : ''} onClick={() => setView('jour')}>Jour</button>
          <button className={view === 'semaine' ? 'on' : ''} onClick={() => setView('semaine')}>Semaine</button>
        </div>
        <button onClick={() => navigate('/planning/reglages')}>⚙️ Réglages du planning</button>
      </PageHead>

      {(!ctx.planning.calendar || !s.reviewed) && (
        <div className="notice warn">
          {!ctx.planning.calendar && <>Importez votre calendrier <b>.ics</b> (IUT / entreprise) pour un planning fidèle. </>}
          {!s.reviewed && <>Certains réglages sont des <b>valeurs proposées</b> : vérifiez-les dans les réglages. </>}
          <button className="small" onClick={() => navigate('/planning/reglages')}>Ouvrir les réglages</button>
        </div>
      )}
      {conflicts.length > 0 && (
        <div className="notice warn">
          <b>Absences à prévoir</b> (épreuves pendant vos cours ou votre travail) :
          <ul style={{ margin: '4px 0 0' }}>
            {conflicts.map((c) => <li key={c.label}><b>{c.label}</b> : {c.text}.</li>)}
          </ul>
        </div>
      )}

      {view === 'jour' ? (
        <DayView ctx={ctx} date={date} setDate={setDate} preview={preview} />
      ) : (
        <WeekView ctx={ctx} monday={monday} setMonday={setMonday} preview={preview} openDay={(d) => { setDate(d); setView('jour'); }} />
      )}

      <RemindersCard ctx={ctx} />

      <div className="card">
        <h2>Comptes à rebours</h2>
        <Countdowns deadlines={deadlines} />
      </div>
    </div>
  );
}
