@echo off
chcp 65001 >nul
title Prepa ENAC - laisser cette fenetre ouverte
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js n'est pas installe.
  echo Installez la version LTS depuis https://nodejs.org puis relancez ce fichier.
  echo.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Premiere installation : telechargement des composants, 1 a 2 minutes...
  call npm install
  if errorlevel 1 (
    echo L'installation a echoue. Verifiez la connexion Internet puis relancez.
    pause
    exit /b 1
  )
)
echo.
echo L'appli va s'ouvrir dans le navigateur : http://localhost:5317
echo Laissez cette fenetre ouverte pendant l'utilisation. Fermez-la pour arreter l'appli.
echo.
call npm start
pause
