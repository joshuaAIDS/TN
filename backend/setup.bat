@echo off
cd /d "%~dp0"
echo Installing the map libraries (one time)...
python --version >nul 2>&1 || (echo Python is not installed or not on PATH. Install Python 3.12 from python.org and tick "Add python.exe to PATH". & pause & exit /b 1)
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
echo Installing the document fetcher libraries and Chromium (one time)...
python -m pip install -r fetcher\requirements.txt
python -m playwright install chromium
if not exist fetcher\.env copy fetcher\.env.example fetcher\.env
echo.
python tools\check_setup.py
echo.
echo Done. Next: double-click start_all.bat
pause