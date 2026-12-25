# 雅词 Folio · 一键安装脚本（Windows）
# 用法：右键 install.bat →「以 PowerShell 运行」，或双击 install.bat
# 可选环境变量：YACI_DIR=安装目录  YACI_REPO=仓库地址  YACI_PORT=端口

$ErrorActionPreference = "Stop"

$repo = if ($env:YACI_REPO) { $env:YACI_REPO } else { "https://github.com/leeyefei/yaci-folio.git" }
$dir  = if ($env:YACI_DIR)  { $env:YACI_DIR }  else { Join-Path $env:USERPROFILE "yaci-folio" }
$port = if ($env:YACI_PORT) { $env:YACI_PORT } else { 5188 }

function Step($msg) { Write-Host "`n> $msg" -ForegroundColor Cyan }
function Die($msg)  { Write-Host "`n[x] $msg" -ForegroundColor Red; Read-Host "按回车键退出"; exit 1 }

Step "检查环境"

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Die "没有找到 git。请先安装 Git for Windows：https://git-scm.com/download/win"
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  $winget = Get-Command winget -ErrorAction SilentlyContinue
  if ($winget) {
    Write-Host "! 没有找到 Node.js，正在用 winget 安装 LTS 版（可能需要几分钟）" -ForegroundColor Yellow
    winget install --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
    $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")
  } else {
    Die "没有找到 Node.js 20+。请安装后重试：https://nodejs.org/zh-cn/download"
  }
}

$nodeRaw = (node -v).Trim()          # 形如 v22.23.2
$nodeMajor = [int](($nodeRaw.TrimStart("v") -split "\.")[0])
if ($nodeMajor -lt 20) { Die "Node.js 版本过低：当前 $nodeRaw，需要 20 或更高。" }

Write-Host ("  git   " + (git --version))
Write-Host ("  node  " + (node -v))
Write-Host ("  npm   " + (npm -v))

Step "拉取代码到 $dir"
if (Test-Path (Join-Path $dir ".git")) {
  Write-Host "  已存在仓库，执行更新（git pull）"
  git -C $dir pull --ff-only
  if ($LASTEXITCODE -ne 0) { Write-Host "! 更新失败：可能本地有改动，继续使用现有代码。" -ForegroundColor Yellow }
} else {
  git clone --depth 1 $repo $dir
  if ($LASTEXITCODE -ne 0) { Die "拉取失败。若是私有仓库，请先登录 GitHub（或设置 YACI_REPO 为你的仓库地址）。" }
}
Set-Location $dir

Step "安装依赖（首次约 1–3 分钟）"
if (Test-Path "package-lock.json") { npm ci --no-audit --no-fund } else { npm install --no-audit --no-fund }
if ($LASTEXITCODE -ne 0) { Die "依赖安装失败，请检查网络后重试。" }

Step "启动雅词 Folio"
$url = "http://127.0.0.1:$port/"
$inUse = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($inUse) {
  Write-Host "  端口 $port 已在服务中，直接打开 $url"
  Start-Process $url
  Read-Host "按回车键退出"
  exit 0
}

Write-Host "  浏览器将自动打开 $url"
Write-Host "  停止服务：按 Ctrl + C`n"
Start-Job -ScriptBlock { param($u) Start-Sleep -Seconds 5; Start-Process $u } -ArgumentList $url | Out-Null

npm run dev
