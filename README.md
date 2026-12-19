# Prépa ENAC EPL/U

Appli web de préparation au concours EPL/U de l'ENAC, utilisable **en ligne** (GitHub Pages, installable sur iPhone) ou **en local** sur l'ordinateur.

**Adresse en ligne : https://dr76cgvzwy-source.github.io/prepa-enac/**

Contenu :

- **Module 1, TOEIC Listening & Reading** (disponible) : banque de questions originales, écoute par synthèse vocale, entraînement ciblé, mini-tests, examen blanc complet, score estimé, carnet d'erreurs en révision espacée, vocabulaire, tableau de bord.
- **Module 2, planning du jour** (disponible) : chaque jour, une liste courte de tâches qui tient dans vos créneaux libres, calculée à partir de votre calendrier IUT / entreprise (.ics), de vos préférences, de vos résultats Pilotest et des échéances. Cases à cocher, report de ce qui n'est pas fait, vue jour et vue semaine.
- **Module 3, suivi Pilotest** (disponible) : saisie des séances, graphiques par catégorie, moyenne glissante, catégories faibles, import et export CSV.
- **Oral d'anglais et entretien Psy 2** (disponible) : journaux radio fictifs lus par la synthèse vocale, simulation complète (20 min de préparation, 15 min de passage), résumés express, enregistrement de votre voix, auto-évaluation, préparation des questions d'entretien.

Vos données restent **sur votre appareil** (navigateur) : **aucune donnée n'est envoyée sur Internet**, même dans la version en ligne, qui ne fournit que le programme. Aucune information personnelle n'est dans le code : horaires, congés, dossier et pistes d'entretien viennent de vos réglages ou d'un **fichier profil** que vous importez (*Paramètres → Profil personnel*).

---

## 1. Installation (une seule fois)

### Étape 1 : installer Node.js

1. Allez sur <https://nodejs.org> et téléchargez la version **LTS** (le gros bouton vert).
2. Lancez l'installateur et acceptez les options par défaut.

Node.js est le moteur qui fait tourner l'appli. Version 22 ou plus récente recommandée (minimum 20.19).

### Étape 2 : placer le dossier

Décompressez l'archive `prepa-enac.zip` dans un dossier qui ne bougera plus, par exemple `Documents/prepa-enac`.

## 2. Lancer l'appli

### Sous Windows

Double-cliquez sur **`Lancer-Windows.bat`**.

- La première fois, l'installation des composants prend 1 à 2 minutes et **nécessite Internet**.
- Ensuite, le navigateur s'ouvre tout seul sur **<http://localhost:5317>**.
- **Laissez la fenêtre noire ouverte** pendant que vous utilisez l'appli. Fermez-la pour arrêter l'appli.

Si Windows affiche « Windows a protégé votre ordinateur », cliquez sur « Informations complémentaires », puis « Exécuter quand même ».

### Sous macOS

