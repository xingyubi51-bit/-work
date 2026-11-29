// 核心：把 稿子(script.json) + 配音时间(cues.json) + 已下载素材(assets.lock.json)
// 对齐成 timeline.json / subtitles.srt / subtitles.ass
//
// 对齐原理：稿子与 cues 都拆成“有效字符”序列，做带状 LCS 对齐 →
// 稿子里每个字都得到精确的 [开始,结束] 秒 → 字幕、镜头 anchor、段落切点全部由此推出。
import fs from 'node:fs';
import path from 'node:path';
import { KIT_ROOT, loadConfig, writeJson, normSig, toSrt, fmtAss, log, AUDIO_EXT } from './util.mjs';
import { loadScript } from './script.mjs';
import { readCues, narrationDuration, findNarration } from './cues.mjs';
import { readLock } from './fetch.mjs';

/** 带状 LCS：返回 mj[i] = 与 A[i] 匹配的 B 下标，未匹配为 -1 */
function align(A, B) {
  const n = A.length, m = B.length;
  const mj = new Int32Array(n).fill(-1);
  if (!n || !m) return mj;
  const w = Math.max(250, Math.abs(n - m) + 120);
  const W = 2 * w + 1;
  const center = (i) => Math.round((i * m) / n);
  const lo = (i) => Math.max(0, center(i) - w);
  const hi = (i) => Math.min(m, center(i) + w);
  const rows = new Array(n + 1);
  const los = new Int32Array(n + 1);
  const get = (i, j) => {
    if (i < 0 || j < 0) return 0;
    const l = los[i];
    return j < l || j >= l + W ? 0 : rows[i][j - l];
  };
  for (let i = 0; i <= n; i++) {
    los[i] = lo(i);
    rows[i] = new Uint16Array(W);
    if (i === 0) continue;
    for (let j = Math.max(1, lo(i)); j <= hi(i); j++) {
      let v = A[i - 1] === B[j - 1] ? get(i - 1, j - 1) + 1 : 0;
      const up = get(i - 1, j);
      const left = j - 1 >= los[i] ? rows[i][j - 1 - los[i]] : 0;
      if (up > v) v = up;
      if (left > v) v = left;
      rows[i][j - los[i]] = v;
    }
  }
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (A[i - 1] === B[j - 1] && get(i, j) === get(i - 1, j - 1) + 1) { mj[i - 1] = j - 1; i--; j--; }
    else if (get(i - 1, j) >= get(i, j - 1)) i--;
    else j--;
  }
  return mj;
}

function listMusic(emotion) {
  const d = path.join(KIT_ROOT, 'library', 'music', emotion);
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter((f) => AUDIO_EXT.test(f)).sort().map((f) => `library/music/${emotion}/${f}`);
}

