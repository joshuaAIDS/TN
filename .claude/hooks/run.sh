#!/bin/sh
# Runs a hook script with whichever Python 3 works on this machine: python3 (Linux, WSL, macOS),
# python or py (Windows). The Windows Store "python3" stub fails the version check and is skipped.
for p in python3 python py; do
  if command -v "$p" >/dev/null 2>&1 &&
    "$p" -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" </dev/null >/dev/null 2>&1; then
    exec "$p" "$@"
  fi
done
echo "Claude Code hooks: no Python 3.10+ found (tried python3, python, py)." >&2
exit 1
