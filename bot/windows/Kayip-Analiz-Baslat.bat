@echo off
chcp 65001 >nul
rem Vezir kayip oyun analizi - bot-oyunlar.pgn icindeki kaybedilen oyunlari motorla inceler, kayip-analiz.md yazar.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0baslat.ps1" analiz %*
