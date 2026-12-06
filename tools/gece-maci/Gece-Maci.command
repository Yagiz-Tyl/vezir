#!/bin/bash
# Çift tıkla: Vezir gece maçını başlatır (Terminal penceresi açık kalmalı).
cd "$(dirname "$0")" && ./baslat.sh
echo; read -r -p "Kapatmak için Enter'a bas..." _
