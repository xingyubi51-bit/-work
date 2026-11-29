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

**仓库里不放任何凭据。** 所有配置都从 GitHub Secrets 注入，本机则放在 `.env`（已被 `.gitignore` 排除）。这样仓库可以保持公开，网页版 AI 能直接读工具包和文档、直接下载 zip，不用担心泄露。

### 本机跑：`.env`

```bash
cp .env.example .env
```

按需填写，`CONTACT_EMAIL` 必填，其余可以不填。

### 云端跑：GitHub Secrets

进仓库 `Settings → Secrets and variables → Actions → New repository secret`：

| Secret 名 | 必要性 | 说明 |
|---|---|---|
| `CONTACT_EMAIL` | **必填** | 你的邮箱。Wikimedia 等站点要求请求头带联系方式，不填会被限流 |
| `PEXELS_API_KEY` | 推荐 | 需要现代空镜视频时 |
| `PIXABAY_API_KEY` | 推荐 | 同上，Pexels 的补充 |
| `EUROPEANA_API_KEY` | 推荐 | 欧洲史、世界史题材 |
| `FREESOUND_API_KEY` | 可选 | 需要环境音（风声、战场、钟声） |
| `EDGE_TTS_VOICE` | 可选 | 不填默认 `zh-CN-YunyangNeural` |
| `YTDLP_COOKIES_B64` | 视情况 | 见下节 |

**不配素材站 Key 也能跑。** Wikimedia Commons、The Met、Art Institute of Chicago、Cleveland Museum of Art、Internet Archive 五个站点全部免 key，历史题材的人物画像、古画、文物、地图、老纪录片基本都在这些站点里。Pexels 和 Pixabay 提供的是"现代空镜"（云雾、火焰、山河），这类镜头本机跑 `hv fetch` 时再补即可。

workflow 会把 Secrets 写成 `.env` 再执行，日志里自动打码。没配的 Secret 展开成空值，工具会跳过对应站点，不算错误。

### 视频片段：cookies

云端没有浏览器登录态。需要从 YouTube / B站 截取片段时，用浏览器插件 "Get cookies.txt LOCALLY" 导出 `cookies.txt`，**先筛出需要的域名再编码** —— 全量导出的文件动辄几百 KB，里面还夹着 Google 账号、网盘、付费服务的会话凭据：

```bash
# 只保留 YouTube 和 B站
grep -E '\.(youtube|googlevideo|ytimg|youtube-nocookie|bilibili|bilivideo|biliapi|hdslb)\.(com|net)$' cookies.txt > cookies_lite.txt
```

编码后存成 Secret（GitHub 单条 Secret 上限 48KB）：

```bash
base64 -w0 cookies_lite.txt        # Linux/Mac
certutil -encode cookies_lite.txt out.b64   # Windows
```

存成 `YTDLP_COOKIES_B64`，workflow 会解码成 `cookies.txt`。本机跑直接放仓库根目录，`.gitignore` 已经排除它。用完把原始的 `cookies.txt` 删掉，别让它一直躺在下载目录里。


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

在沙箱里跑的助手（Copilot coding agent、带代码执行的网页版 Agent 等）**读不到 GitHub Secrets**。这一点很容易踩：仓库的 Secrets 是专门喂 Actions 的，沙箱里 `printenv` 根本看不到。

密钥有四条通道，别混：

| 通道 | 谁在用 | 怎么配 |
|---|---|---|
| `sandbox.env`（仓库根，公开） | 网页版 AI / Copilot agent 在自己沙箱里跑 | 已提交到仓库，进沙箱 `cp sandbox.env .env` 即可 |
| 本机 `.env` | 你在自己电脑上跑 | 直接编辑文件 |
| 仓库 Secrets | GitHub Actions 的 workflow | Settings → Secrets → Actions |
| 沙箱环境变量 | 平台面板里另配 | 有些平台支持，但优先级不如 `.env` 文件直观 |

**`sandbox.env` 为什么敢公开**：里面只有 Pixabay、Europeana、Freesound 三个免费 Key，都能在各自站点后台随时重置，被滥用的后果是被限流，不是丢钱。`cookies.txt` 和任何付费凭据**永远不会**进这个文件 —— cookies 等同登录态，能冒充你本人操作 B站和 YouTube。

一旦把这些 Key 提交进公开仓库，就永久留在 git 历史里了，删文件也没用。所以定期去站点重置一次是值得的习惯。

好在**没有 Key 也能出一半的活**：五个免 key 站点覆盖了历史题材的主力素材。真正缺的只有 `type: "video"` 的镜头（长江空镜、火焰、云雾这类），它们只认 Pexels 和 Pixabay。

让它干活时按这个顺序：

1. 先读 `AGENTS.md` 和 `docs/script-writing-rules.md`
2. 装依赖：`sudo apt-get install -y ffmpeg fonts-noto-cjk && pip install "edge-tts>=7.3.1" yt-dlp`
3. 跑 `node bin/hv.mjs doctor --online`，把结果摊给你看 —— 哪些站点活着、哪些 Key 缺了，一目了然
4. 缺 Key 的站点它会让位给免 key 站点；视频镜头实在拿不到素材，就让它改成静态图
5. 产物要么推回仓库（需要写权限），要么打包给你下载，沙箱一销毁就全没了

## 一个必须知道的版本坑

微软在 2026 年 10 月把 Edge 朗读接口的票据校验强制升到 v2，`edge-tts` **7.2.8 及以下版本全体报 403**，报错长这样：

```
WSServerHandshakeError: 403, message='Invalid response status'
  url='wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?...&Sec-MS-GEC-Version=1-143.0.3650.75'
```

域名、路径、代理都正常，纯粹是令牌版本对不上。解法只有升级：

```bash
pip install --upgrade "edge-tts>=7.3.1"
```

顺带检查系统时钟。令牌按 5 分钟窗口取整，本机时间偏几分钟同样会 403，和版本问题的报错一模一样。

需要 Key 才能干的活，交给 `hv · 云端构建` 这个 workflow，它拿得到 Secrets。

## 国内网络实测情况

2026-11-29 在本机（Windows，常开代理）逐个站点测过：

| 站点 | 结果 | 说明 |
|---|---|---|
| The Met | ✔ 通 | 接口是 `collection/v1.1`，返回正常 |
| Cleveland | ✔ 通 | 免 key，响应两秒内 |
| Art Institute of Chicago | ✖ 403 | 拒绝了请求，可能要求更完整的 User-Agent，或本机 IP 被限流 |
| Wikimedia Commons | ✖ 超时 | 连不上，这是历史题材最重要的站点，影响最大 |
| Internet Archive | ✖ 超时 | `archive.org` 无响应 |

**关键点：这个工具用 Node 自带的 `fetch`，不读 `HTTP_PROXY` 环境变量。** 所以 `hv fetch` 走的是直连，系统级代理对它无效。要让检索走代理，得把代理软件切成 TUN / 全局模式，让它接管进程流量；或者干脆在云端跑 —— GitHub Actions 的 runner 在境外，所有站点都能直连，这也是云端构建最实用的一点。

`yt-dlp` 是另一回事，它认 `YTDLP_PROXY`，下载 YouTube/B站 片段时可以单独指定代理。

万一站点不通，工具会在 15 秒后超时、连续失败两次就跳过该站点并继续往后找，不会整个卡死。

