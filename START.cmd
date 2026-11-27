@echo off
cd /d "%~dp0"
if not exist "dist-3.0\SonixTerminal-3.0-Portable.exe" (
  echo Build 3.0 first using BUILD-PORTABLE.cmd
  pause
  exit /b 1
)
start "" "%~dp0dist-3.0\SonixTerminal-3.0-Portable.exe"
