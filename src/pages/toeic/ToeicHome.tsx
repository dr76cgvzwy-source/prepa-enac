import { useMemo } from 'react';
import { PART_SHORT } from '../../data/types';
import { MODE_LABELS, toeicDeadline, useStore } from '../../lib/store';
import { daysBetween, formatDate, formatDateTime, todayStr } from '../../lib/dates';
import { part7Time, partStats, pct, scoreSeries } from '../../lib/stats';
import { percentNeededFor } from '../../lib/scoring';
import { dueQuestionIds } from '../../lib/testBuilder';
import { isDue } from '../../lib/srs';
import { BarList, LineChart } from '../../components/Charts';
import { ConfirmButton, Empty, PageHead, Stat } from '../../components/ui';

export default function ToeicHome() {
  const settings = useStore((s) => s.settings);
  const sessions = useStore((s) => s.sessions);
  const attempts = useStore((s) => s.attempts);
  const external = useStore((s) => s.externalScores);
  const srs = useStore((s) => s.srs);
  const vocab = useStore((s) => s.vocab);
  const active = useStore((s) => s.activeSession);
  const deleteSession = useStore((s) => s.deleteSession);

  const toeic = toeicDeadline(settings);
  const today = todayStr();
  const days = toeic?.date ? daysBetween(today, toeic.date) : undefined;
  const target = settings.toeicTarget;
  const need = percentNeededFor(target);

  const series = useMemo(() => scoreSeries(sessions, external), [sessions, external]);
  const withTotal = series.filter((p) => p.total !== undefined);
  const last = withTotal[withTotal.length - 1];
  const best = withTotal.reduce<number | undefined>((m, p) => (m === undefined || p.total! > m ? p.total : m), undefined);
  const stats = useMemo(() => partStats(attempts), [attempts]);
  const p7 = useMemo(() => part7Time(attempts), [attempts]);
  const dueQ = dueQuestionIds(srs).length;
  const dueV = Object.values(vocab).filter((v) => isDue(v)).length;

  const yTicks = [0, 200, 400, 600, 800, 990];

  return (
    <div>
      <PageHead title="TOEIC Listening & Reading" sub={`Objectif ${target}/990 · examen ${toeic?.date ? 'le ' + formatDate(toeic.date, true) : '(date à renseigner)'}`}>
        <a className="btn" href="#/toeic/scores">+ Score externe</a>
      </PageHead>

      {active && (
        <div className="notice info row between">
          <span>Une séance est en cours : <b>{active.label}</b>.</span>
          <a className="btn primary small" href="#/toeic/session">Reprendre</a>
        </div>
      )}

      <div className="grid grid-4" style={{ marginBottom: '1rem' }}>
        <Stat label="Jours avant le TOEIC" value={days === undefined ? '—' : days >= 0 ? days : 'passé'} sub={toeic?.date ? formatDate(toeic.date, true) : 'Date dans Paramètres'} />
        <Stat label="Dernier score estimé" value={last ? `${last.total}` : '—'} sub={last ? `${last.label} · ${formatDate(last.date)}` : 'Faites un mini-test ou un examen blanc'} />
        <Stat label="Meilleur score" value={best ?? '—'} sub={best !== undefined ? `objectif ${target} : ${best >= target ? 'atteint ✓' : `encore ${target - best} points`}` : `objectif ${target}`} />
        <Stat label="À réviser aujourd’hui" value={dueQ + dueV} sub={`${dueQ} question${dueQ > 1 ? 's' : ''} · ${dueV} mot${dueV > 1 ? 's' : ''}`} />
      </div>

      <div className="grid grid-4" style={{ marginBottom: '1rem' }}>
        <a className="btn primary" href="#/toeic/entrainement">🎯 Entraînement ciblé</a>
        <a className="btn" href="#/toeic/mini">⏱ Mini-test (≈ 30 questions)</a>
        <a className="btn" href="#/toeic/examen">📝 Examen blanc (2 h)</a>
        <a className="btn" href="#/toeic/revision">🔁 Révision{dueQ + dueV ? ` (${dueQ + dueV})` : ''}</a>
      </div>

      <div className="card">
        <h2>Évolution du score estimé</h2>
        {series.length === 0 ? (
          <Empty>Pas encore de score. Les mini-tests, les examens blancs et les scores externes saisis apparaîtront ici.</Empty>
        ) : (
          <LineChart
            ariaLabel="Évolution du score TOEIC estimé"
            yMin={0} yMax={990} yTicks={yTicks}
            refLine={{ y: target, label: `Objectif ${target}` }}
            series={[
              { key: 'total', label: 'Total /990', color: 'var(--series-1)', points: withTotal.map((p) => ({ t: p.t, y: p.total!, hollow: p.source === 'externe', note: p.label })) },
              { key: 'L', label: 'Listening /495', color: 'var(--series-2)', points: series.filter((p) => p.listening !== undefined).map((p) => ({ t: p.t, y: p.listening!, hollow: p.source === 'externe', note: p.label })) },
              { key: 'R', label: 'Reading /495', color: 'var(--series-3)', points: series.filter((p) => p.reading !== undefined).map((p) => ({ t: p.t, y: p.reading!, hollow: p.source === 'externe', note: p.label })) },
            ]}
            legendExtra={<span><span className="key-hollow" /> score externe (test officiel, livre…)</span>}
          />
        )}
        <p className="small muted" style={{ marginTop: 8 }}>
          Score estimé avec une table de conversion <b>approximative</b> (ETS ne publie pas de table officielle). Pour {target}, il faut environ {need} % de bonnes réponses dans chaque section.
          Un mini-test donne une estimation moins fiable qu’un examen complet.
        </p>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <h2>Taux de réussite par partie</h2>
          {attempts.length === 0 ? (
            <Empty>Répondez à quelques questions pour voir vos taux de réussite.</Empty>
          ) : (
            <>
              <BarList
                target={need}
                items={stats.map((s) => ({
                  label: PART_SHORT[s.part],
                  value: pct(s.correct, s.total),
                  text: s.total ? `${pct(s.correct, s.total)} %` : '—',
                  detail: s.total ? `${s.correct}/${s.total} au total · ${pct(s.recentCorrect, s.recentTotal)} % sur les ${s.recentTotal} dernières` : 'Pas encore de réponse',
                }))}
              />
              <p className="small muted" style={{ marginTop: 8 }}>Trait pointillé : {need} %, le niveau visé pour {target}. Survolez une barre pour le détail récent.</p>
            </>
          )}
        </div>
        <div className="card">
          <h2>Temps moyen par question en Partie 7</h2>
          {p7.n === 0 ? (
            <Empty>Pas encore de question de Partie 7 chronométrée.</Empty>
          ) : (
            <>
              <div className="grid grid-2">
                <Stat label="3 dernières séances" value={`${Math.round(p7.recent!)} s`} sub="par question" />
                <Stat label="Depuis le début" value={`${Math.round(p7.all!)} s`} sub={`${p7.n} questions`} />
              </div>
              <p className="small muted" style={{ marginTop: 8 }}>
                Repère : pour finir le Reading, il faut viser environ <b>55 à 60 s par question</b> en Partie 7 (en gardant ≈ 10 min pour la Partie 5 et ≈ 8 min pour la Partie 6).
                {p7.recent! > 65 ? ' Vous êtes au-dessus : entraînez-vous en mini-test chronométré.' : ''}
              </p>
            </>
          )}
        </div>
      </div>

      <div className="card">
        <h2>Historique des séances</h2>
        {sessions.length === 0 ? (
          <Empty>Aucune séance terminée.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Date</th><th>Type</th><th className="num">Bonnes réponses</th><th className="num">Score estimé</th><th></th></tr>
              </thead>
              <tbody>
                {[...sessions].reverse().map((s) => (
                  <tr key={s.id}>
                    <td>{formatDateTime(s.finishedAt)}</td>
                    <td>{MODE_LABELS[s.mode]}<div className="small muted">{s.label}</div></td>
                    <td className="num">{s.correct}/{s.total} ({pct(s.correct, s.total)} %)</td>
                    <td className="num">{s.estimate?.total ?? (s.estimate?.listening ? `L ${s.estimate.listening}` : s.estimate?.reading ? `R ${s.estimate.reading}` : '—')}</td>
                    <td className="row" style={{ justifyContent: 'flex-end' }}>
                      <a className="btn small" href={`#/toeic/resultat/${s.id}`}>Détail</a>
                      <ConfirmButton onConfirm={() => deleteSession(s.id)} label="Supprimer ?">✕</ConfirmButton>
                    </td>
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
