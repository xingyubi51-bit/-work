# 让画面“对得上稿子”的规则

## 1. 镜头与文字的对应关系

| 稿子在讲 | 首选画面 | 次选 | 避免 |
|---|---|---|---|
| 具体人物 | 该人物的传世画像/雕塑（Wikimedia、Met、AIC） | 同时代同身份人物画像 | 现代演员剧照、无关人物 |
| 具体战役/事件 | 同题材古画、版画、浮世绘、屏风画 | 战场遗址空镜、地图 | 现代战争片段 |
| 地点/行军/疆域 | 历史地图（`fit: contain`）、地形航拍 | 古地图细节 | 地名不符的风景 |
| 制度/文书/思想 | 古籍、碑刻、书法、卷轴局部 | 竹简/宣纸特写 | 现代书店 |
| 器物/科技 | 博物馆藏品照片（Met/Cleveland/AIC） | 复原图 | 现代仿制品商品图 |
| 情绪渲染（悲壮/肃杀） | 云雾、火焰、废墟、雪原、海浪空镜（Pexels/Pixabay） | 古建筑空镜 | **出现现代人物、汽车、电线、手机** |
| 数字/统计 | 自制图表放 `assets/` 并用 `file` | | |

## 2. 时代与地域一致性（硬性）
- 画面里不得出现与稿子时代冲突的元素（现代服饰、建筑、文字）。空镜只用自然景物与无人古迹。
- 中国史题材优先搜 `zh`（Wikimedia）与 Met/Cleveland/AIC 的中国书画；欧洲史优先 Europeana/Wikimedia。
- 同一人物不要用另一个人物的肖像凑数；找不到就用地图/文物/书法过渡，宁缺毋滥。

## 3. 节奏
- 静态图 3~5 秒/镜头，最长 6 秒；视频空镜 5~8 秒；全片镜头不重复使用同一素材。
- 一句话里出现新的关键名词（人名/地名/事件名），就应该在该词出现时切到对应画面（用 `anchor`）。
- 重要结论句/转折句，可以保持一个镜头略久并配 `motion: "in"` 缓推。

## 4. 情绪 → 配乐/调色

| emotion | 适用 | 音乐关键词（找曲子时用） |
|---|---|---|
| calm 平静叙述 | 背景铺垫、日常 | calm documentary, soft piano, ambient |
| solemn 庄重肃穆 | 朝堂、祭祀、盛衰 | solemn, choir, cello, guzheng slow |
| tense 紧张对峙 | 战前、阴谋、危机 | tension, suspense, war drums, dark ambient |
| epic 宏大壮阔 | 战役高潮、帝国崛起 | epic orchestral, cinematic percussion |
| sorrow 悲怆哀伤 | 战败、亡国、人物陨落 | sad strings, erhu, melancholic piano |
| mystery 悬疑未解 | 谜团、考古发现 | mystery, dark pad, eerie |
| triumph 胜利荣耀 | 统一、凯旋 | triumphant, brass, uplifting orchestral |
| warm 温情人文 | 小人物、家国情怀 | warm acoustic, gentle guitar, pipa |

- 情绪切换点放在**段落边界**；一段只给一种情绪；相邻同情绪段落会自动合并为同一首音乐，不会断档。
- 旁白永远优先：配乐会在有人声时自动压低（ducking）。

## 5. 稿子文字规范（影响字幕与对齐）
- `text` 与配音逐字一致；数字、年份写法要和配音稿一致（TTS 会把“208年”读成“二百零八年”，字幕仍显示你写的字）。
- 一句不要超过 40 字；字幕每行默认最多 16 字，过长会按字数均分换行。
- 引号、书名号可以保留；省略号用“……”。

## 6. 版权
- 优先级：公有领域/CC0（Met、AIC、Cleveland、Wikimedia PD）> Pexels/Pixabay 许可 > CC BY（需署名，见 CREDITS.md）。
- Wikimedia 的 NC/ND 授权会被自动过滤；`CC BY-SA` 需署名并注意衍生要求。
- YouTube 与 B站 的片段下载**已关闭**（域名写在 `hv.config.json` → `source.blockedHosts`）：没有 cookies 时这两家必然被风控，从影视剧截片段本身也有版权争议。需要老影像素材就走 Internet Archive，它以公有领域和开放授权为主。
