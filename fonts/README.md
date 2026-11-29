# 字幕字体

默认字幕字体是 `Noto Sans CJK SC`（见 `hv.config.json` → `subtitle.font`）。

- 方案 A（推荐）：下载 **思源黑体 / Noto Sans CJK SC**（https://github.com/notofonts/noto-cjk 或 Google Fonts），
  把 `.otf/.ttf` 文件放到本目录。渲染时会自动 `fontsdir=fonts`，不用安装到系统。
- 方案 B：改用系统里已有的字体：在 `projects/<名>/config.json` 写
  `{ "subtitle": { "font": "微软雅黑" } }`（字体名必须与系统里的名字一致）。

渲染出来字幕是方块 □□□ 说明字体没找到。
