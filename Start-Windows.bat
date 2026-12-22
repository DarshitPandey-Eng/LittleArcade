@echo off
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (
  python launch.py
) else (
  py -3 launch.py
)
if errorlevel 1 (
  echo Python 3 is required for AI Wheel. Open index.html for keyboard play.
  pause
)
