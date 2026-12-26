<div align="center">

<img src="docs/assets/folio-today.jpg" alt="雅词 Folio 今日页" width="100%">

# 雅词 Folio

**一词一画，点亮雅思。**

7,298 个词条 · 每词一幅插画 · 英美双发音 · FSRS 间隔复习<br>
另附人教版小学 / 初中 / 高中课本词书（5,824 词）与四六级、考研词书（15,083 词），顶部「词书」一键切换<br>
免注册 · 数据只留在本机 · 免费开源

</div>

---

## 一分钟装到本机

### 一键脚本（推荐）

| 系统 | 做法 |
| :--- | :--- |
| **macOS** | 双击 `install.command`（首次若被拦截：右键 → 打开） |
| **Windows** | 双击 `install.bat`（首次若被拦截：右键 → 属性 → 勾选"解除锁定"） |
| **Linux** | `bash install.sh` |

脚本会检查 git / Node.js 20+，自动拉取代码、安装依赖、启动服务并打开浏览器。装完之后想再次打开：macOS 双击 `启动雅词.command`，其他系统在目录里执行 `npm run dev`。

### 或者三条命令手动来

```bash
git clone https://github.com/leeyefei/yaci-folio.git
cd yaci-folio
npm ci && npm run dev
```

打开 **http://127.0.0.1:5188** 即可开始学习。

> 本仓库目前是**私有仓库**，克隆时需要 GitHub 登录：HTTPS 会提示输入用户名 + Personal Access Token，或用 SSH —— `git clone git@github.com:leeyefei/yaci-folio.git`。等仓库改为公开后，一行命令也能装：
> `curl -fsSL https://raw.githubusercontent.com/leeyefei/yaci-folio/main/install.sh | bash`

**环境要求**：Node.js 20+、git、约 1.1 GB 空闲磁盘（图片与录音占大头，首次拉取需要几分钟）。

## 它是什么

一本可以听、可以练、可以让学过的词自己亮成星空的单词图鉴。

| | |
| :--- | :--- |
| **7,298 个词** | CEFR A1–C2 全覆盖，19 个话题，14,596 条例句带中文翻译 |
| **一词一画** | 每个词一张专属插画：先看懂画面，再记住单词 |
| **英音 + 美音** | 22,905 段录音，单词与例句都能朗读，可慢速再听 |
| **八种题型** | 看词选义 · 看图选词 · 听音辨词 · 拼写（可关） · 用英文写出它 · 同义替换 · 固定搭配 · 整句听写 |
| **今日五关** | 学完当天新词后自动进入「测验（含朗读打分）→ 填空 → 打字 → 例句 → 听写」，五关全过才算今天收工；中途退出会在今日页留下进度，随时接着过。第一关读完一个词、换下一个词时**自动开麦**，不用一路点麦克风 |
| **七本词书** | 雅思图鉴 7,298 词；人教版小学 697 · 初中 2,419 · 高中 2,708；四级 4,075 · 六级 5,339 · 考研 5,669。顶栏「我的」右侧「词书」下拉一键切换，进度各自独立。没有例句的词书闭环自动改为「测验 → 打字 → 听写」三关 |
| **认得 / 会用分开记** | 认得出和写得出是两条记忆曲线，认得稳了才解锁产出题 |
| **FSRS 调度** | 按记忆稳定度安排复习，答错的词会更早回来；反复忘的词自动进「难词盒」 |
| **拼写诊断** | 写错的词按漏字母 / 多字母 / 字母颠倒 / 元音写错归类，一眼看清自己错在哪 |
| **学习诊断** | 1 / 3 / 7 / 14 / 30 天遗忘曲线，加「还能记多久 · 在漏的词 · 反应速度 · 最专注的时段」四个数字 |
| **每周小测** | 20 题延迟测验，跨难度抽题，给保持率并与上周对比；成绩留在本地，看得见进步或退步 |
| **考试倒计时** | 填考试日期与目标档，反算每日新词量、覆盖进度与何时该停新词只复习 |
| **自适应定级** | 15 题内先测词义、再测书写，估出词汇量与起点等级（A1–C2） |
| **词汇星图** | 19 个话题组成星图，学过的词逐渐点亮（WebGL2） |
| **打字练习** | 单词 / 句子 / 听写三种模式，实时统计 WPM 与准确率 |
| **离线可用** | 按 CEFR 等级缓存离线词包，断网、飞行模式照样学 |
| **安静** | 深浅色主题、7 种环境声、界面音效可关；无广告、无会员、无账号 |

