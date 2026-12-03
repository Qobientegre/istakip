@echo off
REM Zamanlanmis gorev tarafindan cagrilir; ciktilari veri\gunluk.log dosyasina yazar.
cd /d "%~dp0.."
if not exist "%~dp0..\ayarlar.env" exit /b 1
if not exist "%~dp0..\veri" mkdir "%~dp0..\veri"
call "%~dp0ortam.cmd" >> "%~dp0..\veri\gunluk.log" 2>&1 || exit /b 1
node --env-file="%~dp0..\ayarlar.env" "%~dp0server.js" >> "%~dp0..\veri\gunluk.log" 2>&1
