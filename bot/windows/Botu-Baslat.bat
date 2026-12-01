@echo off
chcp 65001 >nul
rem Chess Vision Lichess botu - cift tikla. Ilk seferde tarayicida Lichess onayi ister.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0baslat.ps1" bot %*
