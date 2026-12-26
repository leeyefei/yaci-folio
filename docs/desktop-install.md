# 雅词 Folio 1.3.0 · 桌面版安装说明

算法狮教育 · [www.algolion.cn](https://www.algolion.cn) · 项目主页 [github.com/leeyefei/yaci-folio](https://github.com/leeyefei/yaci-folio)

不需要装 Node.js、不需要 npm、不需要联网，双击就能用。数据全部存在本机。

> 1.2.0 起内置七本词书：雅思 7,298；人教版小学 697 / 初中 2,419 / 高中 2,708；四级 4,075 / 六级 5,339 / 考研 5,669。在顶栏「我的」右侧的「词书」下拉里切换，进度各自独立；没有例句的词书自动走三关。
> 1.3.0 起人教版小学／初中／高中的每一个词都有一幅按中文释义挑选的专属插画（动物、食物、交通、人物、天气…），离线生成、不占安装包体积。

---

## 一、macOS（Apple 芯片 M1/M2/M3/M4）

**文件**：`雅词Folio-1.3.0-mac.dmg`（约 1.0GB · Apple 芯片 arm64）

1. 双击 dmg，弹出窗口里把 **雅词Folio** 拖到左边的 **Applications** 文件夹。
2. 打开「启动台」或「应用程序」，双击 **雅词Folio**。
3. 第一次打开若提示「无法验证开发者」：在 Finder 里对雅词Folio **右键 → 打开 → 再点「打开」**，以后就不再提示。
   若提示「已损坏，无法打开」，在「终端」里执行一次：

   ```bash
   xattr -dr com.apple.quarantine /Applications/雅词Folio.app
   ```

   （这一步只是去掉"从网上下载"的标记；程序是用 ad-hoc 签名打的，没有付费开发者证书。）

4. 首次启动约 3–5 秒；之后从程序坞或启动台直接打开。

> Intel 芯片的 Mac 需要单独打一份 x64 包：把 `desktop/build.sh` 里的 electron 换成本机架构的 zip 重跑即可。

---

## 二、Windows 10 / 11（64 位）

**安装包**：`雅词Folio-1.3.0-win-x64-setup.exe`（约 900MB）

1. 双击安装包，按向导「下一步」安装，默认装到 `%LOCALAPPDATA%\Programs\雅词Folio`，**不需要管理员权限**。
2. 装完会自动在桌面和开始菜单放好「雅词 Folio」快捷方式，直接双击打开，首次启动约 3–5 秒。
3. 卸载：开始菜单「雅词 Folio → 卸载」，或设置 →「应用」里卸载，学习数据会一并清理。

> 安装包由 Electron 打包、未做商业代码签名，首次运行若被 Windows Defender「智能筛选」拦一下，点「更多信息 → 仍要运行」；个别杀软会误报。


---

## 三、学习数据在哪

| 平台 | 位置 |
| --- | --- |
| macOS | `~/Library/Application Support/雅词Folio` |
| Windows | `%APPDATA%\雅词Folio` |

- 里面有 Local Storage（进度、连续天数、五关记录、设置）。
- 换电脑或重装：拷这个文件夹过去即可。
- 想彻底清除：删掉该文件夹。

---

## 四、怎么分发给别人

- 直接把 dmg（macOS）或 setup.exe（Windows）发出去（微信、网盘、U 盘都行），对方按上面两步操作。
- 微信传文件有 1GB 上限，dmg 920MB 刚好接近上限；建议用腾讯微云 / 阿里云盘 / 坚果云分享链接。
- 安装包**没有放进 GitHub 仓库**：单文件 900MB 以上，Git 仓库塞不下（GitHub 单文件上限 100MB，LFS 免费额度 1GB）。仓库里放的是外壳源码（`desktop/`），任何人 `bash desktop/build.sh` 都能自己打一份。

---

## 五、常见问题

- **打不开 / 闪退**：先看是不是在 dmg 里直接双击（要先拖进「应用程序」）；Windows 上确认安装已完整结束。
- **端口被占用**：程序内部用 `127.0.0.1:47123`，被占用时会自动往后找 47124–47147 中的空端口。注意：换端口相当于换了网站来源，学习进度会"看不见"（旧数据还在，只是不读）。关掉占用的程序（常见是上一次没退干净的雅词Folio）再启动即可。
- **可以装到 U 盘带走吗**：Windows 版可以把安装目录整个拷进 U 盘使用；macOS 版建议装在本机。
- **想要浏览器版**：`npm ci && npm run build`，把 `dist/` 丢到任意静态服务器，或用 `npx serve dist`。

---

**算法狮教育** · [www.algolion.cn](https://www.algolion.cn)
