@echo off
cd /d "%~dp0"
set EXE=
for /f "delims=" %%F in ('dir /b /o:d "dist-3.0\SonixTerminal-*-Portable.exe" 2^>nul') do set EXE=%%F
if not defined EXE (
  echo Build first using BUILD-PORTABLE.cmd
  pause
  exit /b 1
)
start "" "%~dp0dist-3.0\%EXE%"
