@echo off
cd /d "%~dp0"
set PYTHONUTF8=1
if "%FETCHER_URL%"=="" set FETCHER_URL=http://localhost:8001
echo Starting the map... wait for "Open http://localhost:8000", then open that in Chrome.
echo Keep this window open. Press Ctrl+C to stop.
python server.py
pause
