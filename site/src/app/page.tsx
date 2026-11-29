import Checklist, { type Group } from "./checklist";

const REPO_URL = "https://github.com/xingyubi51-bit/-work";

const groups: Group[] = [
  {
    id: "soft",
    title: "A. 安装软件",
    items: [
      { id: "node", text: "Node.js 18+", hint: "https://nodejs.org" },
      { id: "ffmpeg", text: "ffmpeg（含 ffprobe、libass）", hint: "Win: winget install Gyan.FFmpeg · Mac: brew install ffmpeg" },
      { id: "ytdlp", text: "yt-dlp", hint: "pip install -U yt-dlp" },
      { id: "edge", text: "edge-tts（免费中文配音+时间轴）", hint: "pip install edge-tts" },
      { id: "font", text: "思源黑体放进 fonts/", hint: "否则字幕会显示方块" },
      { id: "ai", text: "一个能读仓库的 AI 助手（Claude Code / Cursor）", hint: "让它先读 AGENTS.md" },
    ],
  },
  {
    id: "keys",
    title: "B. 申请密钥 → 填入 .env",
    items: [
      { id: "mail", text: "CONTACT_EMAIL（必填，你的邮箱）" },
      { id: "pexels", text: "PEXELS_API_KEY", hint: "pexels.com/api" },
      { id: "pixabay", text: "PIXABAY_API_KEY", hint: "pixabay.com/api/docs" },
      { id: "europeana", text: "EUROPEANA_API_KEY", hint: "pro.europeana.eu/page/get-api" },
      { id: "freesound", text: "FREESOUND_API_KEY（可选）", hint: "freesound.org/apiv2/apply" },
      { id: "cookies", text: "yt-dlp 登录态：YTDLP_COOKIES_FROM_BROWSER=chrome", hint: "B站高清 / YouTube 风控时需要" },
      { id: "proxy", text: "YTDLP_PROXY（需要代理才填）" },
      { id: "doctor", text: "运行 node bin/hv.mjs doctor --online 全部 ✔" },
    ],
  },
  {
    id: "music",
    title: "C. 准备配乐库（唯一手工素材）",
    items: [
      { id: "m1", text: "8 个情绪文件夹，每个放 ≥ 3 首曲子", hint: "calm solemn tense epic sorrow mystery triumph warm" },
      { id: "m2", text: "优先无人声、平稳的曲子，每首 ≥ 90 秒" },
      { id: "m3", text: "需署名的曲子记入 library/music/ATTRIBUTION.md" },
    ],
  },
  {
    id: "gh",
    title: "D. 仓库与云端",
    items: [
      { id: "g1", text: "私有仓库已建好，工具包推在根目录", hint: "github.com/xingyubi51-bit/-work" },
      { id: "g2", text: "Key 加进 Actions Secrets（不配也能跑，五个站点免 key）" },
      { id: "g3", text: "需要 B站/YouTube 片段时，存 cookies.txt 为 YTDLP_COOKIES_B64" },
      { id: "g4", text: "云端出 script / timeline / 素材，成片回本机渲" },
    ],
  },
];

const keys = [
  ["CONTACT_EMAIL", "必填", "—", "Wikimedia 等站要求 User-Agent 带联系方式"],
  ["PEXELS_API_KEY", "推荐", "pexels.com/api", "现代空镜视频/图片：山河、火焰、云雾、古建筑"],
  ["PIXABAY_API_KEY", "推荐", "pixabay.com/api/docs", "视频/图片补充"],
  ["EUROPEANA_API_KEY", "推荐", "pro.europeana.eu/page/get-api", "欧洲/世界史公有领域图"],
  ["FREESOUND_API_KEY", "可选", "freesound.org/apiv2/apply", "风声、战场、钟声等环境音"],
  ["YTDLP_COOKIES_FROM_BROWSER / _FILE", "视情况", "浏览器登录 / cookies.txt 导出", "B站高清、YouTube 机器人验证"],
  ["YTDLP_PROXY", "视情况", "你的代理地址", "访问 YouTube"],
];

const sources = [
  ["Wikimedia Commons", "无需 Key", "人物画像、古画、地图，支持中文检索"],
  ["The Met / AIC / Cleveland", "无需 Key", "文物、书画（CC0）"],
  ["Internet Archive", "无需 Key", "老纪录片/新闻片，配合 yt-dlp 截取"],
  ["Europeana", "需要 Key", "欧洲与世界史"],
  ["Pexels / Pixabay", "需要 Key", "现代空镜视频"],
  ["YouTube / B站 / 任意视频页", "cookies", "指定 URL + 起止时间，yt-dlp 截取"],
  ["Freesound", "需要 Key", "环境音效"],
];

