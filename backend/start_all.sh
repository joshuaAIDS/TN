#!/usr/bin/env bash
# Starts the document fetcher (port 8001) and the map (port 8000), then opens the browser.
# Press Ctrl+C in this window to stop both.
cd "$(dirname "$0")"
[ -f .venv/bin/activate ] && source .venv/bin/activate
PY=$(command -v python || command -v python3)
export PYTHONUTF8=1
[ -f fetcher/.env ] || cp fetcher/.env.example fetcher/.env
mkdir -p logs
echo "Starting the document fetcher on http://localhost:8001 (log: logs/fetcher.log) ..."
(cd fetcher && "$PY" -m uvicorn main:app --host 127.0.0.1 --port 8001) > logs/fetcher.log 2>&1 &
FETCHER=$!
echo "Starting the map on http://localhost:8000 (log: logs/map.log) ..."
"$PY" server.py > logs/map.log 2>&1 &
MAP=$!
trap 'echo; echo "Stopping ..."; kill $FETCHER $MAP 2>/dev/null; exit 0' INT TERM
echo "Waiting for the map to load (30-60 seconds) ..."
for i in $(seq 1 120); do
  if ! kill -0 $MAP 2>/dev/null; then echo "The map stopped. Last lines of logs/map.log:"; tail -20 logs/map.log; kill $FETCHER 2>/dev/null; exit 1; fi
  curl -s -o /dev/null http://localhost:8000/api/meta && break
  sleep 2
done
echo "Ready: http://localhost:8000"
if command -v open >/dev/null 2>&1; then open http://localhost:8000
elif command -v xdg-open >/dev/null 2>&1; then xdg-open http://localhost:8000 >/dev/null 2>&1; fi
echo "Keep this window open. Press Ctrl+C to stop both servers."
wait