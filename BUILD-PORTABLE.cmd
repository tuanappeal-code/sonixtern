@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 goto fail
node "%~dp0build-portable.js"
if errorlevel 1 goto fail
if /i not "%~1"=="/quiet" explorer "%~dp0dist-3.0"
if /i not "%~1"=="/quiet" pause
exit /b 0
:fail
echo Build failed. Check BUILD-LOG.txt. No old session data was deleted.
if /i not "%~1"=="/quiet" pause
exit /b 1
