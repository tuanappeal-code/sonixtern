@echo off
setlocal
cd /d "%~dp0"
echo Sonix Terminal - local update, no Python.
echo Save your work and exit old Sonix from the tray menu before updating.
call "%~dp0BUILD-PORTABLE.cmd" /quiet
if errorlevel 1 goto fail
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Windows.Forms; $d=New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description='Choose the folder containing your OLD Sonix Portable EXE'; if($d.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK){exit 2}; $dst=$d.SelectedPath; if(-not (Get-ChildItem -LiteralPath $dst -Filter '*Sonix*Portable*.exe' -File)){throw 'No old Sonix Portable EXE found in selected folder'}; $data=Join-Path $dst 'SonixTerminal-data'; $rollback=@(); if(Test-Path -LiteralPath $data){$backup=Join-Path $dst ('SonixTerminal-data-backup-'+[guid]::NewGuid().ToString('N')); Copy-Item -LiteralPath $data -Destination $backup -Recurse -ErrorAction Stop; Write-Host ('Backup du lieu: '+$backup); $rollback+='Data backup: '+$backup}else{Write-Warning 'No portable data folder found. Verify the old app data location manually.'}; $old=Get-ChildItem -LiteralPath $dst -Filter 'SonixTerminal-*-Portable.exe' | Sort-Object Name; foreach($o in $old){$rb=$o.FullName+'.pre30-'+[guid]::NewGuid().ToString('N').Substring(0,8); Copy-Item -LiteralPath $o.FullName -Destination $rb; $rollback+='EXE backup: '+$rb; Write-Host ('Backup EXE: '+$rb)}; $target=Join-Path $dst 'SonixTerminal-3.0-Portable.exe'; if(Test-Path -LiteralPath $target){throw 'Version 3.0 already exists in that folder; no files overwritten.'}; Copy-Item -LiteralPath 'dist-3.0\SonixTerminal-3.0-Portable.exe' -Destination $target -ErrorAction Stop; if((Get-FileHash -LiteralPath $target).Hash -ne (Get-FileHash -LiteralPath 'dist-3.0\SonixTerminal-3.0-Portable.exe').Hash){throw 'Copy verification failed'}; Set-Content -LiteralPath (Join-Path $dst 'ROLLBACK-3.0.txt') -Value ($rollback -join [Environment]::NewLine) -Encoding UTF8; Write-Host 'Da ghi ROLLBACK-3.0.txt'; Write-Host ('Open manually: '+$target); explorer.exe $dst"
if errorlevel 1 goto fail
echo Update copied successfully. Old EXE and data remain available. Open only one version at a time.
pause
exit /b 0
:fail
echo Update stopped. Check the messages above. Old EXE was not removed.
pause
exit /b 1
