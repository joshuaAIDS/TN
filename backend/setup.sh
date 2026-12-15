#!/usr/bin/env bash
# PlotChoice – one-time setup for macOS / Linux. Run:  ./setup.sh
set -e
cd "$(dirname "$0")"
if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 not found. Install Python 3.12 from https://www.python.org/downloads/macos/ (or: brew install python@3.12)"; exit 1
fi
echo "Using $(python3 --version)"
if [ ! -d .venv ]; then
  echo "Creating a virtual environment in .venv ..."
  python3 -m venv .venv
fi
source .venv/bin/activate
python -m pip install --upgrade pip
echo "Installing the map libraries ..."
python -m pip install -r requirements.txt
echo "Installing the document fetcher libraries and Chromium ..."
python -m pip install -r fetcher/requirements.txt
python -m playwright install chromium
[ -f fetcher/.env ] || cp fetcher/.env.example fetcher/.env
echo
python tools/check_setup.py || true
echo
echo "Done. Next: ./start_all.sh"