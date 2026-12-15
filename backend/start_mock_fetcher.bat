@echo off
cd /d "%~dp0"
set PYTHONUTF8=1
echo MOCK fetcher with FAKE data. Patta OTP: 123456   EC captcha: ABCD
echo Keep this window open. Press Ctrl+C to stop.
python tools\mock_fetcher.py
pause
