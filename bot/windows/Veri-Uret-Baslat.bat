@echo off
chcp 65001 >nul
rem Vezir NNUE veri uretimi - kendi kendine oyunlardan egitim verisi uretir (veri klasorune).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0baslat.ps1" veri %*
