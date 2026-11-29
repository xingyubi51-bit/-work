import fs from 'node:fs';
import path from 'node:path';
import { KIT_ROOT, readJson, writeJson, loadConfig, log, download, run, hasCmd, probe, isVideoFile, parseTime } from './util.mjs';
import { PROVIDERS } from './providers.mjs';
import { loadScript } from './script.mjs';

const lockPath = (project) => project.p('assets.lock.json');
export function readLock(project) {
  return fs.existsSync(lockPath(project)) ? readJson(lockPath(project)) : { shots: {}, ambience: {}, used: [] };
}

function cleanPrefix(dir, prefix) {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) if (f.startsWith(prefix + '.')) fs.rmSync(path.join(dir, f), { force: true });
}
function findFile(dir, prefix) {
  return fs.readdirSync(dir).find((f) => f.startsWith(prefix + '.') && !/\.(part|ytdl|tmp)$/.test(f));
}

function describe(file, meta) {
  const info = probe(file) || {};
  const video = isVideoFile(file);
  return {
    file: path.basename(file), type: video ? 'video' : 'image',
    width: info.width || meta.width, height: info.height || meta.height,
    duration: video ? info.duration || meta.duration : undefined, ...meta,
  };
}

async function ytdlp(source, outBase, cfg) {
  // 按域名拦截（默认挡掉 YouTube / B站：没 cookies 必然被风控，版权也说不清）
  const blocked = cfg?.source?.blockedHosts || [];
  let host = '';
  try { host = new URL(source.url).hostname.replace(/^www\./, '').toLowerCase(); } catch { /* 非法 URL 交给 yt-dlp 报错 */ }
  const hit = blocked.find((b) => host === b || host.endsWith('.' + b));
  if (hit) throw new Error(`「${hit}」的片段下载已关闭。${cfg?.source?.blockedNote || ''}`);

  if (!hasCmd('yt-dlp', ['--version'])) throw new Error('未安装 yt-dlp（见 SETUP_CHECKLIST.md）');
  const args = ['--no-playlist', '-f', 'bv*[height<=1080]+ba/b[height<=1080]/bv*+ba/b', '--merge-output-format', 'mp4', '-o', `${outBase}.%(ext)s`];
  if (source.start != null && source.end != null) {
    const s = parseTime(source.start), e = parseTime(source.end);
    args.push('--download-sections', `*${s}-${e}`, '--force-keyframes-at-cuts');
  }
  if (process.env.YTDLP_COOKIES_FILE) args.push('--cookies', path.resolve(KIT_ROOT, process.env.YTDLP_COOKIES_FILE));
  else if (process.env.YTDLP_COOKIES_FROM_BROWSER) args.push('--cookies-from-browser', process.env.YTDLP_COOKIES_FROM_BROWSER);
  if (process.env.YTDLP_PROXY) args.push('--proxy', process.env.YTDLP_PROXY);
  args.push(source.url);
  await run('yt-dlp', args);
}

function passes(c, type) {
  if (c.manual) return false;
  if (type === 'image') return !c.width || c.width >= 1100;
  if (type === 'video') return !c.height || c.height >= 720;
  return true;
}

async function resolveShot(shot, project, cfg, lock, warnedKeys, state) {
  fs.mkdirSync(project.assets, { recursive: true });
  const base = path.join(project.assets, shot.id);
  cleanPrefix(project.assets, shot.id);

  // 1) 本地文件（你自己放进 assets/ 的）
  if (shot.file) {
    const f = path.join(project.assets, shot.file);
    if (!fs.existsSync(f)) throw new Error(`本地文件不存在：assets/${shot.file}`);
    return describe(f, { provider: 'local', title: shot.file, license: '自备素材' });
  }

  // 2) 指定来源：视频走 yt-dlp（含 B 站/YouTube/Archive），图片走直链
  if (shot.source) {
    const s = shot.source;
    if (shot.type === 'video') {
      await ytdlp(s, base, cfg);
      const f = findFile(project.assets, shot.id);
      if (!f) throw new Error('yt-dlp 没有产出文件');
      return describe(path.join(project.assets, f), { provider: 'yt-dlp', title: s.title || s.url, author: s.author || '', license: s.license || '请自行确认版权', pageUrl: s.url });
    }
    const f = await download(s.url, base);
    return describe(f, { provider: 'direct', title: s.title || s.url, author: s.author || '', license: s.license || '请自行确认版权', pageUrl: s.pageUrl || s.url });
  }

  // 3) 关键词检索（按 providers 顺序，museum 优先）
  const type = shot.type;
  const list = shot.providers || cfg.providers[type] || [];
  const cands = [];
  for (const pn of list) {
    const p = PROVIDERS[pn];
    if (!p || !p.types.includes(type)) continue;
    if (state.dead.has(pn)) continue;
    if (p.key && !process.env[p.key]) {
      if (!warnedKeys.has(p.key)) { warnedKeys.add(p.key); log.warn(`跳过 ${pn}：未配置 ${p.key}`); }
      continue;
    }
    const queries = [...(shot.queries || []), ...(p.acceptsZh ? shot.zh || [] : [])];
    for (const q of queries) {
      try {
        const res = (await p.search(q, { type, n: 8 })).filter((c) => passes(c, type) && !lock.used.includes(`${c.provider}:${c.id}`));
        cands.push(...res.slice(0, 3).map((c) => ({ ...c, query: q })));
      } catch (e) {
        log.warn(`${pn} 检索 "${q}" 失败：${e.message.split('\n')[0]}`);
        const n = (state.fails.get(pn) || 0) + 1;
        state.fails.set(pn, n);
        if (n >= 2) { state.dead.add(pn); log.warn(`${pn} 连续失败，本次运行跳过该站点（检查网络或代理后重跑）`); }
        break;
      }
    }
    if (cands.length) break; // 当前优先级的站点已有结果，不再降级
  }
  lock.candidates ||= {};
  lock.candidates[shot.id] = cands.slice(0, 8);

  for (const c of cands) {
    try {
      const f = await download(c.downloadUrl, base);
      lock.used.push(`${c.provider}:${c.id}`);
      return describe(f, { provider: c.provider, id: c.id, title: c.title, author: c.author, license: c.license, pageUrl: c.pageUrl, query: c.query, width: c.width, height: c.height, duration: c.duration });
    } catch (e) { log.warn(`候选下载失败，换下一个：${e.message.split('\n')[0]}`); }
  }
  throw new Error('没有找到合适素材（换 queries / 加 zh / 指定 source）');
}

