@echo off
rem Combined Tamil Nadu + Andhra Pradesh development: document fetcher (8001) + Python API (8000, --state ALL) + React dev server (5173).
rem First time only:  cd frontend && npm install
cd /d "%~dp0"
set PYTHONUTF8=1
set PLOTCHOICE_STATE=ALL
start "Document fetcher TN+AP (8001) - keep open" cmd /k "cd /d "%~dp0backend\fetcher" && (if not exist .env copy .env.example .env) && set PLOTCHOICE_STATE=ALL && python -m uvicorn main:app --host 127.0.0.1 --port 8001"
start "API TN+AP (8000) - keep open" cmd /k "cd /d "%~dp0backend" && python server.py --state ALL"
start "React (5173) - keep open" cmd /k "cd /d "%~dp0frontend" && npm run dev"
echo Wait for the API to print its URL (30-60 seconds), then open http://localhost:5173
