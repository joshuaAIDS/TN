#!/usr/bin/env bash
cd "$(dirname "$0")"
[ -f .venv/bin/activate ] && source .venv/bin/activate
echo "MOCK fetcher with FAKE data. Patta OTP: 123456   EC captcha: ABCD   (Ctrl+C to stop)"
exec "$(command -v python || command -v python3)" tools/mock_fetcher.py