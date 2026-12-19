#!/bin/bash
# Lance l'appli Prépa ENAC (double-clic ; la première fois : clic droit > Ouvrir)
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "Node.js n'est pas installé."
  echo "Installez la version LTS depuis https://nodejs.org puis relancez ce fichier."
  read -r -p "Appuyez sur Entrée pour fermer."
  exit 1
fi
if [ ! -d node_modules ]; then
  echo "Première installation : téléchargement des composants, 1 à 2 minutes..."
  if ! npm install; then
    echo "L'installation a échoué. Vérifiez la connexion Internet puis relancez."
    read -r -p "Appuyez sur Entrée pour fermer."
    exit 1
  fi
fi
echo ""
echo "L'appli va s'ouvrir dans le navigateur : http://localhost:5317"
echo "Laissez cette fenêtre ouverte pendant l'utilisation. Fermez-la pour arrêter l'appli."
echo ""
npm start
