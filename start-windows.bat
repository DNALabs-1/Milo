@echo off
REM Double-click to start Jarvis on Windows.
cd /d "%~dp0"
node -e "process.exit(+process.versions.node.split(String.fromCharCode(46))[0] < 22 ? 1 : 0)" >nul 2>nul
if errorlevel 1 (
  echo Jarvis needs Node.js version 22 or newer.
  echo Download it from https://nodejs.org ^(the LTS button^), install it, then double-click this file again.
  start "" https://nodejs.org
  pause
  exit /b 1
)
title Jarvis
echo Starting Jarvis... Keep this window open while you use it.
node server.js --open
pause
