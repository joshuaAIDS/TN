#!/usr/bin/env bash
# Checks Python, libraries, Chromium, map data and settings. Run:  ./check_setup.sh
cd "$(dirname "$0")"
[ -f .venv/bin/activate ] && source .venv/bin/activate
PY=$(command -v python || command -v python3)
[ -z "$PY" ] && { echo "python3 not found. Install Python 3.12 from python.org"; exit 1; }
"$PY" tools/check_setup.py