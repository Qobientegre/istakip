@echo off
REM Otomatik yedeklerin bulundugu klasoru acar. Sistem acilista ve her 24 saatte bir yedek alir (son 30 yedek saklanir).
if not exist "%~dp0veri\yedekler" mkdir "%~dp0veri\yedekler"
start "" explorer "%~dp0veri\yedekler"
