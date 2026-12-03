@echo off
REM 8788 portunda calisan sistemi durdurur (arka planda calisiyorsa da).
set "BULUNDU="
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":8788 " ^| findstr "LISTENING"') do (
  taskkill /PID %%P /F >nul 2>&1
  set "BULUNDU=1"
)
if defined BULUNDU (echo Sistem durduruldu.) else (echo Calisan sistem bulunamadi.)
if not "%~1"=="nopause" pause
