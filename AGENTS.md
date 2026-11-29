# AGENTS.md —— 给 AI 助手（Claude Code / Cursor / Codex 等）的工作说明书

你在这个仓库里的任务：**把一篇历史科普稿子，变成“画面、字幕、配乐都对得上稿子”的时间轴 `timeline.json`**，
并确保 `hv render` 能无人值守渲染。渲染本身由用户在本机完成，你**不需要**渲染最终成片，只需保证时间轴正确。

先读：`README.md`（流程）、`docs/script-writing-rules.md`（画面选择规则，**必读**）、`hv.config.json`（情绪表）。

如果你跑在云端沙箱里（GitHub Actions、网页版 Agent、Copilot coding agent）：

- **密钥在仓库根的 `sandbox.env` 里**，进沙箱第一件事就是 `cp sandbox.env .env`。不复制的话 `doctor` 会报 Key 缺失、视频镜头和配乐素材都拿不到
- 再装依赖：`sudo apt-get install -y ffmpeg fonts-noto-cjk && python3 -m pip install -U "edge-tts>=7.3.1" yt-dlp`，然后 `node bin/hv.mjs doctor --online` 看哪些站点活着
- GitHub 仓库的 Secrets 是另一套系统，只喂 Actions，你在沙箱里 `printenv` 是读不到的 —— 别在那上面浪费时间，用 `sandbox.env` 就行
- **没有 Key 也能干活。** Wikimedia、Met、AIC、Cleveland、Internet Archive 全部免 key，历史题材的人物画像、古画、文物、地图、老纪录片都在这里。但 `type: "video"` 的镜头只有 Pexels 和 Pixabay 两个来源，Pexels 已停发，实际只有 Pixabay
- 配乐已关闭（`hv.config.json` → `audio.musicEnabled: false`），`library/music/` 空着是正常的，不要再提示用户准备配乐
- 沙箱是一次性的：素材、`preview.html`、渲染片段都在任务结束时消失。产物要么提交回仓库（需要写权限），要么打包给用户下载
- 完整边界和触发方式见 `docs/cloud-setup.md`


## 标准流程（每个视频一个项目 `projects/<名字>/`）

1. `node bin/hv.mjs init <名字>`
2. 把用户的稿子拆成**段落(segments)**，写入 `projects/<名字>/script.json`（格式见 `templates/script.example.json`）
   - 每段 `text` 必须与最终配音**逐字一致**（含标点），这是对齐的基础。不要改写用户的稿子。
   - 每段给一个 `emotion`（见 `hv.config.json` 的 `emotions`），决定调色；配乐当前关闭（`audio.musicEnabled: false`），重新开启后也用它挑曲子。
   - 每段拆成若干**镜头(shots)**；`anchor` 是该段文字中的一个子串，画面会在这个词被念出的那一刻切入。
     第一个镜头不需要 anchor；其余镜头**必须写 anchor**。
   - 镜头密度：静态图平均每 3~5 秒换一次，最长不超过 6 秒；视频空镜可以 5~8 秒。
3. `node bin/hv.mjs validate <名字>` —— 必须零错误；认真对待 warning。
4. 配音与时间轴（三选一）：
   - 用户给了录音：放到 `projects/<名字>/narration.mp3`，运行 `hv transcribe`（或让用户用剪映导出 srt，`hv cues`）
   - 没有录音：`hv tts <名字>`（edge-tts，自动得到时间轴）
5. **选素材**：先用 `hv search <站点|all> "关键词"` 试搜，看标题与授权，挑准确的；把最终关键词写进 shot 的 `queries`（英文）和 `zh`（中文，仅 Wikimedia 使用）。
   必要时用 `source` 指定直链图片，或用 `file` 指定 `assets/` 里的自备文件。`source` 也能配视频（yt-dlp 截取），但现在只对 Internet Archive 有效 —— YouTube 和 B站 的域名被写在 `hv.config.json` → `source.blockedHosts` 里，撞上会直接报错。
6. `node bin/hv.mjs build <名字>`（= fetch → timeline → preview）
7. **自检**（不要跳过）：读 `timeline.json` 的 `warnings`、`visuals[*].text` 与 `asset.title`，逐镜头判断“这张图/这段视频与这几个字讲的内容相符吗？”
   - 不符 → 改 `queries` / `providers` / `source`，`hv fetch <名字> --only <镜头id>` 重抓，再 `hv timeline`。
   - 时长告警（镜头过长/过短、视频太短会循环）→ 增删镜头或调整 anchor。
   - `matchRatio` < 0.9 → 检查 script 文字是否与配音一致。
8. 告诉用户：打开 `preview.html` 试播确认，然后本机运行 `hv render <名字>`。

## 硬性规则

- **不得编造素材**：只使用 `hv fetch` 实际下载到的、授权明确的素材；授权记录在 `assets.lock.json` 与 `CREDITS.md`。
- **不得提交** `.env`、`cookies.txt`、`projects/*/assets/`、成片。
- 不要把版权不明的商业影视片段当作默认选项；用 yt-dlp 抓取的片段，必须在 `source.license` 里写明来源与用户确认情况。
- 历史准确性优先于“好看”：时代、地域、人物不符的画面一律不用（见 `docs/script-writing-rules.md`）。
- 修改配置用项目级 `projects/<名字>/config.json` 覆盖，不要改全局 `hv.config.json`，除非用户要求。
- Node 脚本零依赖；不要引入 npm 包，除非有充分理由。

## script.json 速查

```jsonc
{
  "title": "视频标题",
  "segments": [{
    "id": "s01",                       // 可省略，自动生成
    "emotion": "tense",                // calm solemn tense epic sorrow mystery triumph warm
    "ambience": "wind over river",     // 可选：Freesound 环境音检索词（或 {"query":"..","volume":0.1}）
    "text": "与配音逐字一致的段落文字。",
    "shots": [{
      "id": "s01a",                    // 可省略
      "type": "image",                 // image | video
      "anchor": "子串",                 // 画面在念到这个子串时切入（第一个镜头可省略）
      "queries": ["english query"],    // 各素材站使用
      "zh": ["中文检索词"],             // 仅 Wikimedia 使用
      "providers": ["wikimedia","met"],// 可选：覆盖默认站点顺序
      "fit": "cover",                  // cover | contain(完整显示+模糊底，适合地图/竖幅画作)
      "motion": "in",                  // in | out | pan-left | pan-right | none（图片默认轮换）
      "source": { "type": "video", "url": "https://…", "start": "00:01:10", "end": "00:01:18", "license": "…" },
      "file": "my_map.png"             // 自备素材：放在 projects/<名>/assets/ 下
    }]
  }]
}
```
