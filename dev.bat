@echo off
rem Development: document fetcher (8001) + Python API (8000) + React dev server (5173), each in its own window.
rem First time only:  cd frontend && npm install
cd /d "%~dp0"
set PYTHONUTF8=1
start "Document fetcher (8001) - keep open" cmd /k "cd /d "%~dp0backend\fetcher" && (if not exist .env copy .env.example .env) && python -m uvicorn main:app --host 127.0.0.1 --port 8001"
start "API (8000) - keep open" cmd /k "cd /d "%~dp0backend" && python server.py"
start "React (5173) - keep open" cmd /k "cd /d "%~dp0frontend" && npm run dev"
echo Wait for the API to print its URL (30-60 seconds), then open http://localhost:5173
