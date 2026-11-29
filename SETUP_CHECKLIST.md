# 你需要做的事（一次性，约 1~2 小时）

做完后运行 `node bin/hv.mjs doctor --online`，全部 ✔ 就可以开始做视频。

## A. 安装软件
- [ ] **Node.js 18+**（建议 20/22）：https://nodejs.org
- [ ] **ffmpeg**（含 ffprobe、libass）：
  - Windows：`winget install Gyan.FFmpeg`　　Mac：`brew install ffmpeg`　　Linux：`sudo apt install ffmpeg`
- [ ] **Python 3 + pip**（装下面两个 Python 工具用）
- [ ] **yt-dlp**：`pip install -U yt-dlp`（下载 YouTube / B站 / Archive.org 视频片段）
- [ ] **edge-tts**：`pip install -U "edge-tts>=7.3.1"`（低于 7.3.1 会全线 403，见 `docs/cloud-setup.md` 的版本坑）
- [ ] （仅当你用自己录音时）`pip install whisper-ctranslate2`
- [ ] 字幕字体：把思源黑体放进 `fonts/`（见 `fonts/README.md`）
- [ ] 一个能读仓库的 AI 助手（Claude Code / Cursor 等），让它先读 `AGENTS.md`

## B. 申请密钥并填进 `.env`（复制 `.env.example` → `.env`）
| 变量 | 必要性 | 申请地址 | 说明 |
|---|---|---|---|
| `CONTACT_EMAIL` | **必填** | — | 填你的邮箱。Wikimedia 等要求 User-Agent 带联系方式 |
| `PEXELS_API_KEY` | 推荐 | https://www.pexels.com/api/ | 注册 → Your API Key，免费，即时生效 |
| `PIXABAY_API_KEY` | 推荐 | https://pixabay.com/api/docs/ | 注册登录后，文档页顶部直接显示 Key |
| `EUROPEANA_API_KEY` | 推荐 | https://pro.europeana.eu/page/get-api | 填表申请，邮件发送 Key（欧洲史/世界史图片很全） |
| `FREESOUND_API_KEY` | 可选 | https://freesound.org/apiv2/apply | 注册后申请 API；用于风声/战场/钟声等环境音 |
| `YTDLP_COOKIES_FROM_BROWSER` | 视情况 | — | 填 `chrome` / `edge` / `firefox`。B 站高清、YouTube 提示“确认你不是机器人”时需要（先在该浏览器登录） |
| `YTDLP_COOKIES_FILE` | 视情况 | — | 上一项的替代：浏览器插件 “Get cookies.txt LOCALLY” 导出 `cookies.txt`，放仓库根目录并填路径 |
| `YTDLP_PROXY` | 视情况 | — | 访问 YouTube 需要代理时填，如 `http://127.0.0.1:7890` |
| `EDGE_TTS_VOICE` | 可选 | — | 默认 `zh-CN-YunyangNeural`（新闻播音风）；纪录片感可试 `zh-CN-YunjianNeural` |

**无需 Key 的站点（开箱即用）**：Wikimedia Commons、The Met、Art Institute of Chicago、Cleveland Museum of Art、Internet Archive。

> `.env` 与 `cookies.txt` 已在 `.gitignore` 中，**不要上传到 GitHub**。
> 如果是私有仓库也建议如此；Key 只放在你本机。

## C. 配乐 —— 当前已关闭

`hv.config.json` 里 `audio.musicEnabled` 设成了 `false`，所以**配乐这一节不用做**。成片只有旁白 + 环境音，`library/music/` 空着也没关系，`timeline` 不会再提示缺曲子，`doctor` 也会跳过这项检查。

哪天想加背景音乐，把那个开关改回 `true`，然后：

- [ ] 往 `library/music/<情绪>/` 放曲子，每种情绪 ≥ 3 首（8 种情绪，约 25~30 首）
- [ ] 来源与要求见 `library/music/README.md`
- [ ] 需要署名的曲子，把署名记在 `library/music/ATTRIBUTION.md`


## D. 仓库与云端

仓库：`github.com/xingyubi51-bit/-work`。里面不放任何凭据，所以可以保持**公开** —— 网页版 AI 直接读 `AGENTS.md`、直接下 zip，不用配 token。

- [x] 仓库已建、工具包已推到根目录
- [x] 云端沙箱要用的 Key 已放进仓库根的 `sandbox.env`（只有免费 Key，公开无妨）
- [ ] Actions 那条路要用的话，另外把 `CONTACT_EMAIL` 等加进 `Settings → Secrets and variables → Actions`
- [ ] 需要从 B站/YouTube 截片段时，**先筛出目标域名**再 base64，存成 Secret `YTDLP_COOKIES_B64`（全量导出的 cookies 含 Google 账号会话，别整份塞进去）
- [ ] 了解分工：网页版 AI 写 `script.json`，云端流水线跑配音和素材，成片回本机渲染
- 详细说明见 [`docs/cloud-setup.md`](docs/cloud-setup.md)


## E. 每个视频你要做的（很少）
1. 把稿子发给 AI（并说明配音方式：自己录音 / 用 edge-tts）
2. 自己录音的话，把 `narration.mp3` 放进 `projects/<名>/`
3. AI 跑完 `hv build` 后，双击 `projects/<名>/preview.html` 试播，把不对的镜头告诉 AI
4. 满意后本机运行：`node bin/hv.mjs render <名>`（先 `--draft` 出 540p 样片更快）
5. 成片在 `projects/<名>/out/`，简介里按 `CREDITS.md` 署名

## 常见问题
- 字幕是方块 □□□ → 没找到字体，见 `fonts/README.md`
- `yt-dlp` 报 403 / Sign in to confirm → 配置 `YTDLP_COOKIES_*`，并 `pip install -U yt-dlp`
- 渲染中断 → 直接重跑同一条命令，已完成的镜头片段有缓存（`--force` 才会全部重来）
- 某个镜头素材不对 → `node bin/hv.mjs search all "关键词"` 找候选 → 改 script.json → `hv fetch <名> --only <镜头id>` → `hv timeline <名>`
