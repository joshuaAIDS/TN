#!/usr/bin/env bash
cd "$(dirname "$0")"
[ -f .venv/bin/activate ] && source .venv/bin/activate
export PYTHONUTF8=1
cd fetcher
[ -f .env ] || cp .env.example .env
echo "Document fetcher on http://localhost:8001 (Patta, FMB, EC). Ctrl+C to stop."
exec "$(command -v python || command -v python3)" -m uvicorn main:app --host 127.0.0.1 --port 8001