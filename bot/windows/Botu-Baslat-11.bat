@echo off
chcp 65001 >nul
rem Vezir Lichess botu: 1 oyun x 11 is parcacigi (en guclu hal; bilgisayar yalniz bota ayrilinca)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0baslat.ps1" bot11 %*
