@echo off
REM Installs WebRajya Silent Print Bridge into Windows Startup (runs invisibly on boot)
set SCRIPT_DIR=%~dp0
set STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup

echo Installing WebRajya Silent Print Bridge to Windows Startup...
copy /Y "%SCRIPT_DIR%start-print-bridge-hidden.vbs" "%STARTUP_DIR%\WebRajya-Silent-Print.vbs" >nul

if errorlevel 1 (
  echo Failed to copy to Startup folder. Try running as Administrator.
  pause
  exit /b 1
)

echo Starting WebRajya Silent Print Bridge now in background...
wscript.exe "%STARTUP_DIR%\WebRajya-Silent-Print.vbs"
echo.
echo Done! Silent Print Bridge is running at http://127.0.0.1:9191 and will auto-start on boot.
pause
