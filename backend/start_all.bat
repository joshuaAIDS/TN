@echo off
rem Starts the document fetcher (port 8001) and the map (port 8000) in two windows, then opens Chrome.
cd /d "%~dp0"
set PYTHONUTF8=1
start "Document fetcher (8001) - keep open" cmd /k "cd /d "%~dp0fetcher" && (if not exist .env copy .env.example .env) && python -m uvicorn main:app --host 127.0.0.1 --port 8001"
start "Map (8000) - keep open" cmd /k "cd /d "%~dp0" && python server.py"
echo Waiting for the map to load (about 30-60 seconds)...
:wait
timeout /t 5 /nobreak >nul
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing http://localhost:8000/api/meta -TimeoutSec 3 | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 goto wait
start http://localhost:8000
echo Opened http://localhost:8000 - close the two server windows to stop.
timeout /t 5 >nul
