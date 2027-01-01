# 雅词 Folio · 跨电脑迁移说明

本包是**源码 + 全部素材**（`public/` 里 7,000+ 张插画、音频、词书数据、星图与海报源文件都在内），
已剔除三样"在新机器上一条命令就能重建、删掉只为省体积"的东西：

| 已剔除 | 体积 | 重建方式 |
| --- | --- | --- |
| `node_modules/` | 183 MB | `npm ci` |
| `dist/` | 1.0 GB | `npm run build` |
| `.git/` | 951 MB | 需要历史就 `git clone https://github.com/leeyefei/yaci-folio`（本包提交已全部推送，远端与本地一致） |

## 一、新电脑上跑起来（5 步）

```bash
# 1. 装 Node 20+（macOS：brew install node；Windows：https://nodejs.org 下 LTS）
node -v

# 2. 进入解压后的项目目录
cd word-atlas

# 3. 装依赖（按 package-lock.json 精确还原，不会乱升级）
npm ci

# 4. 本地开发：起服务后用浏览器打开 http://127.0.0.1:5188/
npm run dev

# 5. 生产构建（生成 dist/，桌面安装包也要用它）
npm run build
```

## 二、想继续改代码 / 继续提交

```bash
git init                       # 包里没有 .git
git remote add origin git@github.com:leeyefei/yaci-folio.git
git fetch origin && git reset --hard origin/main   # 拉回完整历史，与远端对齐
```
（更省事：直接 `git clone` 远端仓库，再把本包的 `public/` 覆盖回去。）

## 三、自检命令

```bash
npm test            # 159 项单测
npm run check:atlas # 图库一致性，应输出 "errors": 0
npm run test:e2e    # Playwright 冒烟
```

## 四、重新打桌面安装包

```bash
# 需要先准备两个 Electron 预编译包（mac arm64 / win x64），放到 /tmp/yaci-pack/
#   https://npmmirror.com/mirrors/electron/33.4.11/electron-v33.4.11-darwin-arm64.zip
#   https://npmmirror.com/mirrors/electron/33.4.11/electron-v33.4.11-win32-x64.zip
WORK=/tmp/yaci-pack bash desktop/build.sh            # → 雅词Folio-<版本>-mac.dmg
NSIS_DIR=<NSIS目录>/nsis bash desktop/build-win-exe.sh  # → Windows 安装版 setup.exe
```

> Windows 安装包务必保持 `installer.nsi` 里的 `SetCompressor lzma`（**不要 /SOLID**）与 `CRCCheck off`，
> 否则 1.2 GB 素材会被整体固实压缩，双击 exe 要等一两分钟才出窗口（v1.4.1 首发踩过这个坑）。

## 五、数据与账号

- 学习进度不在项目里，存在应用本地存储（桌面版：`~/Library/Application Support/雅词Folio`；
  Windows：`%APPDATA%\雅词Folio`）。迁移进度请单独拷这个目录，**不要**拷 `dist/`。
- 桌面版固定使用端口 `47123`；端口被占用会自动后移，但换端口等于换 origin，学习进度会"看不见"（数据仍在）。
- 页脚二维码、赞助图在 `public/brand/` 与 `src/ui/`；改品牌区时留意 `PUBLIC_MANIFEST.json` 的指纹校验。
