@echo off
REM Ortak hazirlik: Node.js kontrolu, ayar dosyasi ve klasorler.
set "KOK=%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. https://nodejs.org adresinden LTS surumunu kurup tekrar deneyin.
  exit /b 1
)
for /f "tokens=1 delims=v." %%V in ('node -v') do set "NODE_ANA=%%V"
if %NODE_ANA% LSS 22 (
  echo Node.js 22 veya daha yeni bir surum gerekli. Su anki surum:
  node -v
  exit /b 1
)
if not exist "%KOK%\ayarlar.env" (
  copy "%KOK%\app\ayarlar.ornek.env" "%KOK%\ayarlar.env" >nul
  echo ayarlar.env olusturuldu. Lutfen doldurup kaydedin, sonra tekrar baslatin.
  notepad "%KOK%\ayarlar.env"
  exit /b 1
)
set "MIGRATIONS_DIR=%KOK%\app\drizzle"
set "ADMIN_STATIC_DIR=%KOK%\app\admin"
set "PGLITE_DIR=%KOK%\veri\veritabani"
set "BACKUP_DIR=%KOK%\veri\yedekler"
if not exist "%KOK%\veri" mkdir "%KOK%\veri"
exit /b 0
