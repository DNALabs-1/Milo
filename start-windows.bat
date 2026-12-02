@echo off
REM Double-click to start Milo on Windows.
cd /d "%~dp0"
title Milo
node -e "process.exit(+process.versions.node.split(String.fromCharCode(46))[0] < 22 ? 1 : 0)" >nul 2>nul
if not errorlevel 1 goto run
echo.
echo   Milo needs Node.js (free) to run, version 22 or newer.
echo.
where winget >nul 2>nul
if errorlevel 1 goto manual
choice /C YN /M "   Install Node.js for you now"
if errorlevel 2 goto manual
echo.
echo   Installing Node.js... (Windows may ask for permission - click Yes)
winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements
echo.
echo   Done. Close this window and double-click start-windows.bat again.
pause
exit /b 0
:manual
echo   Opening the free download page. Click the LTS button, install it,
echo   then double-click start-windows.bat again.
start "" https://nodejs.org/en/download
pause
exit /b 1
:run
echo Starting Milo... Keep this window open while you use it.
set MILO_LAUNCHER=loop
node server.js --open
:again
if %errorlevel%==75 (
  node server.js
  goto again
)
pause
