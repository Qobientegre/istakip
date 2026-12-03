@echo off
REM Bilgisayar acildiginda sistemi arka planda otomatik baslatir. Yonetici olarak calistirin.
net session >nul 2>&1
if errorlevel 1 (
  echo Bu dosyayi sag tiklayip "Yonetici olarak calistir" ile acin.
  pause
  exit /b 1
)
schtasks /create /tn "UretimIsTakip" /tr "\"%~dp0app\arkaplan.cmd\"" /sc onstart /delay 0000:30 /ru SYSTEM /rl HIGHEST /f
if errorlevel 1 (
  echo Gorev olusturulamadi.
  pause
  exit /b 1
)
schtasks /run /tn "UretimIsTakip"
echo.
echo Tamam. Sistem simdi arka planda basladi ve bilgisayar her acildiginda otomatik baslayacak.
echo Kayitlar: %~dp0veri\gunluk.log
pause