<img src="docs/assets/folio-atlas.jpg" alt="雅词 Folio 图鉴页" width="100%">

<table>
<tr>
<td width="34%"><img src="docs/assets/folio-mobile.jpg" alt="手机端今日页" width="100%"></td>
<td valign="middle">

**手机上也好用**

同一个地址用手机浏览器打开即可，界面自动收成单列 + 底部导航；也可以「添加到主屏幕」当 PWA 用，离线也能开。

想让同一局域网里的手机访问，启动命令换成：

```bash
npx vite --host 0.0.0.0
```

然后用电脑的局域网 IP 打开，例如 `http://192.168.1.10:5188`。

</td>
</tr>
</table>

## 学习数据放在哪

进度、书签、错词、打字记录**全部存在这台设备的浏览器里**（localStorage + IndexedDB 双写兜底）：没有账号、没有服务器、没有上传。

- 换设备或换浏览器：在「我的 → 数据与离线」**导出备份**，到新设备**导入备份**。
- 清空浏览器数据 = 学习记录消失，重要进度记得先导出。
- 想迁到 Anki：同一处可以**导出 Anki CSV**。

## 词库数据

除了用应用，也可以直接把词库拿走做自己的工具。

| 资源 | 内容 | 位置 |
| :--- | :--- | :--- |
| 词条 | 7,298 条，CEFR A1–C2、19 话题 | [`data/word-atlas.json`](data/word-atlas.json) · [`data/word-atlas.csv`](data/word-atlas.csv) |
| 例句 | 14,596 条，日常与雅思语境，附中文 | [`docs/dataset.md`](docs/dataset.md) |
| 插画 | 7,298 幅，512px WebP（含缩略图） | [`public/atlas/img/`](public/atlas/img/) |
| 录音 | 29,192 段，英音、美音、两句例句朗读 | [`public/atlas/audio/`](public/atlas/audio/) |
| 词书 | 7 本，20,907 词：雅思 + 人教小学/初中/高中 + 四级/六级/考研 | [`public/books/`](public/books/) |

课本与考纲词书不带自己的图片文件，而是按中文释义逐词比对雅思图鉴再决定是否复用：`scripts/attach-shared-pictures.py` 生成 `public/books/<book>/pictures.json` 白名单（释义相似度过 0.5 才算同一个词），`src/atlas/data.ts` 的 `img()` 在本词书没有图时回落到 `/atlas/img/<word>.webp`。六本书 20,907 个词里有 13,702（66%）用上了真实插画；剩下没有合适插画的词，由 `src/lib/motifs.ts` 按义项挑题材生成线稿，题材也对不上时落成山水留白，不会硬凑一张与词义无关的图。

音频统一为单声道 MP3，分档处理：单词与日常例句为真人录音；雅思语境例句中 6,287 段为本地语音合成补录（统一 −18 LUFS / 峰值 −3 dB），音色与真人不同，但清晰度经过校验——长句按标点切分、调节气口，避免整句连读发糊。

```python
import json
from pathlib import Path

words = json.loads(Path("data/word-atlas.json").read_text(encoding="utf-8"))
b2 = [w for w in words if w["cefr"] == "B2" and w["topic"] == "environment"]
```

## 开发与构建

```bash
npm run dev          # 开发服务器（127.0.0.1:5188）
npm run build        # 构建到 dist/
npm run preview      # 预览构建产物
npm test             # 单元测试（node:test）
npm run check:atlas  # 词库结构与媒体完整性校验
```

技术栈：React 19 · TypeScript · Vite · ts-fsrs（FSRS-6）· WebGL2。
部署到子路径：`ATLAS_BASE=/words/ npm run build`，细节见 [`docs/deployment.md`](docs/deployment.md)。

## 桌面版（不想装 Node.js 就用这个）

