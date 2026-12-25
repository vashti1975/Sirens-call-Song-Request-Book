@echo off
setlocal DisableDelayedExpansion
title Siren's Call Songbook - Website Setup
cd /d "%~dp0"
if not exist "setup.mjs" goto missing
if not exist "dist\server\index.js" goto missing
set "ROOT=%LOCALAPPDATA%\SirenSongbook"
set "NODEVER=v24.24.0"
set "ARCH=x64"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "ARCH=arm64"
if /i "%PROCESSOR_ARCHITEW6432%"=="ARM64" set "ARCH=arm64"
set "RUNTIME=%ROOT%\runtime\node-%NODEVER%-win-%ARCH%"
if exist "%RUNTIME%\node.exe" goto run
echo Preparing the installer (first setup only)...
powershell.exe -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; $v=$env:NODEVER; $a=$env:ARCH; $file='node-'+$v+'-win-'+$a+'.zip'; $parent=Join-Path $env:ROOT 'runtime'; New-Item -ItemType Directory -Force $parent | Out-Null; $zip=Join-Path $parent $file; $expected=if($a -eq 'arm64'){'e182bd1026a6811c5ef22d8380dcc0bbb78006f752ee911f830f9b418e0da22f'}else{'97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'}; try { [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing -Uri ('https://nodejs.org/dist/'+$v+'/'+$file) -OutFile $zip; if((Get-FileHash -Algorithm SHA256 $zip).Hash.ToLowerInvariant() -ne $expected){throw 'Download checksum mismatch. Do not run this download.'}; Expand-Archive -LiteralPath $zip -DestinationPath $parent -Force } finally { Remove-Item -LiteralPath $zip -Force -ErrorAction SilentlyContinue }"
if errorlevel 1 goto failed
:run
if not exist "%RUNTIME%\node.exe" goto failed
"%RUNTIME%\node.exe" "%~dp0setup.mjs"
if errorlevel 1 goto failed
echo.
pause
exit /b 0
:missing
echo Extract ALL files from Songbook Website Setup.zip before opening Install.cmd.
goto failed
:failed
echo.
echo Setup did not finish. Your existing songbook and data have not been deleted.
pause
exit /b 1