Faites un **clic droit** sur **`Lancer-Mac.command`**, puis **Ouvrir** (la première fois seulement, pour passer l'avertissement « développeur non identifié »). Ensuite, un double-clic suffit.

Si le fichier refuse de s'ouvrir, ouvrez l'application **Terminal** et tapez :

```bash
cd ~/Documents/prepa-enac      # adaptez le chemin
npm install                     # la première fois seulement
npm start
```

### Sous Linux

```bash
./lancer-linux.sh
```

### Ce qu'il faut retenir

- L'adresse de l'appli est toujours **<http://localhost:5317>**. Vous pouvez l'ajouter à vos favoris.
- Une fois installée, l'appli **fonctionne hors ligne**.
- Navigateur conseillé : **Chrome ou Edge** (les plus fiables pour la synthèse vocale). Firefox et Safari fonctionnent aussi.

## 3. Vos données et leur sauvegarde

Les données (réponses, scores, vocabulaire, séances Pilotest, planning) sont enregistrées **dans le navigateur de chaque appareil**, rangées par adresse (`http://localhost:5317` en local, l'adresse GitHub Pages en ligne). Conséquences :

- Utilisez toujours **le même navigateur** et **la même adresse**.
- Chaque appareil a ses propres données : pour passer de l'ordinateur à l'iPhone, exportez une sauvegarde d'un côté et importez-la de l'autre.
- Si vous effacez les « données de navigation » (ou supprimez l'icône de l'appli sur l'iPhone), les données de l'appli disparaissent.

**Sauvegardez régulièrement** : *Paramètres → Exporter une sauvegarde (JSON)*. Un fichier `prepa-enac-sauvegarde-AAAA-MM-JJ.json` arrive dans vos Téléchargements ; copiez-le sur une clé USB ou dans votre cloud. L'accueil vous le rappelle si la dernière sauvegarde a plus de 7 jours.

Pour restaurer : *Paramètres → Importer une sauvegarde* (cela remplace les données actuelles).

Exports CSV (ouvrables dans Excel) : scores TOEIC (*Scores externes*), vocabulaire (*Vocabulaire*), séances Pilotest (*Pilotest*).

## 4. Utilisation

### TOEIC

| Mode | Pour quoi faire |
|---|---|
| **Entraînement ciblé** | Une partie (1 à 7), filtrée par difficulté et par thème. Correction et explication après chaque réponse, réécoute possible, transcription affichée après la réponse. |
| **Mini-test** (≈ 30 questions, ≈ 20 min) | Mixte, Listening seul ou Reading seul. Audio joué une seule fois, rythme imposé, Reading chronométré, correction à la fin, score estimé. |
| **Examen blanc** (200 questions, ≈ 2 h) | Conditions réelles : Listening au rythme de l'audio sans retour en arrière, puis Reading de 75 min avec navigation libre. |
| **Révision** | Les questions ratées reviennent le lendemain, puis après 3, 7, 14, 30 et 60 jours tant que vous répondez juste. Les mots de vocabulaire des questions ratées arrivent dans une liste de cartes. |
| **Scores externes** | Saisie des scores de tests officiels d'entraînement ou de livres : ils s'ajoutent à la courbe. |

Raccourcis clavier pour les questions simples : **A B C D** (ou 1 2 3 4) pour répondre, **Entrée** pour continuer.

**Si une séance est interrompue** (page fermée, ordinateur en veille), elle reprend là où vous en étiez. Attention : le chronomètre du Reading continue de tourner.

**Score estimé.** ETS ne publie pas de table officielle de conversion. L'appli utilise une table approximative (fichier `src/lib/scoring.ts`), ramenée sur 100 questions par section. Une estimation sur un mini-test est moins fiable que sur un examen complet. Pour 940, il faut environ 93 % de bonnes réponses dans chaque section.

**Partie 1 (photos).** Les « photos » sont décrites en français, pour ne pas vous souffler le vocabulaire anglais que vous devez reconnaître à l'oral.

### Voix anglaises

L'écoute utilise les voix installées sur votre ordinateur (accents américain, britannique, australien et canadien si disponibles). Dans *Paramètres → Voix du Listening* : choix d'une voix par accent et par genre, bouton « Tester », vitesse d'entraînement (toujours 1× en mini-test et en examen).

Pour installer plus de voix :

- **Windows** : Paramètres → Heure et langue → Langue et région → Ajouter une langue → *English (United Kingdom)*, *English (Australia)*… avec l'option « Synthèse vocale ». Redémarrez le navigateur.
- **macOS** : Réglages Système → Accessibilité → Contenu énoncé → Voix du système → Gérer les voix → English (par ex. Daniel UK, Karen Australie).
- **Edge** propose des voix « Natural » très réalistes, mais elles demandent Internet.

S'il n'y a aucune voix anglaise, l'appli affiche le texte à la place du son.

### Pilotest

Saisissez chaque séance : date, catégorie, test, score (en %, points ou percentile), durée, difficulté, ressenti, commentaire. Les six catégories de départ sont des exemples : renommez-les, archivez-les ou ajoutez les vôtres. L'appli trace l'évolution par catégorie avec une moyenne glissante sur 5 séances et liste les catégories **à travailler en priorité** (niveau plus bas que les autres, tendance à la baisse, ou jamais travaillées). Ce classement servira au planning (module 2).

**Import CSV** : une ligne par séance, séparateur `;` ou `,`, colonnes
`date;categorie;test;score;unite;score_max;duree_min;difficulte;ressenti;commentaire`
(seules `date`, `categorie` et `score` sont obligatoires ; date au format `JJ/MM/AAAA` ou `AAAA-MM-JJ`). Un modèle est téléchargeable sur la page.

### Planning du jour (module 2)

**Première fois** : *Planning → Réglages du planning*.

1. **Importez votre calendrier** `.ics` (l'export de votre emploi du temps IUT / alternance). L'appli en tire, jour par jour, les journées de cours (avec l'heure de fin du dernier cours) et les journées entreprise. Le fichier est lu sur votre appareil ; ni les intitulés, ni les salles, ni les noms ne sont gardés. Réimportez-le si l'emploi du temps change.
2. **Vos réglages** : importez votre fichier profil (*Paramètres → Profil personnel*) ou saisissez vos horaires. Les valeurs marquées « ◆ proposé » n'ont pas encore été confirmées : ajustez-les, puis cliquez sur « J'ai vérifié ces réglages ».
3. **Exceptions** : congés, ski, examens, jours de vol, jours fériés… Pour chaque période : journée libre (séance longue le matin), révision légère (30 min) ou rien.

**Ensuite, chaque jour** : la liste du jour apparaît sur l'accueil et dans *Planning*. Cochez ce qui est fait. Ce qui n'est pas coché est reporté au lendemain (une seule fois, sans dépasser 60 % du temps du lendemain) ; le bouton ✕ « passe » une tâche sans la reporter. Après un changement de réglages, cliquez sur « Recalculer la liste du jour » (ce qui est coché est gardé).

Comment la liste est construite :

- **Temps disponible** : le soir, de l'heure de début choisie à l'heure limite, plafonné à la durée maximale ; la course (en rentrant) et le dîner se placent avant. Si vous rentrez tard, le début est décalé d'autant. Heure de début laissée vide : révisions dès le retour, dîner ensuite. Le samedi matin, la durée choisie ; rien le jour de repos.
- **Course à pied** : le nombre de soirs choisi, répartis automatiquement (jamais deux jours de suite si possible, de préférence les soirs les moins chargés), ou les jours que vous imposez. Pas de course les jours d'épreuve.
- **Phases**, calées sur les échéances : jusqu'au TOEIC, TOEIC en priorité (examens blancs les deux derniers samedis, veille légère) ; jusqu'à la date limite du dossier, dossier et révisions allégées ; jusqu'à Psy 1, Pilotest en priorité avec oral d'anglais régulier et entretien Psy 2 en fond ; jusqu'à Psy 2, oral d'anglais et entretien en priorité.
- **Pilotest** : la première séance du jour porte sur une catégorie faible, en baisse ou jamais travaillée ; indiquez dans *Pilotest → Catégories* si chaque catégorie relève de Psy 1 ou de Psy 2.
- **Tâches ponctuelles** (dossier…) : réparties avant leur échéance. Ajoutez-les dans les réglages (ou via le fichier profil) ; durées à ajuster.
- **Alertes** : l'appli signale les épreuves qui tombent un jour de cours ou de travail (absence à prévoir).
- **Rappels** : en bas de la page *Planning*, « Créer le fichier de rappels (.ics) » produit les séances des semaines à venir (heure, durée, contenu, alerte). Sur l'iPhone (depuis l'icône de l'appli ou dans Safari), créez le fichier puis touchez « Ajouter tout » : le Calendrier vous prévient même appli fermée. Refaites un fichier après un changement de réglages (sans réimporter deux fois la même période).

### Oral d'anglais et entretien Psy 2

- **Simulation complète** : 4 enregistrements tirés au sort, préparation chronométrée (20 min par défaut), choix de 2 enregistrements, brouillon, puis passage (15 min au plus) : résumés, puis questions de discussion lues par un « examinateur ». Bilan : points clés restitués, texte, vocabulaire, auto-évaluation sur 5 critères.
- **Résumé express** : un bulletin, 2 écoutes, 2 minutes de résumé, bilan. Environ 15 minutes.
- **Séance externe** : notez vos résumés de vrais journaux radio (BBC, NPR).
- **Enregistrement** (facultatif) : le bouton 🎙 enregistre votre voix pour vous réécouter. L'enregistrement reste dans la page et disparaît quand vous la quittez ; « Télécharger » pour le garder.
- **Entretien Psy 2** : 16 questions types avec conseils et pistes (personnalisées si votre fichier profil en contient) ; vos notes sont enregistrées ; le mode « répétition » tire une question et la chronomètre.

Les 12 bulletins sont des textes **fictifs** écrits pour l'appli. Le format (20 min de préparation sur 2 des 4 enregistrements, puis résumé et discussion en 15 min au plus) est repris de la notice 2027 : **à revérifier**, ainsi que le nombre d'écoutes autorisé (réglable sur la page *Oral d'anglais*).

### Échéances

*Paramètres → Échéances* : les dates de départ viennent de la notice 2027 et sont **à revérifier** sur la [notice officielle](https://concours.enac.fr/concours/c13649/N_fr_EPLUP27WEB.pdf). Les dates inconnues (votre session TOEIC, objectif de dépôt, résultat de présélection, visite médicale) sont laissées vides : complétez-les (ou importez votre profil). Psy 2 couvre le 14 **et** le 15 juin tant que la date exacte n'est pas connue. Ces dates pilotent les phases du planning.

## 5. Utiliser l'appli sur téléphone

### Version en ligne, installée sur l'iPhone (recommandé)

1. Ouvrez **https://dr76cgvzwy-source.github.io/prepa-enac/** dans **Safari**.
2. Bouton **Partager** (carré avec une flèche) → **« Sur l'écran d'accueil »** → Ajouter. L'appli a son icône et fonctionne **hors ligne**.
3. Ouvrez-la depuis l'icône, puis *Paramètres* : importez votre **fichier profil**, et/ou une **sauvegarde** exportée depuis l'ordinateur (AirDrop, mail ou Fichiers).
4. Exportez régulièrement une sauvegarde depuis l'iPhone : supprimer l'icône supprime ses données.

Les mises à jour publiées arrivent toutes seules (à l'ouverture, avec une connexion).

### Par le Wi-Fi, depuis l'ordinateur

1. Lancez l'appli avec `npm run telephone` (dans le Terminal, dans le dossier de l'appli).
2. L'adresse « Network » affichée (par ex. `http://192.168.1.20:5317`) est accessible depuis un téléphone **connecté au même Wi-Fi**.
3. Les données du téléphone sont **séparées** de celles de l'ordinateur. Pour les transférer, exportez une sauvegarde d'un côté et importez-la de l'autre.
4. Dans ce mode, l'iPhone n'autorise pas le micro (adresse non sécurisée) et l'ordinateur doit rester allumé.

Les voix disponibles sur téléphone dépendent du système (Android : moteur Google ; iPhone : voix iOS).

## 6. Ajouter des questions TOEIC

Les questions sont dans `src/data/questions/`, un fichier JSON par partie. **Tout nouveau fichier `.json` placé dans ce dossier est chargé automatiquement** au prochain lancement. Ne copiez pas de contenu ETS protégé : écrivez ou faites générer des questions originales.

Le plus simple : ouvrir Claude Code dans le dossier et demander, par exemple, « ajoute 20 questions de Partie 5 difficiles sur les conjonctions dans `part5-extra.json` ». Puis vérifiez avec :

```bash
npm run verifier
```

La commande signale toute erreur (id en double, mauvaise réponse hors limites, blanc manquant…). La page *Banque de questions* de l'appli liste aussi les éventuels problèmes.

### Format

Chaque fichier contient `{ "items": [ ... ] }`. Un *item* est un élément d'examen (une phrase, une conversation, un texte…) avec une ou plusieurs questions. `answer` est l'index de la bonne réponse : 0 = A, 1 = B, 2 = C, 3 = D. `difficulty` : 1 facile, 2 moyen, 3 difficile. Les voix s'écrivent `genre-accent` : `W-US`, `M-GB`, `W-AU`, `M-CA`, `M2-GB` (deuxième homme)…

Partie 5 (une phrase à trous, `___` marque le blanc) :

```json
{ "id": "p5-x01", "part": 5, "difficulty": 2, "theme": "Grammaire : prépositions",
  "questions": [{ "id": "p5-x01-q1",
    "prompt": "The report must be submitted ___ Friday.",
    "options": ["by", "until", "since", "during"], "answer": 0,
    "explanation": "« by » = au plus tard.", "focus": "by / until" }] }
```

Partie 3 (conversation, 3 questions) :

```json
{ "id": "p3-x01", "part": 3, "difficulty": 2, "theme": "Bureau",
  "audio": [ { "v": "W-GB", "t": "Hi Tom, ..." }, { "v": "M-US", "t": "Sure, ..." } ],
  "questions": [ { "id": "p3-x01-q1", "prompt": "What is the woman asking for?",
    "options": ["...", "...", "...", "..."], "answer": 2, "explanation": "..." } ],
  "vocab": [ { "en": "to book", "fr": "réserver" } ] }
```

Autres parties : regardez les fichiers existants (`part1.json` : champ `scene` décrit en français et `voices` ; `part2.json` : `prompt` entendu et 3 options ; `part6.json` : blancs `{{1}}` à `{{4}}` dans le texte ; `part7.json` : `passages` et `set` simple/double/triple ; champ `graphic` pour les questions avec tableau).

## 7. Dépannage

| Problème | Solution |
|---|---|
| « Node.js n'est pas installé » | Installez la version LTS depuis nodejs.org, puis redémarrez l'ordinateur. |
| « Port 5317 is already in use » | L'appli tourne déjà dans une autre fenêtre : utilisez-la, ou fermez-la avant de relancer. |
| Mes données ont disparu | Vérifiez l'adresse (`http://localhost:5317`, pas `127.0.0.1`) et le navigateur. Sinon, importez votre dernière sauvegarde. |
| Pas de son | *Paramètres → Voix* : testez les voix ; installez des voix anglaises ; vérifiez le volume. Si le navigateur affiche « Lancer l'écoute », cliquez dessus. |
| La voix s'arrête au milieu | Choisissez une voix marquée « hors ligne » dans les Paramètres. |

## 8. Pour les développeurs (et Claude Code)

- Pile : Vite + React + TypeScript, état avec zustand, stockage IndexedDB (idb-keyval). Pas de serveur ni de dépendance réseau.
- `npm run dev` : mode développement (même port 5317). `npm test` : tests automatiques. `npm run build` : vérification des types et compilation.
- Organisation :
  - `src/data/` : types, chargement et validation de la banque, questions JSON ;
  - `src/lib/` : stockage et migration des données (`store.ts`, schéma 4), fichier profil (`profile.ts`), rappels `.ics` (`reminders.ts`), types du planning et de l'oral (`planTypes.ts`), lecture des `.ics` (`ics.ts`), moteur du planning (`planner.ts`, fonctions pures testées dans `planner.test.ts`), conversion de score (`scoring.ts`), révision espacée (`srs.ts`), construction des séances (`testBuilder.ts`), synthèse vocale (`speech.ts`), calculs Pilotest (`pilotest.ts`), CSV et sauvegardes (`files.ts`) ;
  - `src/data/oral/` : bulletins radio (`bulletins.json`) et questions d'entretien (`entretien.json`) ;
  - `src/pages/` : une page par écran (`planning/`, `oral/`, `toeic/`, `pilotest/`) ; `src/components/` : graphiques SVG, vues des questions.
- Mode hors ligne : `sw.js` est généré au build par un petit plugin dans `vite.config.ts` ; manifeste et icônes dans `public/`. `base: './'` : le même build marche en local et sur GitHub Pages.
- Publication : `.github/workflows/pages.yml` (tests, build, déploiement à chaque push sur `main`).
- **Aucune donnée personnelle dans le dépôt** (public) : les valeurs propres à l'utilisateur passent par le fichier profil (`profil-*.json`, ignoré par git).
- Le planificateur utilise `weakCategories()` (`src/lib/pilotest.ts`) et les échéances (`settings.deadlines`).
