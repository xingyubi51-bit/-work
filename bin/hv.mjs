#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { KIT_ROOT, loadEnv, getProject, die, log, writeJson } from '../src/util.mjs';

loadEnv();

const argv = process.argv.slice(2);
const cmd = argv.shift();
const flags = {};
const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    const k = a.slice(2);
    const nx = argv[i + 1];
    if (nx === undefined || nx.startsWith('--')) flags[k] = true; else { flags[k] = nx; i++; }
  } else pos.push(a);
}

const HELP = `
hv — 历史科普视频工具包

  流程（每个视频一个项目）：
  hv init <项目>                 创建 projects/<项目>/ 并放入 script.json 模板
  hv validate <项目>             校验稿子分镜 JSON（anchor、情绪、镜头密度）
  hv tts <项目> [--voice V] [--rate -5%]   用 edge-tts 合成配音并得到时间轴
  hv transcribe <项目> [--model small]    用自己的录音(narration.*)做语音识别得到时间轴
  hv cues <项目> <文件.srt|vtt|json>      导入已有字幕（剪映/Whisper 导出）作为时间轴
  hv fetch <项目> [--only 镜头id] [--refresh]   按分镜检索并下载图片/视频/环境音
  hv timeline <项目>             生成 timeline.json + subtitles.srt/.ass（画面⇄字幕⇄情绪配乐对齐）
  hv preview <项目>              生成 preview.html，浏览器里试播核对
  hv render <项目> [--draft] [--force]    本地 ffmpeg 渲染（--draft 为 540p 快速样片）
  hv build <项目>                fetch → timeline → preview 一步完成

  工具：
  hv search <站点|all> "关键词" [--type image|video|audio] [--n 8]   查看候选素材（站点：${'wikimedia met aic cleveland europeana pexels pixabay archive freesound'}）
  hv doctor [--online]           检查软件/密钥/音乐库是否就绪
`;

async function main() {
  switch (cmd) {
    case 'init': {
      const name = pos[0];
      if (!name) die('用法：hv init <项目名>');
      const dir = path.join(KIT_ROOT, 'projects', name);
      fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
      const sp = path.join(dir, 'script.json');
      if (!fs.existsSync(sp)) fs.copyFileSync(path.join(KIT_ROOT, 'templates', 'script.example.json'), sp);
      if (!fs.existsSync(path.join(dir, 'config.json'))) writeJson(path.join(dir, 'config.json'), {});
      log.ok(`已创建 projects/${name}/ —— 编辑 script.json 后运行：hv validate ${name}`);
      break;
    }
    case 'validate': {
      const { validateScript } = await import('../src/script.mjs');
      const r = validateScript(getProject(pos[0]));
      if (r.errors.length) process.exit(1);
      break;
    }
    case 'tts': { const { tts } = await import('../src/cues.mjs'); await tts(getProject(pos[0]), { voice: flags.voice, rate: flags.rate || '+0%' }); break; }
    case 'transcribe': { const { transcribe } = await import('../src/cues.mjs'); await transcribe(getProject(pos[0]), { model: flags.model || 'small' }); break; }
    case 'cues': { const { importCues } = await import('../src/cues.mjs'); if (!pos[1]) die('用法：hv cues <项目> <字幕文件>'); importCues(getProject(pos[0]), pos[1]); break; }
    case 'fetch': { const { fetchAssets } = await import('../src/fetch.mjs'); await fetchAssets(getProject(pos[0]), { only: flags.only, refresh: !!flags.refresh }); break; }
    case 'timeline': { const { buildTimeline } = await import('../src/timeline.mjs'); buildTimeline(getProject(pos[0])); break; }
    case 'preview': { const { buildPreview } = await import('../src/preview.mjs'); buildPreview(getProject(pos[0])); break; }
    case 'render': { const { render } = await import('../src/render.mjs'); await render(getProject(pos[0]), { draft: !!flags.draft, force: !!flags.force }); break; }
    case 'build': {
      const p = getProject(pos[0]);
      const { fetchAssets } = await import('../src/fetch.mjs');
      const { buildTimeline } = await import('../src/timeline.mjs');
      const { buildPreview } = await import('../src/preview.mjs');
      await fetchAssets(p, {});
      buildTimeline(p);
      buildPreview(p);
      break;
    }
    case 'search': {
      const { PROVIDERS } = await import('../src/providers.mjs');
      const [prov, ...rest] = pos;
      const query = rest.join(' ');
      if (!prov || !query) die('用法：hv search <站点|all> "关键词" [--type image|video|audio]');
      const type = flags.type || (prov === 'freesound' ? 'audio' : prov === 'archive' ? 'video' : 'image');
      const names = prov === 'all' ? Object.keys(PROVIDERS).filter((n) => PROVIDERS[n].types.includes(type)) : [prov];
      for (const n of names) {
        const p = PROVIDERS[n];
        if (!p) die(`未知站点 ${n}`);
        if (p.key && !process.env[p.key]) { log.warn(`${n}：未配置 ${p.key}`); continue; }
        try {
          const res = await p.search(query, { type, n: Number(flags.n) || 8 });
          console.log(`\n# ${n}（${res.length}）`);
          for (const c of res) console.log(`- [${c.id}] ${c.title}${c.width ? ` · ${c.width}x${c.height}` : ''}${c.duration ? ` · ${c.duration}s` : ''} · ${c.license}${c.author ? ' · ' + c.author : ''}\n    ${c.downloadUrl}${c.manual ? '  （需 yt-dlp + start/end）' : ''}`);
        } catch (e) { log.warn(`${n}：${e.message.split('\n')[0]}`); }
      }
      break;
    }
    case 'doctor': { const { doctor } = await import('../src/doctor.mjs'); await doctor({ online: !!flags.online }); break; }
    default: console.log(HELP);
  }
}

main().catch((e) => { console.error('\n✖ ' + (e.stack && process.env.HV_DEBUG ? e.stack : e.message)); process.exit(1); });
