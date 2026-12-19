import { useEffect, useState } from 'react';
import { useRoute } from './lib/router';
import { useStore } from './lib/store';
import { loadVoices } from './lib/speech';
import Accueil from './pages/Accueil';
import ToeicHome from './pages/toeic/ToeicHome';
import { ExamPage, MiniPage, TrainingPage } from './pages/toeic/Launch';
import SessionPage from './pages/toeic/Session';
import ResultatPage from './pages/toeic/Resultat';
import { RevisionPage, VocabPage } from './pages/toeic/Revision';
import { BankPage, ScoresPage } from './pages/toeic/Scores';
import PilotestPage from './pages/pilotest/Pilotest';
import PlanningPage from './pages/planning/Planning';
import PlanningReglagesPage from './pages/planning/Reglages';
import { OralHomePage, OralExpressPage, OralSimulationPage, EntretienPage } from './pages/oral/Oral';
import ParametresPage from './pages/Parametres';

const NAV: { href: string; label: string; group?: string; sub?: boolean }[] = [
  { href: '/', label: '🏠 Accueil' },
  { href: '/toeic', label: '🎧 TOEIC', group: 'Module 1' },
  { href: '/toeic/entrainement', label: 'Entraînement ciblé', sub: true },
  { href: '/toeic/mini', label: 'Mini-test', sub: true },
  { href: '/toeic/examen', label: 'Examen blanc', sub: true },
  { href: '/toeic/revision', label: 'Révision', sub: true },
  { href: '/toeic/vocabulaire', label: 'Vocabulaire', sub: true },
  { href: '/toeic/scores', label: 'Scores externes', sub: true },
  { href: '/toeic/banque', label: 'Banque de questions', sub: true },
  { href: '/planning', label: '📅 Planning du jour', group: 'Module 2' },
  { href: '/planning/reglages', label: 'Réglages du planning', sub: true },
  { href: '/pilotest', label: '🧠 Pilotest', group: 'Module 3' },
  { href: '/oral', label: '🗣️ Oral d’anglais', group: 'Psy 2' },
  { href: '/oral/simulation', label: 'Simulation complète', sub: true },
  { href: '/oral/express', label: 'Résumé express', sub: true },
  { href: '/oral/entretien', label: 'Entretien Psy 2', sub: true },
  { href: '/parametres', label: '⚙️ Paramètres', group: 'Réglages' },
];

function Page({ route }: { route: string }) {
  if (route.startsWith('/toeic/resultat/')) return <ResultatPage id={route.split('/')[3]} />;
  switch (route) {
    case '/': return <Accueil />;
    case '/toeic': return <ToeicHome />;
    case '/toeic/entrainement': return <TrainingPage />;
    case '/toeic/mini': return <MiniPage />;
    case '/toeic/examen': return <ExamPage />;
    case '/toeic/session': return <SessionPage />;
    case '/toeic/revision': return <RevisionPage />;
    case '/toeic/vocabulaire': return <VocabPage />;
    case '/toeic/scores': return <ScoresPage />;
    case '/toeic/banque': return <BankPage />;
    case '/pilotest': return <PilotestPage />;
    case '/planning': return <PlanningPage />;
    case '/planning/reglages': return <PlanningReglagesPage />;
    case '/oral': return <OralHomePage />;
    case '/oral/express': return <OralExpressPage />;
    case '/oral/simulation': return <OralSimulationPage />;
    case '/oral/entretien': return <EntretienPage />;
    case '/parametres': return <ParametresPage />;
    default: return <div className="card">Page introuvable. <a href="#/">Accueil</a></div>;
  }
}

export default function App() {
  const route = useRoute();
  const [hydrated, setHydrated] = useState(useStore.persist.hasHydrated());
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    const unsub = useStore.persist.onFinishHydration(() => setHydrated(true));
    setHydrated(useStore.persist.hasHydrated());
    loadVoices();
    // demande au navigateur de ne pas effacer les données automatiquement
    navigator.storage?.persist?.().catch(() => {});
    return unsub;
  }, []);

  useEffect(() => setMenu(false), [route]);

  if (!hydrated) return <div className="empty">Chargement…</div>;

  const inSession = route === '/toeic/session';
  const isActive = (href: string) => (href === '/' ? route === '/' : route === href || (href === '/toeic' && route.startsWith('/toeic/resultat')));

  return (
    <div className="layout">
      <aside className={`sidebar ${menu ? 'open' : ''}`}>
        <div className="brand"><span aria-hidden>✈️</span><div>Prépa ENAC<small>EPL/U 2027</small></div></div>
        <nav className="nav">
          {NAV.map((n) => (
            <div key={n.href} style={{ display: 'contents' }}>
              {n.group && <div className="group">{n.group}</div>}
              <a href={`#${n.href}`} className={`${isActive(n.href) ? 'active' : ''} ${n.sub ? 'sub' : ''}`}>{n.label}</a>
            </div>
          ))}
        </nav>
        <p className="small muted" style={{ padding: '1.2rem 0.7rem 0' }}>Données enregistrées uniquement sur cet ordinateur.</p>
      </aside>
      <div>
        <div className="topbar">
          <button className="small" onClick={() => setMenu(!menu)} aria-label="Menu">☰</button>
          <b>Prépa ENAC</b>
        </div>
        <main className="main" style={inSession ? { maxWidth: 1250 } : undefined}>
          <Page route={route} />
        </main>
      </div>
      {menu && <div onClick={() => setMenu(false)} style={{ position: 'fixed', inset: 0, zIndex: 15 }} />}
    </div>
  );
}
