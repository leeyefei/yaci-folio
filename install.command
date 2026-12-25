#!/bin/bash
# 双击这个文件即可在 macOS 上一键安装并启动雅词 Folio。
# （首次双击若提示"无法打开"，请右键 → 打开，或在终端执行 chmod +x install.command）
cd "$(dirname "$0")" || exit 1
bash ./install.sh
printf "\n按回车键关闭这个窗口…"
read -r _
