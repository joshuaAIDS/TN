@echo off
cd /d "%~dp0"
set PYTHONUTF8=1
if "%~1"=="" (python tools\add_district.py --list & echo. & echo Usage: add_district.bat Coimbatore Madurai & pause & exit /b)
python tools\add_district.py %*
pause
