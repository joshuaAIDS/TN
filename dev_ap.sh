#!/usr/bin/env bash
# Andhra Pradesh development: document fetcher (8001) + Python API (8000, --state AP) + React dev server (5173).
# First time only:  (cd frontend && npm install)
cd "$(dirname "$0")"
export PYTHONUTF8=1
export PLOTCHOICE_STATE=AP
PY=$(command -v python || command -v python3)
[ -f backend/fetcher/.env ] || cp backend/fetcher/.env.example backend/fetcher/.env
mkdir -p logs
(cd backend/fetcher && "$PY" -m uvicorn main:app --host 127.0.0.1 --port 8001) > logs/fetcher_ap.log 2>&1 &
FETCHER=$!
(cd backend && "$PY" server.py --state AP) > logs/api_ap.log 2>&1 &
API=$!
trap 'echo; echo "Stopping ..."; kill $FETCHER $API 2>/dev/null; exit 0' INT TERM
echo "AP API log: logs/api_ap.log (loads in 30-60 s) · fetcher log: logs/fetcher_ap.log"
cd frontend && npm run dev
kill $FETCHER $API 2>/dev/null
