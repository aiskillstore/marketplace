#!/bin/sh
cd -P "$(dirname "$0")" || exit 1
if command -v python3 >/dev/null; then
  python3 -IB start.py --setup
  ret=$?
else
  echo "Install Python 3.11+ / 请先安装 Python 3.11 或以上版本 https://www.python.org/downloads/"
  ret=2
fi
printf 'Enter ↵ '; read -r done
exit $ret
