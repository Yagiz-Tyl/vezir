@echo off
chcp 65001 >nul
rem Vezir gece testi - kuyruk.json icindeki motor testlerini tum cekirdeklerde calistirir.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0baslat.ps1" gece %*
