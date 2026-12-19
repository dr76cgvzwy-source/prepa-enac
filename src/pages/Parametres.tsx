import { useEffect, useRef, useState } from 'react';
import { defaultDeadlines, initialData, NOTICE_URL, pickData, uid, useStore, type Deadline, type DeadlineKind } from '../lib/store';
import { ACCENT_LABELS, ACCENTS, accentOf, englishVoices, guessGender, loadVoices, speechSupported, testVoice } from '../lib/speech';
import { exportJSON, parseBackup, readFile } from '../lib/files';
import { applyProfile, parseProfile } from '../lib/profile';
import { formatDateTime } from '../lib/dates';
import { ConfirmButton, PageHead } from '../components/ui';

const KIND_LABELS: Record<DeadlineKind, string> = { toeic: 'TOEIC', dossier: 'Dossier', psy1: 'Psy 1', psy2: 'Psy 2', autre: 'Autre' };

export default function ParametresPage() {
  return (
    <div>
      <PageHead title="Paramètres" sub="Échéances, objectif TOEIC, voix de synthèse et sauvegarde des données." />
      <Deadlines />
      <ToeicSettings />
      <Voices />
      <ProfileTools />
      <DataTools />
    </div>
  );
}

function Deadlines() {
  const deadlines = useStore((s) => s.settings.deadlines);
  const setDeadlines = useStore((s) => s.setDeadlines);
  const update = (id: string, p: Partial<Deadline>) => setDeadlines(deadlines.map((d) => (d.id === id ? { ...d, ...p } : d)));
  return (
    <div className="card">
      <h2>Échéances</h2>
      <p className="small muted">
        Valeurs de départ reprises de la notice 2027 : à revérifier sur la <a href={NOTICE_URL} target="_blank" rel="noreferrer">notice officielle</a>.
        Laissez la date vide si elle n’est pas encore connue. La ligne de type « TOEIC » sert au compte à rebours du module TOEIC.
      </p>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Échéance</th><th>Type</th><th>Date</th><th>Fin (si plusieurs jours)</th><th>Note</th><th></th></tr></thead>
          <tbody>
            {deadlines.map((d) => (
              <tr key={d.id}>
                <td><input value={d.label} onChange={(e) => update(d.id, { label: e.target.value })} aria-label="Intitulé" style={{ minWidth: 200 }} /></td>
                <td>
                  <select value={d.kind} onChange={(e) => update(d.id, { kind: e.target.value as DeadlineKind })} aria-label="Type">
                    {(Object.keys(KIND_LABELS) as DeadlineKind[]).map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
                  </select>
                </td>
                <td><input type="date" value={d.date} onChange={(e) => update(d.id, { date: e.target.value })} aria-label="Date" /></td>
                <td><input type="date" value={d.endDate ?? ''} onChange={(e) => update(d.id, { endDate: e.target.value || undefined })} aria-label="Date de fin" /></td>
                <td><input value={d.note ?? ''} onChange={(e) => update(d.id, { note: e.target.value })} aria-label="Note" style={{ minWidth: 180 }} /></td>
                <td><ConfirmButton onConfirm={() => setDeadlines(deadlines.filter((x) => x.id !== d.id))} label="Supprimer ?">✕</ConfirmButton></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button onClick={() => setDeadlines([...deadlines, { id: uid(), kind: 'autre', label: 'Nouvelle échéance', date: '' }])}>+ Ajouter une échéance</button>
        <ConfirmButton className="small" onConfirm={() => setDeadlines(defaultDeadlines())} label="Remettre les dates de départ ?">Rétablir les valeurs de départ</ConfirmButton>
      </div>
    </div>
  );
}

function ToeicSettings() {
  const target = useStore((s) => s.settings.toeicTarget);
  const updateSettings = useStore((s) => s.updateSettings);
  return (
    <div className="card">
      <h2>TOEIC</h2>
      <div className="form-grid">
        <label>Score visé (/990)
          <input type="number" min={10} max={990} step={5} value={target} onChange={(e) => updateSettings({ toeicTarget: Math.max(10, Math.min(990, Number(e.target.value) || 0)) })} />
        </label>
      </div>
    </div>
  );
}

function Voices() {
  const prefs = useStore((s) => s.settings.voices);
  const rate = useStore((s) => s.settings.speechRate);
  const updateSettings = useStore((s) => s.updateSettings);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    loadVoices().then(() => {
      setVoices(englishVoices());
      setLoaded(true);
    });
  }, []);
  const setPref = (code: string, uri: string) => {
    const v = { ...prefs };
    if (uri) v[code] = uri;
    else delete v[code];
    updateSettings({ voices: v });
  };
  const byAccent = Object.fromEntries(ACCENTS.map((a) => [a, voices.filter((v) => accentOf(v) === a)]));

  return (
    <div className="card">
      <h2>Voix du Listening</h2>
      {!speechSupported() ? (
        <div className="notice bad">Ce navigateur ne propose pas de synthèse vocale. Utilisez Chrome, Edge, Firefox ou Safari récents.</div>
      ) : loaded && voices.length === 0 ? (
        <div className="notice warn">Aucune voix anglaise trouvée. Le Listening affichera le texte à la place du son. Voir ci-dessous comment installer des voix.</div>
      ) : (
        <p className="small muted">
          {voices.length} voix anglaise{voices.length > 1 ? 's' : ''} détectée{voices.length > 1 ? 's' : ''} :
          {' '}{ACCENTS.map((a) => `${ACCENT_LABELS[a]} ${byAccent[a].length}`).join(' · ')}.
          « Automatique » choisit une voix de l’accent demandé (et du bon genre si possible) ; les voix marquées « hors ligne » fonctionnent sans Internet.
        </p>
      )}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Accent</th><th>Voix de femme</th><th>Voix d’homme</th></tr></thead>
          <tbody>
            {ACCENTS.map((acc) => (
              <tr key={acc}>
                <td>{ACCENT_LABELS[acc]}</td>
                {(['W', 'M'] as const).map((g) => {
                  const code = `${g}-${acc}`;
                  const sorted = [...voices].sort((a, b) => Number(accentOf(b) === acc) - Number(accentOf(a) === acc));
                  return (
                    <td key={g}>
                      <div className="row" style={{ flexWrap: 'nowrap' }}>
                        <select value={prefs[code] ?? ''} onChange={(e) => setPref(code, e.target.value)} aria-label={`Voix ${g === 'W' ? 'de femme' : 'd’homme'} ${ACCENT_LABELS[acc]}`} style={{ maxWidth: 260 }}>
                          <option value="">Automatique</option>
                          {sorted.map((v) => (
                            <option key={v.voiceURI} value={v.voiceURI}>
                              {v.name} ({v.lang}{guessGender(v) === 'W' ? ', femme' : guessGender(v) === 'M' ? ', homme' : ''}{v.localService ? ', hors ligne' : ', en ligne'})
                            </option>
                          ))}
                        </select>
                        <button className="small" onClick={() => testVoice(code, prefs, rate)} disabled={!voices.length}>▶ Tester</button>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="form-grid" style={{ marginTop: 12 }}>
        <label>Vitesse en entraînement : {rate.toFixed(2)}×
          <input type="range" min={0.8} max={1.2} step={0.05} value={rate} onChange={(e) => updateSettings({ speechRate: Number(e.target.value) })} />
        </label>
      </div>
      <p className="small muted">La vitesse est toujours 1× en mini-test et en examen blanc.</p>
      <details>
        <summary>Installer d’autres voix anglaises (britannique, australienne…)</summary>
        <ul className="small">
          <li><b>Windows 10/11</b> : Paramètres → Heure et langue → Langue et région → Ajouter une langue → « English (United Kingdom) », « English (Australia) »… en cochant « Synthèse vocale ». Redémarrez ensuite le navigateur.</li>
          <li><b>macOS</b> : Réglages Système → Accessibilité → Contenu énoncé → Voix du système → Gérer les voix → English. Téléchargez par exemple Daniel (UK), Karen (Australie), Samantha (US).</li>
          <li><b>Navigateur Edge</b> : propose des voix « Natural » très réalistes (elles nécessitent Internet).</li>
          <li><b>Android</b> : Paramètres → Accessibilité → Synthèse vocale → moteur Google → installer les données vocales anglaises.</li>
        </ul>
      </details>
    </div>
  );
}

function ProfileTools() {
  const replaceAll = useStore((s) => s.replaceAll);
  const pistes = useStore((s) => Object.keys(s.profile.pistes).length);
  const [msg, setMsg] = useState<{ kind: 'good' | 'bad'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const onFile = async (f: File) => {
    try {
      const p = parseProfile(await readFile(f));
      replaceAll(applyProfile(pickData(useStore.getState()), p));
      useStore.getState().resetToday();
      setMsg({ kind: 'good', text: 'Profil importé : horaires, congés, tâches du dossier, échéances et pistes d’entretien ajoutés. Vos séances et scores sont conservés.' });
    } catch (e) {
      setMsg({ kind: 'bad', text: (e as Error).message });
    }
    if (fileRef.current) fileRef.current.value = '';
  };
  return (
    <div className="card">
      <h2>Profil personnel</h2>
      <p className="small muted">
        Le fichier profil (<code>profil-….json</code>) contient vos informations personnelles : horaires, congés, état du dossier, échéances, pistes pour l’entretien.
        Il n’est pas publié avec l’appli : importez-le une fois sur chaque appareil. L’import complète vos données sans rien effacer.
      </p>
      <p className="small">Pistes d’entretien personnelles : <b>{pistes ? `${pistes} question${pistes > 1 ? 's' : ''}` : 'aucune'}</b>.</p>
      <label className="btn" style={{ flexDirection: 'row', color: 'var(--text)' }}>
        ⬆ Importer un fichier profil…
        <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      </label>
      {msg && <div className={`notice ${msg.kind}`} style={{ marginTop: 12, marginBottom: 0 }}>{msg.text}</div>}
    </div>
  );
}

function DataTools() {
  const state = useStore();
  const replaceAll = useStore((s) => s.replaceAll);
  const markExported = useStore((s) => s.markExported);
  const [msg, setMsg] = useState<{ kind: 'good' | 'bad'; text: string } | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [pending, setPending] = useState<ReturnType<typeof parseBackup> | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
  }, []);

  const doExport = () => {
    exportJSON(pickData(state));
    markExported();
    setMsg({ kind: 'good', text: 'Sauvegarde téléchargée (dossier Téléchargements). Rangez-la dans un endroit sûr (clé USB, cloud…).' });
  };

  const onFile = async (f: File) => {
    try {
      setPending(parseBackup(await readFile(f)));
      setMsg(null);
    } catch (e) {
      setMsg({ kind: 'bad', text: (e as Error).message });
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const counts = `${state.sessions.length} séances TOEIC, ${state.attempts.length} réponses, ${Object.keys(state.vocab).length} mots, ${state.externalScores.length} scores externes, ${state.pilotest.sessions.length} séances Pilotest`;

  return (
    <div className="card">
      <h2>Sauvegarde des données</h2>
      <p className="small muted">
        Vos données restent <b>uniquement dans ce navigateur, sur cet appareil</b>, à l’adresse <code>{location.origin}</code>. Rien n’est envoyé en ligne.
        Chaque appareil (ordinateur, iPhone) a ses propres données : pour passer de l’un à l’autre, exportez une sauvegarde ici et importez-la là-bas.
        Elles seraient perdues si vous effacez les données de navigation (ou supprimez l’icône de l’appli sur l’iPhone) : exportez régulièrement une sauvegarde.
      </p>
      <p className="small">Contenu actuel : {counts}.</p>
      <p className="small">
        Dernière sauvegarde : <b>{state.settings.lastExport ? formatDateTime(state.settings.lastExport) : 'jamais'}</b>
        {persisted !== null && <> · Stockage {persisted ? <span className="badge good wrap">✓ protégé contre l’effacement automatique</span> : <span className="badge warn wrap">▲ non protégé (le navigateur peut le vider s’il manque de place)</span>}</>}
      </p>
      <div className="row">
        <button className="primary" onClick={doExport}>⬇ Exporter une sauvegarde (JSON)</button>
        <label className="btn" style={{ flexDirection: 'row', color: 'var(--text)' }}>
          ⬆ Importer une sauvegarde…
          <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </label>
        <ConfirmButton onConfirm={() => { replaceAll(initialData()); setMsg({ kind: 'good', text: 'Toutes les données ont été effacées.' }); }} label="Tout effacer définitivement ?">Tout effacer</ConfirmButton>
      </div>
      {pending && (
        <div className="notice warn" style={{ marginTop: 12 }}>
          <p>Cette sauvegarde contient {pending.sessions.length} séances TOEIC, {pending.attempts.length} réponses et {pending.pilotest.sessions.length} séances Pilotest.
            L’importer <b>remplacera toutes les données actuelles</b>.</p>
          <div className="row">
            <button className="primary" onClick={() => { replaceAll(pending); setPending(null); setMsg({ kind: 'good', text: 'Sauvegarde importée.' }); }}>Remplacer mes données</button>
            <button onClick={() => setPending(null)}>Annuler</button>
          </div>
        </div>
      )}
      {msg && <div className={`notice ${msg.kind}`} style={{ marginTop: 12, marginBottom: 0 }}>{msg.text}</div>}
      <p className="small muted" style={{ marginTop: 12 }}>Exports CSV : scores TOEIC (page Scores externes), vocabulaire (page Vocabulaire), séances Pilotest (page Pilotest).</p>
    </div>
  );
}
