@echo off
title 番茄钟 - Pomodoro Timer
echo 🍅 正在启动番茄钟...
cd /d "%~dp0"
start "" http://localhost:3000
node server.js
pause
