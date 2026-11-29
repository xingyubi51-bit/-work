# 在云端跑：配置与边界

仓库是私有的，工具是零依赖 Node，云端和本机跑的是同一套命令。区别只在于凭据怎么进来、产物怎么拿出来。

## 云端能做什么，不能做什么

云端 runner 是一次性的：任务结束，磁盘上的东西全部消失。所以职责要分开。

| 环节 | 云端 | 本机 | 说明 |
|---|---|---|---|
| 拆稿子 → `script.json` | ✔ | ✔ | 纯文本，最适合 AI 在云端做 |
| 配音 + 时间轴（`hv tts`） | ✔ | ✔ | edge-tts 走网络，不需要显卡 |
| 检索下载素材（`hv fetch`） | ✔ | ✔ | 免 key 站点直接可用；下载的素材要靠 artifact 带回 |
| 生成时间轴（`hv timeline`） | ✔ | ✔ | 需要素材和配音，两处都齐了才准 |
| 试播页（`hv preview`） | ✔ | ✔ | 生成 HTML，云端生成的随 artifact 带回 |
| 渲染成片（`hv render`） | ○ | ✔ | 云端能渲 540p 样片；正式 1080p 在本机渲，省额度也方便断点续渲 |
| 配乐库 | ✖ | ✔ | 音频文件不入库，云端只算路径，不影响时间轴 |

一句话：**云端负责"想"和"搭好"，本机负责"出片"。**

## 密钥

私有仓库可以放非敏感配置，但 Key 仍然建议走 Secrets —— 一旦进了 git 历史，换机器、拉分支、复制仓库都会把它带走。

### 非敏感配置：直接提交 `.env`

```bash
cp .env.example .env
```

只需要填这几行，可以安全提交：

```dotenv
CONTACT_EMAIL=你的邮箱
EDGE_TTS_VOICE=zh-CN-YunyangNeural
```

`CONTACT_EMAIL` 是必填项，Wikimedia 等站点要求 User-Agent 里带联系方式，不填会被限流或拒绝。它不是密钥，提交出去没有风险。

### 敏感 Key：放 GitHub Secrets

进仓库 `Settings → Secrets and variables → Actions → New repository secret`，按需添加：

| Secret 名 | 必要性 | 云端是否真的需要 |
|---|---|---|
| `PEXELS_API_KEY` | 推荐 | 需要现代空镜视频时 |
| `PIXABAY_API_KEY` | 推荐 | 同上，Pexels 的补充 |
| `EUROPEANA_API_KEY` | 推荐 | 欧洲史、世界史题材 |
| `FREESOUND_API_KEY` | 可选 | 需要环境音（风声、战场、钟声） |

**不配也能跑。** Wikimedia Commons、The Met、Art Institute of Chicago、Cleveland Museum of Art、Internet Archive 五个站点全部免 key，历史题材的人物画像、古画、文物、地图、老纪录片基本都在这些站点里。Pexels 和 Pixabay 提供的是"现代空镜"（云雾、火焰、山河），这类镜头本机跑 `hv fetch` 时再补即可。

workflow 会把 Secrets 写成 `.env` 再执行，日志里自动打码。没配的 Secret 展开成空值，工具会跳过对应站点，不算错误。

### 视频片段：cookies

云端没有浏览器登录态。需要从 YouTube / B站 截取片段时，用浏览器插件 "Get cookies.txt LOCALLY" 导出 `cookies.txt`，把它 base64 后存成 Secret：

```bash
base64 -w0 cookies.txt        # Linux/Mac
certutil -encode cookies.txt out.b64   # Windows
```

存成 `YTDLP_COOKIES_B64`，workflow 会解码成 `cookies.txt`。本地跑直接放仓库根目录，`.gitignore` 已经排除它。

## 触发构建

`Actions → hv · 云端构建 → Run workflow`，填三项：

| 输入 | 说明 |
|---|---|
| `project` | `projects/` 下的目录名，比如 `an-lushan` |
| `command` | 要跑的子命令，默认 `build`（= fetch → timeline → preview）。也可以填 `tts`、`timeline`、`fetch`、`render --draft` |
| `commit` | 是否把 `script.json`、`timeline.json`、`subtitles.srt` 提交回仓库，默认是 |

跑完在页面底部下载 `project-<名字>` 这个 artifact，里面是整个项目目录（含下载好的素材、配音、`preview.html`）。

## 把产物带回本机

```bash
# 解压到仓库的 projects/ 下，直接覆盖
unzip project-an-lushan.zip -d projects/
node bin/hv.mjs render an-lushan --draft   # 先出 540p 看效果
node bin/hv.mjs render an-lushan           # 满意再出 1080p
```

素材已经在 artifact 里，`hv fetch` 不用重跑。本机有配乐库，`hv timeline` 会重新挂上音乐，所以本机出片时建议先跑一次 `node bin/hv.mjs timeline <名>`。

## 云端 AI 助手的注意点

Copilot coding agent、网页版 Agent 这类在沙箱里跑的助手**读不到 GitHub Secrets**。让它干活时按这个顺序：

1. 先读 `AGENTS.md` 和 `docs/script-writing-rules.md`
2. `.env` 里已有的配置直接能用；缺的 Key 会让相关站点被跳过，不影响流程
3. 装依赖：`sudo apt-get install -y ffmpeg fonts-noto-cjk && pip install yt-dlp edge-tts`
4. 跑 `node bin/hv.mjs doctor --online` 确认哪些站点可用，再决定检索范围
5. 只提交文本产物（`script.json`、`timeline.json`、`subtitles.srt`、`CREDITS.md`），素材和成片走 artifact

需要 Key 才能干的活，交给 `hv · 云端构建` 这个 workflow，它拿得到 Secrets。
