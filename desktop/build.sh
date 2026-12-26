#!/usr/bin/env bash
# 打桌面版安装包（在 macOS 上运行）
# 依赖：已 npm run build 生成 dist/，以及下载好的 electron 预编译包
#   https://npmmirror.com/mirrors/electron/33.4.11/electron-v33.4.11-darwin-arm64.zip
#   https://npmmirror.com/mirrors/electron/33.4.11/electron-v33.4.11-win32-x64.zip
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
WORK="${WORK:-/tmp/yaci-pack}"
VERSION="$(node -p "require('$HERE/package.json').version")"
ELECTRON_MAC="${ELECTRON_MAC:-$WORK/electron-mac.zip}"
ELECTRON_WIN="${ELECTRON_WIN:-$WORK/electron-win.zip}"

mkdir -p "$WORK"
[ -d "$ROOT/dist" ] || { echo "请先 npm run build"; exit 1; }

# ---------- macOS ----------
rm -rf "$WORK/mac" && mkdir -p "$WORK/mac"
unzip -q "$ELECTRON_MAC" -d "$WORK/mac"
APP="$WORK/mac/雅词Folio.app"
rm -rf "$APP" && mv "$WORK/mac/Electron.app" "$APP"
mkdir -p "$APP/Contents/Resources/app"
cp "$HERE/package.json" "$HERE/main.cjs" "$APP/Contents/Resources/app/"
cp -cR "$ROOT/dist" "$APP/Contents/Resources/app/dist"
cp "$HERE/icon.icns" "$APP/Contents/Resources/AppIcon.icns"
rm -f "$APP/Contents/Resources/default_app.asar"
mv "$APP/Contents/MacOS/Electron" "$APP/Contents/MacOS/雅词Folio"
P="$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleExecutable 雅词Folio" "$P"
/usr/libexec/PlistBuddy -c "Set :CFBundleName 雅词Folio" "$P"
/usr/libexec/PlistBuddy -c "Set :CFBundleDisplayName 雅词Folio" "$P"
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier cn.algolion.yaci-folio" "$P"
/usr/libexec/PlistBuddy -c "Set :CFBundleIconFile AppIcon" "$P"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VERSION" "$P"
/usr/libexec/PlistBuddy -c "Delete :ElectronAsarIntegrity" "$P" 2>/dev/null || true
# 朗读关要麦克风：没有这一条，macOS 会在申请权限时直接拒掉
/usr/libexec/PlistBuddy -c "Add :NSMicrophoneUsageDescription string 雅词Folio 的朗读关需要麦克风来判断发音是否准确。录音只在本机处理，不会上传。" "$P" 2>/dev/null || \
/usr/libexec/PlistBuddy -c "Set :NSMicrophoneUsageDescription 雅词Folio 的朗读关需要麦克风来判断发音是否准确。录音只在本机处理，不会上传。" "$P"
codesign --force --deep --sign - "$APP"
rm -rf "$WORK/dmg" && mkdir -p "$WORK/dmg"
cp -cR "$APP" "$WORK/dmg/"
ln -s /Applications "$WORK/dmg/Applications"
hdiutil create -volname "雅词Folio" -srcfolder "$WORK/dmg" -ov -format UDZO -fs HFS+ \
  "$ROOT/../雅词Folio-$VERSION-mac.dmg"

# ---------- Windows（免安装，双击 exe 即用） ----------
rm -rf "$WORK/win" && mkdir -p "$WORK/win"
unzip -q "$ELECTRON_WIN" -d "$WORK/win"
rm -f "$WORK/win/resources/default_app.asar"
mkdir -p "$WORK/win/resources/app"
cp "$HERE/package.json" "$HERE/main.cjs" "$WORK/win/resources/app/"
cp -cR "$ROOT/dist" "$WORK/win/resources/app/dist"
mv "$WORK/win/electron.exe" "$WORK/win/雅词Folio.exe"
cp "$HERE/windows-使用说明.txt" "$WORK/win/使用说明.txt"

# 说明：Windows 只出安装版 setup.exe（由 desktop/build-win-exe.sh 用 NSIS 打包），
# 不再另外产出免安装 zip；$WORK/win 目录就是安装包的内容来源。
echo "完成：雅词Folio-$VERSION-mac.dmg（Windows 安装包请继续跑 desktop/build-win-exe.sh）"
