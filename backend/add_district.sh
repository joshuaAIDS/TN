#!/usr/bin/env bash
# ./add_district.sh --list     |    ./add_district.sh Chennai Madurai
cd "$(dirname "$0")"
[ -f .venv/bin/activate ] && source .venv/bin/activate
export PYTHONUTF8=1
exec "$(command -v python || command -v python3)" tools/add_district.py "${@:---list}"