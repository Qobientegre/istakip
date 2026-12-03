@echo off
REM Uretim Is Takip Sistemi - sunucuyu bu pencerede baslatir. Pencereyi kapatirsaniz sistem durur.
cd /d "%~dp0"
call "%~dp0app\ortam.cmd" || goto :hata
echo.
echo Uretim Is Takip Sistemi baslatiliyor...
echo Bu bilgisayarda: http://localhost:8788
echo Durdurmak icin bu pencereyi kapatin.
echo.
node --env-file="%~dp0ayarlar.env" "%~dp0app\server.js"
:hata
pause
