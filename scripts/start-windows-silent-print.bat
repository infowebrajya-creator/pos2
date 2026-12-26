@echo off
title WebRajya Silent Print Bridge (Do Not Close)
echo Starting WebRajya Silent Print Bridge on http://127.0.0.1:9191 ...
node "%~dp0print-bridge.cjs"
pause
