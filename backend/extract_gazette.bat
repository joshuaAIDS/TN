@echo off
cd /d "%~dp0"
set PYTHONUTF8=1
if "%GEMINI_API_KEY%%GROQ_API_KEY%%ANTHROPIC_API_KEY%"=="" (echo Set a free AI key first:  set GEMINI_API_KEY=AIza...   ^(aistudio.google.com^) & exit /b 1)
if "%~1"=="" (echo Usage: extract_gazette.bat notice.pdf "https://source-url" [--dry-run] & exit /b 1)
python tools\extract_gazette.py %*
