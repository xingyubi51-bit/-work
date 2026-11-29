# 历史科普视频工具包 · 工作仓库

一篇历史稿子 → 自动检索图片/视频 → 与配音**逐字对齐**的画面与字幕时间轴 → 按情绪配乐 → 本机 ffmpeg 渲染成片。

这个仓库是给 AI 助手干活用的。**AI 进来先读 [`AGENTS.md`](./AGENTS.md)**，再读 [`docs/script-writing-rules.md`](./docs/script-writing-rules.md)。人只需要给稿子、看试播、指出哪里不对。

```
稿件 ─(AI 拆段落/镜头/情绪)→ script.json
        ├─ hv tts / transcribe / cues ──→ cues.json   配音与逐句时间
        ├─ hv fetch ───────────────────→ assets/      图片/视频/环境音 + 授权记录
        ▼
   hv timeline ──→ timeline.json + subtitles.srt/.ass   画面⇄字幕⇄配乐在这一步对齐
        ▼
   hv preview ───→ preview.html   浏览器试播核对
        ▼
   hv render ────→ out/<名>.mp4   本机 ffmpeg 渲染，可断点续渲
```

## 为什么画面对得上稿子

稿子与配音都拆成"有效字符"序列做带状 LCS 对齐，稿子里每个字都拿到精确的起止秒数。字幕按标点切句，起止取自首尾字；镜头的 `anchor` 是稿子里的一个词，画面就在那个词被念出来的瞬间切入；段落与情绪的切换落在停顿中点。配音和稿子有出入（数字读法、语气词）也能容忍，`matchRatio` 会报告匹配度。

## 目录

| 路径 | 说明 |
|---|---|
| `AGENTS.md` / `CLAUDE.md` | **AI 工作说明书**（流程、硬性规则、JSON 格式） |
| `docs/script-writing-rules.md` | 画面选择、时代一致性、情绪配乐、版权规则（必读） |
| `docs/cloud-setup.md` | 在云端（GitHub Actions / 网页 Agent）跑的环境与密钥配置 |
| `SETUP_CHECKLIST.md` | 人需要安装、申请、准备的全部事项 |
| `.env.example` | 所有可配置项的说明，复制成 `.env` 填写 |
| `sandbox.env` | **云端沙箱用**：免费 API Key 明文放这里，进沙箱先 `cp sandbox.env .env` |
| `hv.config.json` | 分辨率、字幕样式、情绪调色、音量、站点优先级 |
| `bin/hv.mjs`、`src/` | 命令行与实现（零依赖 Node） |
| `library/music/<情绪>/` | 配乐库，八种情绪各一个目录（当前**未启用**，见 `audio.musicEnabled`） |
| `fonts/` | 字幕字体 |
| `projects/<名>/` | 每个视频一个工作目录 |
| `templates/script.example.json` | 分镜 JSON 示例 |
| `site/` | 配套说明页（Next.js，带勾选清单），与工具包运行无关 |

## 常用命令

```bash
cp .env.example .env                 # 填 Key，见 SETUP_CHECKLIST.md
node bin/hv.mjs doctor --online      # 检查软件、密钥、音乐库

node bin/hv.mjs init <名>            # 新建项目
node bin/hv.mjs validate <名>        # 校验分镜
node bin/hv.mjs tts <名>             # 合成配音 + 时间轴（或 transcribe / cues）
node bin/hv.mjs build <名>           # 下载素材 → 时间轴 → 试播页
node bin/hv.mjs render <名> --draft  # 540p 样片
node bin/hv.mjs render <名>          # 正式渲染，可断点续渲
node bin/hv.mjs search all "关键词"  # 手动查候选素材
```

## 素材来源

| 站点 | Key | 类型 | 适合 |
|---|---|---|---|
| Wikimedia Commons | 无 | 图/视频 | 人物画像、古画、地图，支持中文检索 |
| The Met / AIC / Cleveland | 无 | 图 | 文物、书画（CC0） |
| Internet Archive | 无 | 视频 | 老纪录片/新闻片，配合 yt-dlp 截取 |
| Europeana | 需要 | 图 | 欧洲与世界史 |
| Pexels / Pixabay | 需要 | 视频/图 | 现代空镜（云雾、火焰、山河、古建筑） |
| YouTube / B站 | — | 视频 | **已关闭**。没有 cookies 时这两家必然被风控，版权也说不清，域名已写进 `hv.config.json` → `source.blockedHosts` |
| Freesound | 需要 | 环境音 | 风声、战场、市集、钟声 |

## 渲染细节

图片走 Ken Burns 缓推缓拉，竖图和地图自动"完整显示 + 模糊背景"；视频铺满裁切，不够长自动循环。每种情绪有轻度调色，切换处短暂淡入。音频旁白优先，环境音垫底，最后标准化到 -16 LUFS —— **配乐当前关闭**（`hv.config.json` → `audio.musicEnabled: false`），打开后会自动在人声处压低（sidechain ducking）。字幕用 ASS 硬烧录，同时导出 `subtitles.srt` 供剪映/Premiere 精修。

## 说明

- 素材检索靠关键词，相关性需要 AI 自检 + 人在 `preview.html` 里把关，这是流程里刻意设置的人工检查点。
- 免费素材站里"具体历史人物/事件"的图有限，找不到时用地图、文物、书法过渡，不拿无关人物凑数。
- 沙箱 AI 要用的免费 Key 放在 `sandbox.env`（明文，公开无妨）；本机那份 `.env`、各项目的 `assets/` 与成片都在 `.gitignore` 里。不需要 cookies —— YouTube 和 B站 的片段下载已关闭。配置方式见 `docs/cloud-setup.md`。
