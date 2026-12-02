@echo off
setlocal
set "GAME_DIR=%~dp0"
for %%I in ("%GAME_DIR%..\..") do set "SITE_ROOT=%%~fI"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js nao foi encontrado. Instale o Node.js para abrir o jogo localmente.
  pause
  exit /b 1
)

if not exist "%GAME_DIR%node_modules\vite\bin\vite.js" (
  echo As dependencias do CV Xadrez Arena 3D nao foram instaladas nesta copia.
  pause
  exit /b 1
)

pushd "%SITE_ROOT%"
start "CV GAMES - servidor local" /min node "%GAME_DIR%node_modules\vite\bin\vite.js" --config "%GAME_DIR%vite.config.ts" --host 127.0.0.1 --port 4178 --strictPort
timeout /t 5 /nobreak >nul
start "" "http://127.0.0.1:4178/games/cv-xadrez-arena/portal.html"
popd