function toAss(lines, cfg) {
  const s = cfg.subtitle, v = cfg.video;
  const head = [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${v.width}`, `PlayResY: ${v.height}`, 'WrapStyle: 2', 'ScaledBorderAndShadow: yes', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,${s.font},${s.fontSize},${s.primaryColor},&H000000FF,${s.outlineColor},&H64000000,-1,0,0,0,100,100,1,0,1,${s.outline},1,2,60,60,${s.marginV},1`,
    '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
  return head.concat(lines.map((l) => `Dialogue: 0,${fmtAss(l.start)},${fmtAss(l.end)},Default,,0,0,0,,${l.text.replace(/\n/g, '\\N')}`)).join('\n') + '\n';
}

export function buildTimeline(project) {
  const cfg = loadConfig(project);
  const script = loadScript(project);
  const cues = readCues(project);
  const lock = readLock(project);
  const warnings = [];
  const warn = (m) => { warnings.push(m); log.warn(m); };

  /* 1. 有效字符序列 */
  const A = [];
  const segs = script.segments.map((seg) => {
    const cps = Array.from(seg.text);
    const sig = normSig(seg.text);
    const isSig = new Set(sig.map((x) => x.i));
    const sigBefore = new Int32Array(cps.length + 1);
    let k = 0;
    for (let i = 0; i < cps.length; i++) { sigBefore[i] = k; if (isSig.has(i)) k++; }
    sigBefore[cps.length] = k;
    const info = { seg, cps, sigBefore, sigStart: A.length, count: sig.length };
    for (const x of sig) A.push(x.ch);
    return info;
  });

  const B = [], Bt = [];
  for (const c of cues) {
    const sig = normSig(c.text);
    const d = (c.end - c.start) / Math.max(1, sig.length);
    sig.forEach((x, k) => { B.push(x.ch); Bt.push([c.start + k * d, c.start + (k + 1) * d]); });
  }

  /* 2. 对齐，得到稿子每个字的时间 */
  const mj = align(A, B);
  const n = A.length;
  const tS = new Float64Array(n), tE = new Float64Array(n);
  let matched = 0;
  for (let i = 0; i < n; i++) if (mj[i] >= 0) { tS[i] = Bt[mj[i]][0]; tE[i] = Bt[mj[i]][1]; matched++; }
  for (let i = 0; i < n;) {
    if (mj[i] >= 0) { i++; continue; }
    let k = i;
    while (k < n && mj[k] < 0) k++;
    const t0 = i > 0 ? tE[i - 1] : Bt[0][0];
    const t1 = k < n ? tS[k] : Bt[Bt.length - 1][1];
    const cnt = k - i;
    for (let q = 0; q < cnt; q++) { tS[i + q] = t0 + ((t1 - t0) * q) / cnt; tE[i + q] = t0 + ((t1 - t0) * (q + 1)) / cnt; }
    i = k;
  }
  const matchRatio = n ? matched / n : 0;
  if (matchRatio < 0.8) warn(`稿子与配音文字匹配率仅 ${(matchRatio * 100).toFixed(0)}%：配音/字幕文件与 script.json 差异较大，时间轴可能有偏差。`);

  /* 3. 段落切点（取两段之间停顿的中点），画面无缝覆盖整条时间线 */
  const duration = narrationDuration(project, cues);
  const cut = [0];
  for (let s = 1; s < segs.length; s++) {
    const prev = segs[s - 1], cur = segs[s];
    const v = prev.count && cur.count ? (tE[prev.sigStart + prev.count - 1] + tS[cur.sigStart]) / 2 : cur.count ? tS[cur.sigStart] : cut[s - 1];
    cut.push(Math.max(v, cut[s - 1]));
  }
  cut.push(Math.max(duration, cut[cut.length - 1]));

  /* 4. 镜头 → 视觉轨 */
  const V = cfg.visual;
  const visuals = [];
  let imgCount = 0;
  segs.forEach((si, s) => {
    const { seg, cps, sigBefore, sigStart, count } = si;
    const shots = seg.shots;
    if (!shots.length) { warn(`段落 ${seg.id} 没有镜头`); return; }
    const p = new Array(shots.length + 1).fill(null);
    const cpPos = new Array(shots.length).fill(null);
    p[0] = 0; cpPos[0] = 0; p[shots.length] = count;
    let from = 0;
    shots.forEach((sh, k) => {
      if (k === 0 || !sh.anchor) return;
      const idx = seg.text.indexOf(sh.anchor, from);
      if (idx < 0) { warn(`镜头 ${sh.id}：anchor "${sh.anchor}" 找不到，改为平均分配`); return; }
      from = idx;
      const cp = Array.from(seg.text.slice(0, idx)).length;
      cpPos[k] = cp;
      p[k] = sigBefore[cp];
    });
    for (let k = 1; k < shots.length; k++) {
      if (p[k] != null) continue;
      let a = k - 1; while (p[a] == null) a--;
      let b = k + 1; while (p[b] == null) b++;
      p[k] = p[a] + ((p[b] - p[a]) * (k - a)) / (b - a);
    }
    for (let k = 1; k < shots.length; k++) {
      p[k] = Math.max(p[k], p[k - 1]);
      if (cpPos[k] == null) cpPos[k] = Math.round((p[k] / Math.max(1, count)) * cps.length);
    }
    const timeAt = (x, k) => {
      if (k === 0 || x <= 0) return cut[s];
      if (x >= count) return cut[s + 1];
      return Math.min(cut[s + 1], Math.max(cut[s], tS[sigStart + Math.floor(x)] - V.leadSeconds));
    };
    shots.forEach((sh, k) => {
      const start = timeAt(p[k], k);
      const end = k + 1 < shots.length ? timeAt(p[k + 1], k + 1) : cut[s + 1];
      const rec = lock.shots?.[sh.id];
      let asset = null;
      if (rec) asset = { ...rec };
      else warn(`镜头 ${sh.id} 还没有素材（先 hv fetch，或检查 queries）`);
      const dur = end - start;
      if (dur < V.minShotSeconds) warn(`镜头 ${sh.id} 只有 ${dur.toFixed(1)}s，过短（可合并或去掉 anchor）`);
      if (sh.type === 'image' && dur > V.maxImageSeconds + 2) warn(`镜头 ${sh.id} 静态图持续 ${dur.toFixed(1)}s，偏长，建议在“${seg.text.slice(0, 12)}…”这一段增加镜头`);
      if (asset?.type === 'video' && asset.duration && asset.duration + 0.2 < dur) warn(`镜头 ${sh.id} 视频素材 ${asset.duration.toFixed(1)}s < 所需 ${dur.toFixed(1)}s，渲染时将循环`);
      let fit = sh.fit;
      if (!fit) {
        const r = asset?.width && asset?.height ? asset.width / asset.height : 1.78;
        fit = asset?.type !== 'video' && (r < 1.45 || r > 2.4) ? 'contain' : 'cover';
      }
      const isImg = (asset?.type || sh.type) === 'image';
      const motion = sh.motion || (isImg && V.kenBurns ? V.motions[imgCount++ % V.motions.length] : 'none');
      visuals.push({
        id: sh.id, segmentId: seg.id, emotion: seg.emotion || 'calm', firstInSegment: k === 0,
        start: +start.toFixed(3), end: +end.toFixed(3), text: cps.slice(cpPos[k], k + 1 < shots.length ? cpPos[k + 1] : cps.length).join(''),
        fit, motion, asset,
      });
    });
  });

  /* 5. 字幕：按标点切句，超长按字数均分，时间来自逐字对齐 */
  const max = cfg.subtitle.maxCharsPerLine;
  const subs = [];
  for (const si of segs) {
    const { cps, sigBefore, sigStart } = si;
    const sigN = (l) => sigBefore[l.b] - sigBefore[l.a];
    const clauses = [];
    let st = 0;
    for (let i = 0; i < cps.length; i++) {
      if (/[，。！？；：、…—\n]/.test(cps[i]) || i === cps.length - 1) { clauses.push({ a: st, b: i + 1, hard: /[。！？…\n]/.test(cps[i]) }); st = i + 1; }
    }
    const lines = [];
    for (const cl of clauses) {
      const sn = sigN(cl);
      if (sn === 0) { if (lines.length) lines[lines.length - 1].b = cl.b; continue; }
      const parts = Math.ceil(sn / max);
      if (parts === 1) { lines.push({ ...cl }); continue; }
      const per = Math.ceil(sn / parts);
      let a = cl.a;
      for (let q = 1; q <= parts; q++) {
        let b;
        if (q === parts) b = cl.b;
        else { const target = sigBefore[cl.a] + per * q; b = a; while (b < cl.b && sigBefore[b] < target) b++; }
        lines.push({ a, b, hard: q === parts ? cl.hard : false });
        a = b;
      }
    }
    const merged = [];
    for (const ln of lines) {
      const last = merged[merged.length - 1];
      if (last && !last.hard && sigN(last) + sigN(ln) <= max) { last.b = ln.b; last.hard = ln.hard; }
      else merged.push({ ...ln });
    }
    for (const ln of merged) {
      const first = sigStart + sigBefore[ln.a], last = sigStart + sigBefore[ln.b] - 1;
      if (last < first) continue;
      let text = cps.slice(ln.a, ln.b).join('');
      text = cfg.subtitle.stripPunctuation ? text.replace(/[，、；：]/g, ' ').replace(/[。！？…—\n]/g, '').replace(/\s+/g, ' ').trim() : text.trim();
      if (text) subs.push({ start: tS[first], end: tE[last], text });
    }
  }
  subs.sort((x, y) => x.start - y.start);
  subs.forEach((l, i) => {
    const nx = subs[i + 1];
    if (nx) { l.end = nx.start - l.end < 0.6 ? nx.start - 0.03 : l.end + 0.3; l.end = Math.max(l.end, Math.min(l.start + 0.7, nx.start - 0.03)); }
    else l.end += 0.4;
    l.start = +l.start.toFixed(3); l.end = +Math.max(l.end, l.start + 0.3).toFixed(3);
  });

  /* 6. 情绪配乐：同情绪相邻段落合并成一个音乐块，太短的并入前一块 */
  const blocks = [];
  segs.forEach(({ seg }, s) => {
    const emotion = seg.emotion || 'calm';
    const last = blocks[blocks.length - 1];
    const d = cut[s + 1] - cut[s];
    if (last && (last.emotion === emotion || (cut[s + 1] - cut[s]) < 8)) last.end = cut[s + 1];
    else blocks.push({ emotion, start: cut[s], end: cut[s + 1] });
    void d;
  });
  const usage = {}, missing = new Set();
  let lastFile = null;
  const music = [];
  // hv.config.json → audio.musicEnabled：关掉后不挂配乐、也不提示缺曲子
  if (cfg.audio.musicEnabled !== false) {
    for (const b of blocks) {
      let pool = listMusic(b.emotion);
      if (!pool.length) pool = listMusic('calm');
      if (!pool.length) { missing.add(b.emotion); continue; }
      pool = pool.slice().sort((x, y) => (usage[x] || 0) - (usage[y] || 0));
      const file = pool.find((f) => f !== lastFile) || pool[0];
      usage[file] = (usage[file] || 0) + 1; lastFile = file;
      music.push({ emotion: b.emotion, file, start: +b.start.toFixed(3), end: +b.end.toFixed(3), volume: cfg.audio.musicVolume });
    }
    if (missing.size) warn(`音乐库缺少情绪「${[...missing].join('、')}」的曲子（放进 library/music/<情绪>/），这些段落将没有配乐`);
  }

  const ambience = [];
  segs.forEach(({ seg }, s) => {
    const a = lock.ambience?.[seg.id];
    if (a) ambience.push({ segmentId: seg.id, file: `projects/${project.name}/assets/${a.file}`, start: +cut[s].toFixed(3), end: +cut[s + 1].toFixed(3), volume: a.volume ?? cfg.audio.ambienceVolume, title: a.title });
  });

  const narr = findNarration(project);
  const timeline = {
    version: 1, title: script.title || project.name, duration: +cut[cut.length - 1].toFixed(3),
    fps: cfg.video.fps, width: cfg.video.width, height: cfg.video.height,
    narration: narr ? path.basename(narr) : null,
    matchRatio: +matchRatio.toFixed(3),
    segments: segs.map(({ seg }, s) => ({ id: seg.id, emotion: seg.emotion || 'calm', start: +cut[s].toFixed(3), end: +cut[s + 1].toFixed(3), text: seg.text })),
    visuals, subtitles: subs, music, ambience, warnings,
  };
  writeJson(project.p('timeline.json'), timeline);
  fs.writeFileSync(project.p('subtitles.srt'), toSrt(subs));
  fs.writeFileSync(project.p('subtitles.ass'), toAss(subs, cfg));

  const musicNote = cfg.audio.musicEnabled === false ? '配乐已关闭' : `${music.length} 段配乐`;
  log.ok(`timeline.json：${visuals.length} 个镜头、${subs.length} 条字幕、${musicNote}，总长 ${timeline.duration.toFixed(1)}s，对齐匹配率 ${(matchRatio * 100).toFixed(0)}%`);
  if (!narr) log.warn('项目目录没有 narration.* 音频，渲染前请放入配音文件');
  return timeline;
}
