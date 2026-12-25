#!/bin/bash
# 雅词 Word Atlas 一键启动脚本（双击运行）
cd "$(dirname "$0")" || exit 1

export PATH="/Users/a1234/Library/Application Support/Doubao/sandbox_runtime/bases/f27a92aaf7a85bf32aea1edc5fb4222a/bin:$PATH"

# 端口已被占用则直接打开浏览器
if lsof -nP -iTCP:5188 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "雅词已在运行，直接打开 http://127.0.0.1:5188/"
  open "http://127.0.0.1:5188/"
  sleep 2
  exit 0
fi

echo "正在启动雅词 Word Atlas …"
( sleep 4; open "http://127.0.0.1:5188/" ) &
npm run dev

echo ""
echo "服务已停止。"
