# Prépa ENAC EPL/U : consignes pour Claude Code

- Parler en français à l'utilisateur, qui n'est pas développeur : expliquer comment lancer et tester en quelques étapes simples.
- Ne jamais inventer une donnée le concernant (dates, horaires, scores, emploi du temps) : la demander ou la rendre paramétrable dans l'appli.
- **Dépôt public** : aucune donnée personnelle dans le code, les tests, le README ou les commits (nom, employeur, horaires, congés, dossier, parcours). Ces valeurs passent par le fichier profil (`profil-*.json`, ignoré par git, importé dans Paramètres) ou les réglages.
- Données uniquement sur l'appareil (IndexedDB) : aucun appel réseau dans l'appli. En local, adresse fixe http://localhost:5317 ; en ligne, GitHub Pages (même build, `base: './'`).
- Questions TOEIC : contenu original uniquement (pas de contenu ETS). Après ajout, lancer `npm run verifier`.
- Avant de livrer : `npm test` et `npm run build` doivent passer.
- Planning : moteur dans `src/lib/planner.ts` (fonctions pures, tests dans `planner.test.ts` sur un profil fictif). Valeurs par défaut neutres dans `src/lib/planTypes.ts` ; un réglage non confirmé est signalé « ◆ proposé ».
- Toute évolution du format des données : incrémenter `SCHEMA` et compléter `normalizeData()` (src/lib/store.ts), qui sert à la fois à la migration et à l'import des sauvegardes.
- Ne jamais copier un calendrier .ics réel (données personnelles) dans le projet : tests sur des calendriers fictifs.
- Fichiers ajoutés dans `public/` : les ajouter à la liste du plugin service worker dans `vite.config.ts`.
- Voir README.md (section 8) pour l'organisation du code.
