@echo off
setlocal
pushd "%~dp0" || exit /b 1
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" -B app.py
) else (
  python -B app.py
)
if errorlevel 1 (
  echo See README.md for Python and dependency setup.
  pause
)
popd
