@echo off
setlocal
cd /d "%~dp0"
set "PYTHONDONTWRITEBYTECODE=1"
set "PYTHONUTF8=1"
if exist "E:\Codex-Data\sim-tmp\" set "TEMP=E:\Codex-Data\sim-tmp"
set "TMP=%TEMP%"
python -B -X utf8 sync.py && python -B -X utf8 server.py
if errorlevel 1 pause
