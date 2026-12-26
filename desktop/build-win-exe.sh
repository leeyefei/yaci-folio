#!/usr/bin/env bash
# 打 Windows 安装版（可安装的 .exe）：需要 NSIS 的 makensis。
# macOS 上可用 electron-builder 的 NSIS 二进制：
#   NSIS_DIR=/tmp/nsis/electron-builder-binaries-nsis-3.0.4.1/nsis bash desktop/build-win-exe.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
WORK="${WORK:-/tmp/yaci-pack}"
VERSION="$(node -p "require('$HERE/package.json').version")"
FOLIO_VERSION="$VERSION"
NSIS_DIR="${NSIS_DIR:-}"
MAKENSIS="${MAKENSIS:-$NSIS_DIR/mac/makensis}"
OUT_FILE="${OUT_FILE:-$ROOT/../雅词Folio-$FOLIO_VERSION-win-x64-setup.exe}"

[ -d "$WORK/win" ] || { echo "请先跑 desktop/build.sh 生成 $WORK/win"; exit 1; }
[ -x "$MAKENSIS" ] || { echo "找不到 makensis：设置 NSIS_DIR 指向 NSIS 安装目录"; exit 1; }
[ -f "$HERE/icon.ico" ] || { echo "缺少 desktop/icon.ico"; exit 1; }

export NSISDIR="$NSIS_DIR"
rm -rf "$WORK/win-install"
mkdir -p "$WORK/win-install"
cp -cR "$WORK/win" "$WORK/win-install/win"
cp "$HERE/icon.ico" "$WORK/win-install/icon.ico"
cp "$HERE/icon.ico" "$WORK/win-install/unicon.ico"

cd "$WORK/win-install"
"$MAKENSIS" -V2 \
  -DAPP_VERSION="$FOLIO_VERSION" \
  -DOUT_FILE="$OUT_FILE" \
  -NOCD \
  "$HERE/installer.nsi"

ls -lh "$OUT_FILE"
