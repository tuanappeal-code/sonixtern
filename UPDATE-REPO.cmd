@echo off
REM ============================================================
REM  Sonix Terminal - Day code da fix len GitHub
REM  Cach dung:
REM    UPDATE-REPO.cmd                      -> chi commit local
REM    UPDATE-REPO.cmd ghp_TOKENMOI         -> commit + push
REM  Token classic (quyen repo): https://github.com/settings/tokens
REM ============================================================
setlocal
cd /d H:\SonixTerminal-3.0
set GIT=%LOCALAPPDATA%\mingit\cmd\git.exe
if not exist "%GIT%" (echo [X] Khong tim thay MinGit o %GIT% & exit /b 1)

"%GIT%" -c user.name="tuanappeal-code" -c user.email="tuanappeal-code@users.noreply.github.com" add -A
"%GIT%" -c user.name="tuanappeal-code" -c user.email="tuanappeal-code@users.noreply.github.com" diff --cached --quiet
if %errorlevel%==0 (echo [=] Khong co thay doi nao de commit. & goto push)

"%GIT%" -c user.name="tuanappeal-code" -c user.email="tuanappeal-code@users.noreply.github.com" commit -m "Sonix Terminal fixes"
if errorlevel 1 (echo [X] Commit loi & exit /b 1)
echo [OK] Da commit.

:push
if "%~1"=="" (echo [i] Khong co token -> chi commit local. Push tay: %GIT% push https://TOKEN@github.com/tuanappeal-code/sonixtern.git main & exit /b 0)
"%GIT%" push "https://%~1@github.com/tuanappeal-code/sonixtern.git" main
if errorlevel 1 (echo [X] Push loi - kiem tra token/quyen repo) else (echo [OK] Da push len github.com/tuanappeal-code/sonixtern)
