@echo off
chcp 65001 >nul
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (
 where python >nul 2>&1
 if errorlevel 1 (
  echo Install Python 3.11+ / 请安装 Python 3.11 或以上版本 https://www.python.org/downloads/
 ) else (python -IB start.py --setup)
) else (py -3 -IB start.py --setup)
pause