async function resolveAmbience(seg, project, lock, warnedKeys) {
  const a = typeof seg.ambience === 'string' ? { query: seg.ambience } : seg.ambience;
  if (!process.env.FREESOUND_API_KEY) {
    if (!warnedKeys.has('FS')) { warnedKeys.add('FS'); log.warn('跳过环境音：未配置 FREESOUND_API_KEY'); }
    return null;
  }
  const res = await PROVIDERS.freesound.search(a.query, { n: 5 });
  const c = res.find((r) => !lock.used.includes(`freesound:${r.id}`)) || res[0];
  if (!c) throw new Error(`Freesound 没有结果：${a.query}`);
  const f = await download(c.downloadUrl, path.join(project.assets, `amb_${seg.id}`));
  lock.used.push(`freesound:${c.id}`);
  return { file: path.basename(f), provider: 'freesound', title: c.title, author: c.author, license: c.license, pageUrl: c.pageUrl, volume: a.volume };
}

export async function fetchAssets(project, { only, refresh = false } = {}) {
  const cfg = loadConfig(project);
  const script = loadScript(project);
  const lock = readLock(project);
  lock.shots ||= {}; lock.ambience ||= {}; lock.used ||= [];
  const warnedKeys = new Set();
  const state = { dead: new Set(), fails: new Map() };
  let done = 0, skipped = 0, failed = 0;

  for (const seg of script.segments) {
    for (const shot of seg.shots) {
      if (only && only !== shot.id) continue;
      const have = lock.shots[shot.id];
      if (!refresh && !only && have && fs.existsSync(path.join(project.assets, have.file))) { skipped++; continue; }
      process.stdout.write(`↓ ${shot.id} [${shot.type}] ${shot.queries?.[0] || shot.source?.url || shot.file} … `);
      try {
        lock.shots[shot.id] = await resolveShot(shot, project, cfg, lock, warnedKeys, state);
        const r = lock.shots[shot.id];
        console.log(`${r.provider} · ${String(r.title).slice(0, 50)}`);
        done++;
      } catch (e) {
        console.log('失败');
        log.warn(`${shot.id}：${e.message.split('\n')[0]}`);
        failed++;
      }
      writeJson(lockPath(project), lock);
    }
    if (seg.ambience && (!only) && (refresh || !lock.ambience[seg.id])) {
      try { const a = await resolveAmbience(seg, project, lock, warnedKeys); if (a) { lock.ambience[seg.id] = a; log.info(`♪ 环境音 ${seg.id}：${a.title}`); } }
      catch (e) { log.warn(`环境音 ${seg.id}：${e.message.split('\n')[0]}`); }
      writeJson(lockPath(project), lock);
    }
  }

  writeJson(lockPath(project), lock);
  writeCredits(project, lock);
  log.info(`\n完成：新下载 ${done}，已有 ${skipped}，失败 ${failed}。候选清单在 assets.lock.json 的 candidates 字段。`);
  if (failed) log.warn('失败的镜头请改 script.json 后再次运行 hv fetch（只会重试缺失的）。');
}

export function writeCredits(project, lock) {
  const lines = ['# 素材来源与授权（发布视频时请在简介中按需署名）', ''];
  const rows = [...Object.entries(lock.shots).map(([id, r]) => [id, r]), ...Object.entries(lock.ambience).map(([id, r]) => ['amb_' + id, r])];
  for (const [id, r] of rows) {
    if (r.provider === 'local') continue;
    lines.push(`- **${id}** · ${r.provider} · ${r.title || ''}${r.author ? ' · ' + r.author : ''} · ${r.license || ''}${r.pageUrl ? ' · ' + r.pageUrl : ''}`);
  }
  fs.writeFileSync(project.p('CREDITS.md'), lines.join('\n') + '\n');
}
