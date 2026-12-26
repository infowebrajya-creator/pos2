@echo off
REM WebRajya POS - Zero-Dialog Silent Kiosk Printing Launcher (Windows)
REM Double-click to open WebRajya POS without any Chrome/Edge Print Dialog.

set URL=https://pos2-amber.vercel.app
set PROFILE_DIR=%LOCALAPPDATA%\WebRajyaPOSChrome

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --app=%URL% --kiosk-printing --user-data-dir="%PROFILE_DIR%"
  exit /b 0
)

if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" --app=%URL% --kiosk-printing --user-data-dir="%PROFILE_DIR%"
  exit /b 0
)

if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app=%URL% --kiosk-printing --user-data-dir="%PROFILE_DIR%"
  exit /b 0
)

if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --app=%URL% --kiosk-printing --user-data-dir="%PROFILE_DIR%"
  exit /b 0
)

echo Could not find Google Chrome or Microsoft Edge.
pause
