import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const KIT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* ---------- 基础 ---------- */
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const pad = (n, l = 2) => String(n).padStart(l, '0');
export const log = {
  info: (...a) => console.log(...a),
  ok: (...a) => console.log('✔', ...a),
  warn: (...a) => console.warn('⚠', ...a),
  err: (...a) => console.error('✖', ...a),
};
export function die(msg) {
  console.error('✖ ' + msg);
  process.exit(1);
}

export function loadEnv() {
  const f = path.join(KIT_ROOT, '.env');
  if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue;
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    const v = m[2].replace(/^["']|["']$/g, '');
    if (v && !process.env[m[1]]) process.env[m[1]] = v;
  }
}

export const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
export function writeJson(f, o) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(o, null, 2));
}

export function deepMerge(a, b) {
  if (Array.isArray(b) || typeof b !== 'object' || b === null) return b;
  const out = { ...a };
  for (const k of Object.keys(b)) out[k] = k in a ? deepMerge(a[k], b[k]) : b[k];
  return out;
}

/* ---------- 项目 ---------- */
export function getProject(name) {
  if (!name) die('缺少项目名。用法：hv <命令> <项目名>');
  const dir = path.join(KIT_ROOT, 'projects', name);
  if (!fs.existsSync(dir)) die(`项目不存在：projects/${name}（先运行 hv init ${name}）`);
  return { name, dir, assets: path.join(dir, 'assets'), p: (...f) => path.join(dir, ...f) };
}

export function loadConfig(project) {
  let cfg = readJson(path.join(KIT_ROOT, 'hv.config.json'));
  const pc = project && path.join(project.dir, 'config.json');
  if (pc && fs.existsSync(pc)) cfg = deepMerge(cfg, readJson(pc));
  return cfg;
}

export const rel = (f) => path.relative(KIT_ROOT, f).split(path.sep).join('/');

/* ---------- 网络 ---------- */
export const UA = () => `HistoryVideoKit/1.0 (${process.env.CONTACT_EMAIL || 'contact-not-set'})`;
const mask = (u) => u.replace(/(key|token|wskey)=[^&]+/gi, '$1=***');

export async function fetchJson(url, { headers = {}, retries = 3, timeout = 15000 } = {}) {
  for (let i = 0; ; i++) {
    let res;
    try {
      res = await fetch(url, { headers: { 'User-Agent': UA(), ...headers }, signal: AbortSignal.timeout(timeout) });
    } catch (e) {
      const timedOut = e.name === 'TimeoutError' || /aborted|timeout/i.test(e.message);
      // 超时重试一次就够，反复等没有意义（多半是站点不可达）
      const maxRetry = timedOut ? 1 : retries;
      if (i < maxRetry) { await sleep(1000); continue; }
      throw new Error(`网络错误 ${mask(url)}：${timedOut ? `${timeout / 1000} 秒无响应（站点可能不可达，或需要代理）` : e.message}`);
    }
    if (res.ok) return res.json();
    if ((res.status === 429 || res.status >= 500) && i < retries) { await sleep(1500 * (i + 1)); continue; }
    if (res.status === 403) throw new Error(`HTTP 403 ${mask(url)}（站点拒绝了请求，通常是缺 User-Agent 联系方式或 IP 被限流）`);
    throw new Error(`HTTP ${res.status} ${mask(url)}`);
  }
}

const CT_EXT = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/tiff': '.tif',
  'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov',
  'audio/mpeg': '.mp3', 'audio/ogg': '.ogg', 'audio/wav': '.wav',
};

/** 下载到 destNoExt + 扩展名，返回最终路径 */
export async function download(url, destNoExt, { headers = {}, retries = 2, timeout = 90000 } = {}) {
  fs.mkdirSync(path.dirname(destNoExt), { recursive: true });
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA(), ...headers }, redirect: 'follow', signal: AbortSignal.timeout(timeout) });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const ct = (res.headers.get('content-type') || '').split(';')[0].trim();
      let ext = CT_EXT[ct];
      if (!ext) {
        const e = path.extname(new URL(url).pathname).toLowerCase();
        ext = /^\.(jpe?g|png|webp|gif|tiff?|mp4|webm|mov|mkv|ogv|mp3|ogg|wav|m4a)$/.test(e) ? e : '.jpg';
      }
      const dest = destNoExt + ext;
      await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(dest));
      return dest;
    } catch (e) {
      const timedOut = e.name === 'TimeoutError' || /aborted|timeout/i.test(e.message);
      if (timedOut) { fs.rmSync(destNoExt, { force: true }); throw new Error(`下载超时 ${mask(url)}：${timeout / 1000} 秒无响应（站点不可达）`); }
      if (i < retries) { await sleep(1500 * (i + 1)); continue; }
      throw new Error(`下载失败 ${mask(url)}：${e.message}`);
    }
  }
}

