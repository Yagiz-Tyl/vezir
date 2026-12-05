@echo off
chcp 65001 >nul
rem Vezir bulmaca testi - motoru Lichess bulmacalarinda temalara gore olcer. Ornek: Bulmaca-Testi-Baslat.bat hatalarimiz
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0baslat.ps1" bulmaca %*