const steps = [
  ["1", "稿子 → script.json", "AI 把稿子拆成段落、镜头、情绪；每个镜头用 anchor 绑定到稿子里的某个词"],
  ["2", "配音 + 时间轴", "自己录音 → whisper；或 edge-tts 一键合成；或导入剪映导出的 srt"],
  ["3", "检索并下载素材", "按站点优先级检索，记录授权，自动生成 CREDITS.md"],
  ["4", "逐字对齐 → 时间轴", "稿子每个字都有精确秒数 → 字幕、镜头切点、情绪配乐全部由此推出"],
  ["5", "浏览器试播核对", "preview.html：配音 + 画面 + 字幕同步播放，逐镜头检查对不对得上"],
  ["6", "你本机渲染", "hv render：断点续渲，音乐自动闪避，响度标准化"],
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <section className="mx-auto max-w-5xl px-6 pb-10 pt-16">
        <p className="text-sm tracking-widest text-amber-400">HISTORY VIDEO KIT</p>
        <h1 className="mt-3 text-4xl font-semibold leading-tight md:text-5xl">历史科普视频工作流工具包</h1>
        <p className="mt-5 max-w-2xl text-lg text-slate-300">
          稿子 → 自动找图找视频 → 与配音逐字对齐的画面与字幕时间轴 → 按情绪配乐 → 本机一键渲染。
          仓库已建好（私有），AI 助手读 <code className="rounded bg-slate-800 px-1.5 py-0.5 text-amber-300">AGENTS.md</code> 就知道怎么干活。
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl bg-amber-400 px-6 py-3 font-semibold text-slate-950 hover:bg-amber-300"
          >
            打开 GitHub 仓库
          </a>
          <a href="#checklist" className="rounded-xl border border-slate-700 px-6 py-3 text-slate-200 hover:border-slate-500">
            你需要做的清单 ↓
          </a>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 py-10">
        <h2 className="mb-6 text-2xl font-semibold">工作流</h2>
        <ol className="grid gap-4 md:grid-cols-2">
          {steps.map(([n, t, d]) => (
            <li key={n} className="flex gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber-400 font-bold text-slate-950">{n}</span>
              <div>
                <p className="font-medium">{t}</p>
                <p className="mt-1 text-sm text-slate-400">{d}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 text-sm leading-7 text-slate-300">
          <p className="mb-2 font-medium text-slate-100">为什么“画面对得上稿子”</p>
          稿子与配音文字拆成有效字符做 LCS 对齐，稿子里<b className="text-amber-300">每个字</b>都有起止秒数。
          字幕取首尾字时间；镜头的 <code className="text-amber-300">anchor</code>（稿子里的一个词）决定画面在这个词被念出时切入；
          配音与稿子有少量出入（数字读法、语气词）也能容忍，并给出匹配率。
        </div>
      </section>

      <section id="checklist" className="mx-auto max-w-5xl px-6 py-10">
        <h2 className="mb-2 text-2xl font-semibold">你需要做的事</h2>
        <p className="mb-6 text-sm text-slate-400">勾选进度保存在本浏览器。完整说明在工具包的 SETUP_CHECKLIST.md。</p>
        <Checklist groups={groups} />
      </section>

      <section className="mx-auto max-w-5xl px-6 py-10">
        <h2 className="mb-6 text-2xl font-semibold">密钥与 .env 填写表</h2>
        <div className="overflow-x-auto rounded-2xl border border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900 text-slate-400">
              <tr>
                <th className="px-4 py-3">变量</th>
                <th className="px-4 py-3">必要性</th>
                <th className="px-4 py-3">在哪里获取</th>
                <th className="px-4 py-3">用途</th>
              </tr>
            </thead>
            <tbody>
              {keys.map((r) => (
                <tr key={r[0]} className="border-t border-slate-800">
                  <td className="px-4 py-3 font-mono text-amber-300">{r[0]}</td>
                  <td className="px-4 py-3">{r[1]}</td>
                  <td className="px-4 py-3 text-slate-300">{r[2]}</td>
                  <td className="px-4 py-3 text-slate-400">{r[3]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-slate-500">.env 与 cookies.txt 已在 .gitignore 中，不要上传到 GitHub。</p>
      </section>

      <section className="mx-auto max-w-5xl px-6 py-10">
        <h2 className="mb-6 text-2xl font-semibold">已接入的素材来源</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {sources.map(([n, k, d]) => (
            <div key={n} className="flex items-start justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div>
                <p className="font-medium">{n}</p>
                <p className="text-sm text-slate-400">{d}</p>
              </div>
              <span className="shrink-0 rounded-full bg-slate-800 px-3 py-1 text-xs text-amber-300">{k}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 pb-20 pt-10">
        <h2 className="mb-4 text-2xl font-semibold">常用命令</h2>
        <pre className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900 p-5 text-sm leading-7 text-slate-300">
{`node bin/hv.mjs doctor --online      # 检查软件、密钥、音乐库
node bin/hv.mjs init <名>            # 新建项目
node bin/hv.mjs validate <名>        # 校验分镜
node bin/hv.mjs tts <名>             # 合成配音 + 时间轴（或 transcribe / cues）
node bin/hv.mjs build <名>           # 下载素材 → 时间轴 → 预览页
node bin/hv.mjs render <名> --draft  # 540p 样片
node bin/hv.mjs render <名>          # 正式渲染（可断点续渲）
node bin/hv.mjs search all "关键词"  # 手动查候选素材`}
        </pre>
      </section>
    </main>
  );
}
