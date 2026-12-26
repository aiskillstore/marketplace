@echo off
setlocal
pushd "%~dp0" || exit /b 1
where py >nul 2>&1
if errorlevel 1 (
    python -B app.py
) else (
    py -3 -B app.py
)
if errorlevel 1 (
    echo Please install Python 3.11 or newer with Tk support.
    pause
)
popd
endlocal
