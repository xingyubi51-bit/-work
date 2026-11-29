# 配乐库（当前已关闭）

> **现在没有启用配乐。** `hv.config.json` 里 `audio.musicEnabled = false`，`timeline` 不会找曲子、也不会提示缺曲子，成片只有旁白和环境音。
>
> 想加背景音乐：把 `musicEnabled` 改回 `true`，再按下面的说明准备曲子。目录结构已经建好，直接往里放就行。

目录结构：`library/music/<情绪>/曲名.mp3`，情绪文件夹已建好：
`calm solemn tense epic sorrow mystery triumph warm`

**每种情绪至少放 3 首**（时间轴会自动轮换，避免同一视频重复），总共约 25~30 首即可。
曲子没有 API 可以自动抓，这是唯一需要你手工做的素材准备（约 1 小时）。

## 去哪里找（均可商用，注意各自署名要求）
| 来源 | 说明 |
|---|---|
| YouTube 音频库（YouTube Studio → 音频库） | 免费，按“心情”分类，直接对应本库情绪；注意标注“需署名”的曲子 |
| Pixabay Music：https://pixabay.com/music/ | 无需署名，搜索关键词见 docs/script-writing-rules.md |
| Incompetech（Kevin MacLeod）：https://incompetech.com/music/ | CC BY，需署名；有按情绪分类的目录 |
| Free Music Archive：https://freemusicarchive.org/ | 注意筛选 CC BY / CC0 |
| Uppbeat / Mixkit | 免费额度，注意条款 |

## 要求
- 优先**无人声、无明显鼓点爆发、较平稳**的曲子（旁白下不抢戏）；每首 ≥ 90 秒（不够会自动循环）。
- 文件名不限，支持 mp3/wav/m4a/flac/ogg。
- 需要署名的曲子，请把署名文字记在 `library/music/ATTRIBUTION.md`（自己建），发布时贴到简介。
