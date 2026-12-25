#!/usr/bin/env bash
# 雅词 Folio · 一键安装脚本（macOS / Linux）
# 用法：bash install.sh        （macOS 可双击 install.command）
# 可选环境变量：YACI_DIR=安装目录  YACI_REPO=仓库地址  YACI_PORT=端口
set -euo pipefail

REPO="${YACI_REPO:-https://github.com/leeyefei/yaci-folio.git}"
DIR="${YACI_DIR:-$HOME/yaci-folio}"
PORT="${YACI_PORT:-5188}"

step() { printf "\n\033[1;36m▸ %s\033[0m\n" "$*"; }
warn() { printf "\033[1;33m！%s\033[0m\n" "$*"; }
die() { printf "\n\033[1;31m✗ %s\033[0m\n" "$*" >&2; exit 1; }

open_url() {
  if command -v open >/dev/null 2>&1; then open "$1"
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$1" >/dev/null 2>&1
  else printf "请手动在浏览器打开：%s\n" "$1"; fi
}

# ---------- 1. 检查环境 ----------
step "检查环境"
command -v git >/dev/null 2>&1 || die "没有找到 git。macOS 可运行 xcode-select --install；Debian/Ubuntu 可运行 sudo apt install -y git"

if ! command -v node >/dev/null 2>&1; then
  if command -v brew >/dev/null 2>&1; then
    warn "没有找到 Node.js，正在用 Homebrew 安装（可能需要几分钟）"
    brew install node
  else
    die "没有找到 Node.js 20+。请先安装：https://nodejs.org/zh-cn/download （或用包管理器安装 nodejs npm）"
  fi
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt 20 ]; then
  die "Node.js 版本过低：当前 $(node -v)，需要 20 或更高。升级后重试。"
fi
command -v npm >/dev/null 2>&1 || die "没有找到 npm（通常随 Node.js 一起安装）。"
printf "  git   %s\n  node  %s\n  npm   %s\n" "$(git --version | awk '{print $3}')" "$(node -v)" "$(npm -v)"

# ---------- 2. 拉取代码 ----------
step "拉取代码到 $DIR"
if [ -d "$DIR/.git" ]; then
  printf "  已存在仓库，执行更新（git pull）\n"
  git -C "$DIR" pull --ff-only || warn "更新失败：可能本地有改动。仍然使用现有代码继续。"
else
  git clone --depth 1 "$REPO" "$DIR" || die "拉取失败。若是私有仓库，请先登录 GitHub（或设置 YACI_REPO 为你的仓库地址）。"
fi
cd "$DIR"

# ---------- 3. 安装依赖 ----------
step "安装依赖（首次约 1–3 分钟）"
if [ -f package-lock.json ]; then
  npm ci --no-audit --no-fund
else
  npm install --no-audit --no-fund
fi

# ---------- 4. 启动 ----------
step "启动雅词 Folio"
URL="http://127.0.0.1:$PORT/"
if (command -v lsof >/dev/null 2>&1 && lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1); then
  printf "  端口 %s 已在服务中，直接打开 %s\n" "$PORT" "$URL"
  open_url "$URL"
  exit 0
fi

printf "  浏览器将自动打开 %s\n" "$URL"
printf "  停止服务：按 Ctrl + C\n\n"
( sleep 5; open_url "$URL" ) &
exec npm run dev
