import fs from 'node:fs';
import path from 'node:path';
import { KIT_ROOT, loadConfig, cmdOutput, hasCmd, log, AUDIO_EXT } from './util.mjs';
import { KEYS, PROVIDERS } from './providers.mjs';

export async function doctor({ online = false } = {}) {
  const cfg = loadConfig();
  let bad = 0;
  const line = (ok, name, hint) => { console.log(`${ok ? '✔' : '✖'} ${name}${!ok && hint ? '  → ' + hint : ''}`); if (!ok) bad++; };

  console.log('\n— 软件 —');
  const major = Number(process.versions.node.split('.')[0]);
  line(major >= 18, `Node.js ${process.versions.node}`, '需要 Node 18+，https://nodejs.org');
  const ff = cmdOutput('ffmpeg', ['-version']);
  line(!!ff, `ffmpeg ${ff ? ff.split('\n')[0].slice(0, 40) : ''}`, 'Win: winget install ffmpeg / Mac: brew install ffmpeg / Linux: apt install ffmpeg');
  if (ff) {
    const filters = cmdOutput('ffmpeg', ['-hide_banner', '-filters']) || '';
    line(/\bass\b/.test(filters), 'ffmpeg 支持 ass 字幕滤镜 (libass)', '换一个带 libass 的 ffmpeg 构建（官方 full build / brew 版均可）');
    line(/sidechaincompress/.test(filters), 'ffmpeg 支持 sidechaincompress（配乐自动闪避）', '换新版 ffmpeg');
  }
  line(hasCmd('ffprobe'), 'ffprobe', '随 ffmpeg 一起安装');
  line(hasCmd('yt-dlp', ['--version']), 'yt-dlp（下载 YouTube/B站视频片段）', 'pip install -U yt-dlp  或  winget install yt-dlp');
  const edge = hasCmd('edge-tts', ['--version']) || hasCmd('python', ['-m', 'edge_tts', '--version']) || hasCmd('python3', ['-m', 'edge_tts', '--version']);
  line(edge, 'edge-tts（免费中文配音 + 时间轴）', 'pip install edge-tts');
  const wh = hasCmd('whisper-ctranslate2', ['--version']);
  console.log(`${wh ? '✔' : '○'} whisper-ctranslate2（仅当你用自己的录音时需要）${wh ? '' : '  → pip install whisper-ctranslate2'}`);

  console.log('\n— 密钥（.env）—');
  console.log(fs.existsSync(path.join(KIT_ROOT, '.env')) ? '✔ 已找到 .env' : '✖ 没有 .env  → 复制 .env.example 为 .env 再填写');
  for (const k of KEYS) {
    const has = !!process.env[k.env];
    const ok = has || k.level === '可选';
    console.log(`${has ? '✔' : k.level === '可选' ? '○' : '✖'} ${k.env.padEnd(20)} ${k.level}  ${k.purpose}${has ? '' : k.url ? '\n    申请：' + k.url : ''}`);
    if (!ok) bad++;
  }
  const cookies = process.env.YTDLP_COOKIES_FILE || process.env.YTDLP_COOKIES_FROM_BROWSER;
  console.log(`${cookies ? '✔' : '○'} yt-dlp 登录态（B站高清/YouTube 被风控时需要）${cookies ? '' : '  → 见 .env 中 YTDLP_COOKIES_*'}`);

  console.log('\n— 音乐库 library/music —');
  if (cfg.audio.musicEnabled === false) {
    console.log('○ 配乐已关闭（hv.config.json → audio.musicEnabled = false），此检查跳过');
  } else {
    for (const [e, v] of Object.entries(cfg.emotions)) {
      const d = path.join(KIT_ROOT, 'library', 'music', e);
      const n = fs.existsSync(d) ? fs.readdirSync(d).filter((f) => AUDIO_EXT.test(f)).length : 0;
      console.log(`${n >= 2 ? '✔' : n ? '○' : '✖'} ${e.padEnd(8)} ${v.zh}  ${n} 首${n < 2 ? '（建议每种情绪至少 3 首，避免重复）' : ''}`);
      if (!n && e === 'calm') bad++;
    }
  }

  if (online) {
    console.log('\n— 在线连通性测试 —');
    for (const [name, p] of Object.entries(PROVIDERS)) {
      if (p.key && !process.env[p.key]) { console.log(`○ ${name}：未配置 ${p.key}，跳过`); continue; }
      try {
        const type = p.types.includes('image') ? 'image' : p.types[0];
        const r = await p.search('castle', { type, n: 2 });
        console.log(`${r.length ? '✔' : '○'} ${name}：返回 ${r.length} 条`);
      } catch (e) { console.log(`✖ ${name}：${e.message.split('\n')[0]}`); bad++; }
    }
  }

  console.log(bad ? `\n还有 ${bad} 项需要处理（✖）。详见 SETUP_CHECKLIST.md` : '\n全部就绪 ✔');
  if (!online) log.info('提示：hv doctor --online 可实际测试各站点 Key 是否有效');
}
