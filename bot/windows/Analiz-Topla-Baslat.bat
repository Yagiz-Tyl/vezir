@echo off
chcp 65001 >nul
rem Vezir analiz toplayici - botun Stockfish ile incelenmis oyunlarindan hata konumlarini cikarir.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0baslat.ps1" topla %*
