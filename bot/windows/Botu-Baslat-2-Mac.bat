@echo off
chcp 65001 >nul
rem Vezir Lichess botu: 2 oyun x 4 is parcacigi (cok mac gereken geceler)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0baslat.ps1" bot2 %*