/* ---------- 子进程 ---------- */
export function run(cmd, args, { cwd, quiet = false } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit' });
    let out = '';
    p.stdout?.on('data', (d) => (out += d));
    p.stderr?.on('data', (d) => (out += d));
    p.on('error', (e) => reject(new Error(`无法运行 ${cmd}：${e.message}`)));
    p.on('close', (code) =>
      code === 0 ? resolve(out) : reject(new Error(`${cmd} 退出码 ${code}\n${out.slice(-2500)}`)),
    );
  });
}

export function hasCmd(cmd, args = ['-version']) {
  const r = spawnSync(cmd, args, { encoding: 'utf8' });
  return !r.error && r.status === 0;
}

export function cmdOutput(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8' });
  return r.error || r.status !== 0 ? null : (r.stdout || '') + (r.stderr || '');
}

export function probe(file) {
  try {
    const r = spawnSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], { encoding: 'utf8' });
    if (r.error || r.status !== 0) return null;
    const j = JSON.parse(r.stdout);
    const v = (j.streams || []).find((s) => s.codec_type === 'video');
    const d = parseFloat(j.format?.duration);
    return {
      width: v?.width, height: v?.height,
      duration: Number.isFinite(d) ? d : undefined,
      hasVideo: !!v, hasAudio: (j.streams || []).some((s) => s.codec_type === 'audio'),
    };
  } catch { return null; }
}

export const VIDEO_EXT = /\.(mp4|webm|mov|mkv|ogv|avi|m4v)$/i;
export const AUDIO_EXT = /\.(mp3|wav|m4a|flac|ogg|aac)$/i;
export const isVideoFile = (f) => VIDEO_EXT.test(f);

/* ---------- 时间 / 字幕文件 ---------- */
export function parseTime(s) {
  if (typeof s === 'number') return s;
  const m = String(s).trim().match(/^(?:(\d+):)?(\d+):(\d+(?:[.,]\d+)?)$/);
  if (m) return (+m[1] || 0) * 3600 + +m[2] * 60 + parseFloat(m[3].replace(',', '.'));
  const n = parseFloat(s);
  return Number.isNaN(n) ? NaN : n;
}

function hms(t) {
  const ms = Math.max(0, Math.round(t * 1000));
  return { h: Math.floor(ms / 3600000), m: Math.floor(ms / 60000) % 60, s: Math.floor(ms / 1000) % 60, ms: ms % 1000 };
}
export function fmtSrt(t) {
  const { h, m, s, ms } = hms(t);
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}
export function fmtAss(t) {
  const { h, m, s, ms } = hms(t);
  return `${h}:${pad(m)}:${pad(s)}.${pad(Math.floor(ms / 10))}`;
}
export function toSrt(items) {
  return items.map((c, i) => `${i + 1}\n${fmtSrt(c.start)} --> ${fmtSrt(c.end)}\n${c.text}\n`).join('\n');
}

/** 解析 SRT / VTT → [{start,end,text}] */
export function parseCueFile(text) {
  const cues = [];
  for (const block of text.replace(/\r/g, '').replace(/^\uFEFF/, '').split(/\n{2,}/)) {
    const lines = block.split('\n');
    const idx = lines.findIndex((l) => l.includes('-->'));
    if (idx < 0) continue;
    const [a, b] = lines[idx].split('-->');
    const start = parseTime(a.trim());
    const end = parseTime(b.trim().split(/\s/)[0]);
    const t = lines.slice(idx + 1).join('').replace(/<[^>]+>/g, '').trim();
    if (!Number.isNaN(start) && !Number.isNaN(end) && t) cues.push({ start, end, text: t });
  }
  return cues;
}

/** 取“有效字符”（字母/数字/汉字），做全角半角与大小写归一 */
export function normSig(text) {
  const out = [];
  const cps = Array.from(text);
  for (let i = 0; i < cps.length; i++) {
    const n = cps[i].normalize('NFKC').toLowerCase();
    if (n && /[\p{L}\p{N}]/u.test(n)) out.push({ ch: Array.from(n)[0], i });
  }
  return out;
}
