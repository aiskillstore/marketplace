#!/bin/bash
# Mac 双击打开；保持窗口开启以继续查单和下载。
set -e
cd -- "$(dirname -- "$0")"
if ! command -v python3 >/dev/null 2>&1; then
  printf '未找到 Python 3，请先安装 Python 3.9 或更新版本。\n'
  read -r -p '按回车关闭窗口…' ignored
  exit 1
fi
printf '正在打开可灵试穿工作台。\n成果保存在 Documents/可灵模特试穿成果。\n请保持此窗口开启，按 Control+C 停止服务。\n'
export PYTHONDONTWRITEBYTECODE=1
python3 scripts/web_app.py --workdir "$HOME/Documents/可灵模特试穿成果" --open
