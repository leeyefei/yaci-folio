// 雅词 Folio 桌面版外壳（Electron）
// 用一个本地静态服务器把 dist/ 以 http 方式提供给窗口，
// 这样 fetch、Service Worker、Range 音频、localStorage 全都和浏览器里一致。
const { app, BrowserWindow, Menu, shell, dialog, session, systemPreferences } = require("electron");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { fileURLToPath } = require("node:url");

const APP_NAME = "雅词Folio";
const APP_HOME = "https://www.algolion.cn";
const REPO = "https://github.com/leeyefei/yaci-folio";

// 固定端口：localStorage 的 origin 依赖它，换端口会丢学习进度。
const PREFERRED_PORT = 47123;
const PORT_RANGE = 24;

const ROOT = path.join(__dirname, "dist");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

function safeJoin(root, urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0].split("#")[0]);
  let p = path.normalize(path.join(root, decoded));
  if (!p.startsWith(root)) p = path.join(root, "index.html");
  return p;
}

function serveFile(req, res, file) {
  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext] || "application/octet-stream";
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      // SPA 回退
      return serveFile(req, res, path.join(ROOT, "index.html"));
    }
    const range = req.headers.range;
    if (range && /^bytes=/.test(range)) {
      const [startStr, endStr] = range.replace(/bytes=/, "").split("-");
      const start = parseInt(startStr, 10) || 0;
      const end = endStr ? Math.min(parseInt(endStr, 10), stat.size - 1) : stat.size - 1;
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        "Content-Type": type,
        "Cache-Control": "public, max-age=31536000, immutable",
      });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, {
      "Content-Length": stat.size,
      "Content-Type": type,
      "Accept-Ranges": "bytes",
      "Cache-Control": ext === ".html" || ext === ".js" ? "no-cache" : "public, max-age=604800",
    });
    fs.createReadStream(file).pipe(res);
  });
}

function startServer() {
  return new Promise((resolve, reject) => {
    let port = PREFERRED_PORT;
    const server = http.createServer((req, res) => {
      const urlPath = req.url === "/" ? "/index.html" : req.url;
      serveFile(req, res, safeJoin(ROOT, urlPath));
    });
    const tryListen = () => {
      server.once("error", (err) => {
        if (err.code === "EADDRINUSE" && port < PREFERRED_PORT + PORT_RANGE) {
          port += 1;
          setTimeout(tryListen, 30);
        } else reject(err);
      });
      server.listen(port, "127.0.0.1", () => resolve({ server, port }));
    };
    tryListen();
  });
}

let mainWindow = null;
let localServer = null;

/** 朗读关要用麦克风：把 media 权限只放给本地页，其它一律拒绝。 */
function installPermissions(port) {
  const origin = `http://127.0.0.1:${port}`;
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    const fromLocal = (details && details.requestingUrl || wc.getURL() || "").startsWith(origin);
    if (!fromLocal) return callback(false);
    if (permission === "media" || permission === "audioCapture" || permission === "speechRecognition") return callback(true);
    callback(false);
  });
  ses.setPermissionCheckHandler((wc, permission, requestingOrigin, details) => {
    if (!requestingOrigin || !requestingOrigin.startsWith(origin)) return false;
    if (permission === "media" || permission === "audioCapture" || permission === "speechRecognition") return true;
    if (details && details.mediaType === "audio") return true;
    return false;
  });
}

async function createWindow() {
  const { server, port } = await startServer();
  localServer = server;
  installPermissions(port);

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 840,
    minWidth: 420,
    minHeight: 600,
    title: APP_NAME,
    backgroundColor: "#f6f1e7",
    icon: process.platform === "win32" ? path.join(ROOT, "icon-512.png") : undefined,
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    trafficLightPosition: process.platform === "darwin" ? { x: 16, y: 18 } : undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  if (port !== PREFERRED_PORT) {
    // 端口变了等于换了来源，本地学习进度会"看不见"（数据还在）。提醒一下。
    console.warn(`[${APP_NAME}] 端口 ${PREFERRED_PORT} 被占用，改用 ${port}`);
  }
  const url = `http://127.0.0.1:${port}/`;
  await mainWindow.loadURL(url);
  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  // 站内链接留在应用内，外部链接交给系统浏览器
  mainWindow.webContents.setWindowOpenHandler(({ url: target }) => {
    if (target.startsWith(url)) return { action: "allow" };
    shell.openExternal(target);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, target) => {
    if (!target.startsWith(url)) {
      event.preventDefault();
      shell.openExternal(target);
    }
  });
}

function buildMenu() {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac
      ? [
          {
            label: APP_NAME,
            submenu: [
              { role: "about", label: `关于 ${APP_NAME}` },
              { type: "separator" },
              { role: "hide", label: "隐藏" },
              { role: "hideOthers", label: "隐藏其他" },
              { role: "unhide", label: "全部显示" },
              { type: "separator" },
              { role: "quit", label: `退出 ${APP_NAME}` },
            ],
          },
        ]
      : []),
    {
      label: "编辑",
      submenu: [
        { role: "undo", label: "撤销" },
        { role: "redo", label: "重做" },
        { type: "separator" },
        { role: "cut", label: "剪切" },
        { role: "copy", label: "复制" },
        { role: "paste", label: "粘贴" },
        { role: "selectAll", label: "全选" },
      ],
    },
    {
      label: "视图",
      submenu: [
        { role: "reload", label: "重新载入" },
        { type: "separator" },
        { role: "resetZoom", label: "实际大小" },
        { role: "zoomIn", label: "放大" },
        { role: "zoomOut", label: "缩小" },
        { type: "separator" },
        { role: "togglefullscreen", label: "全屏" },
        ...(app.isPackaged ? [] : [{ role: "toggleDevTools", label: "开发者工具" }]),
      ],
    },
    {
      label: "窗口",
      submenu: [
        { role: "minimize", label: "最小化" },
        ...(isMac ? [{ role: "zoom", label: "缩放" }, { role: "front", label: "前置全部窗口" }] : [{ role: "close", label: "关闭" }]),
      ],
    },
    {
      label: "帮助",
      submenu: [
        { label: "算法狮教育 www.algolion.cn", click: () => shell.openExternal(APP_HOME) },
        { label: "项目主页（GitHub）", click: () => shell.openExternal(REPO) },
        { type: "separator" },
        {
          label: "学习数据存放位置",
          click: () => {
            const p = path.join(app.getPath("userData"), "Local Storage");
            shell.openPath(p);
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.setName(APP_NAME);

  app.whenReady().then(async () => {
    buildMenu();
    if (process.platform === "darwin") {
      // 朗读关要麦克风：先向系统申请一次，避免进了页面才发现权限没开
      try {
        const status = systemPreferences.getMediaAccessStatus("microphone");
        if (status !== "granted") await systemPreferences.askForMediaAccess("microphone");
      } catch {
        /* 旧系统直接忽略，进页面后再申请 */
      }
    }
    try {
      await createWindow();
    } catch (err) {
      dialog.showErrorBox(`${APP_NAME} 启动失败`, String(err && err.message ? err.message : err));
      app.quit();
    }
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.on("before-quit", () => {
    if (localServer) localServer.close();
  });
}
