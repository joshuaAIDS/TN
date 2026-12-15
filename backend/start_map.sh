#!/usr/bin/env bash
cd "$(dirname "$0")"
[ -f .venv/bin/activate ] && source .venv/bin/activate
export PYTHONUTF8=1
echo 'Starting the map... wait for "Open http://localhost:8000". Ctrl+C to stop.'
exec "$(command -v python || command -v python3)" server.py