#!/bin/bash
# 雅词 Folio · 启动脚本（装过依赖后，双击即可再次打开）
cd "$(dirname "$0")" || exit 1

PORT=5188
URL="http://127.0.0.1:$PORT/"

# 端口已在服务中：直接开浏览器
if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "雅词已在运行，正在打开 $URL"
  open "$URL"
  exit 0
fi

if [ ! -d node_modules ]; then
  echo "还没有安装依赖，请先双击 install.command 完成安装。"
  read -r _
  exit 1
fi

echo "正在启动雅词 Folio …（关闭窗口或按 Ctrl+C 停止）"
( sleep 4; open "$URL" ) &
npm run dev
