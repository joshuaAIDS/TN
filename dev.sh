#!/usr/bin/env bash
# Development: document fetcher (8001) + Python API (8000) + React dev server (5173). Ctrl+C stops all three.
# First time only:  (cd frontend && npm install)
cd "$(dirname "$0")"
export PYTHONUTF8=1
PY=$(command -v python || command -v python3)
[ -f backend/fetcher/.env ] || cp backend/fetcher/.env.example backend/fetcher/.env
mkdir -p logs
(cd backend/fetcher && "$PY" -m uvicorn main:app --host 127.0.0.1 --port 8001) > logs/fetcher.log 2>&1 &
FETCHER=$!
(cd backend && "$PY" server.py) > logs/api.log 2>&1 &
API=$!
trap 'echo; echo "Stopping ..."; kill $FETCHER $API 2>/dev/null; exit 0' INT TERM
echo "API log: logs/api.log (loads in 30-60 s) · fetcher log: logs/fetcher.log"
cd frontend && npm run dev
kill $FETCHER $API 2>/dev/null