`desktop/` 是一层 Electron 外壳：启动时在 `127.0.0.1:47123` 起一个本地静态服务器指向 `dist/`，再用窗口加载它——所以 fetch、Service Worker、音频 Range、localStorage 的表现和浏览器里完全一致，学习进度写在系统应用数据目录里。

| 平台 | 产物 | 用法 |
| --- | --- | --- |
| macOS（Apple 芯片 arm64） | `雅词Folio-1.3.1-mac.dmg` | 打开 dmg，把雅词Folio 拖进「应用程序」 |
| Windows 10/11 x64 | `雅词Folio-1.3.1-win-x64-setup.exe` | 双击安装向导，装到当前用户目录，自动建快捷方式 |

自己打一遍：

```bash
npm run build
# 先下载对应 electron 预编译包
curl -L -o /tmp/yaci-pack/electron-mac.zip https://npmmirror.com/mirrors/electron/33.4.11/electron-v33.4.11-darwin-arm64.zip
curl -L -o /tmp/yaci-pack/electron-win.zip https://npmmirror.com/mirrors/electron/33.4.11/electron-v33.4.11-win32-x64.zip
bash desktop/build.sh
```

安装包不进 Git（单个 900MB 以上），只在 Release 或网盘分发；源码里只有外壳、图标与构建脚本。

## 常见问题

**端口 5188 被占用**：项目开了 `strictPort`，先关掉占用进程，或临时换端口 `npx vite --port 5189`。

**Node 版本报错**：需要 20 及以上，`node -v` 看一眼；macOS 可用 `brew install node`。

**首次安装很久**：`npm ci` 要装 80 个包，仓库本身带约 900 MB 图片与录音，慢是正常的；之后启动只需几秒。

**例句发音听不清**：词卡上「雅思语境」那句若右上角带「合成」角标，说明该句暂无真人录音，由设备语音朗读（优先挑选清晰嗓音、按标点切句朗读）。同一设备上不同词听感不一致，通常是系统英语语音包差异，可在「系统设置 → 辅助功能 → 朗读内容」里安装高质量英语嗓音。

**朗读关卡总分不高 / 一直不过**：朗读用浏览器语音识别评分（Chrome、Edge 支持；Safari 与 Firefox 部分版本不支持，会显示「跳过朗读」）。评分是「拼写接近度 + 音形接近度」合成，60 分过关、75 分算清楚、85 分以上算标准，单个词最多试三次，三次没过会先放过并记一次错。环境吵、麦克风远、房间回声都会压分，戴耳机或靠近麦克风再读一次通常能过。

**Windows 脚本一闪就关**：请双击 `install.bat`（不要直接双击 `install.ps1`）；若被 SmartScreen 拦下，右键 →「属性」→ 勾选"解除锁定"再运行。

## 关于这个仓库

- 每完成 7 轮学习，弹一次温和的赞助提示（可关闭，不换取任何功能）。

代码遵循 **MIT**，词库内容遵循 **CC BY 4.0**（见 [`LICENSE`](LICENSE) 与 [`CONTENT_LICENSE.md`](CONTENT_LICENSE.md)）。词表为非官方雅思词表，释义、例句与插画由模型批量生成并自动校验，未经逐条人工审校，仅供学习参考；发现错误欢迎提 Issue 或直接改数据发 PR。

## 赞助支持

如果它帮你省下了一点时间，可以请作者喝一杯。赞助不换取任何功能，不赞助也能一直用到最后一个词。

<table>
<tr>
<td align="center" width="33%"><img src="public/brand/sponsor-5.png" alt="微信赞助 5 元" width="170"><br><b>一杯热豆浆</b></td>
<td align="center" width="33%"><img src="public/brand/sponsor-10.png" alt="微信赞助 10 元" width="170"><br><b>一杯咖啡</b></td>
<td align="center" width="33%"><img src="public/brand/sponsor-20.png" alt="微信赞助 20 元" width="170"><br><b>一顿午饭</b></td>
</tr>
</table>

微信「扫一扫」任选其一，金额已固定。

<div align="center">

**算法狮教育** · [www.algolion.cn](https://www.algolion.cn)

</div>
