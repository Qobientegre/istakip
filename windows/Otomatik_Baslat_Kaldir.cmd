@echo off
REM Otomatik baslatmayi kaldirir ve calisan sistemi durdurur. Yonetici olarak calistirin.
net session >nul 2>&1
if errorlevel 1 (
  echo Bu dosyayi sag tiklayip "Yonetici olarak calistir" ile acin.
  pause
  exit /b 1
)
call "%~dp0Durdur.cmd" nopause
schtasks /delete /tn "UretimIsTakip" /f
pause
