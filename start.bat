@echo off
title Hexogram Music
echo Starting Hexogram Music (PC + Same Wi-Fi Mobile) on port 8000 ...
start "" "http://127.0.0.1:8000"
cd /d "%~dp0backend"
".venv\Scripts\uvicorn.exe" main:app --host 0.0.0.0 --port 8000
