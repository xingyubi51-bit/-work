// 本地渲染：timeline.json → mp4（需要 ffmpeg）
// 1) 每个镜头单独渲染成小片段（有缓存，中断后重跑只补缺的）
// 2) concat 拼接 → 3) 烧录 ASS 字幕 + 混音（旁白 + 情绪配乐自动闪避 + 环境音 + 响度标准化）
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { KIT_ROOT, readJson, loadConfig, run, hasCmd, die, log, rel } from './util.mjs';

const even = (n) => Math.max(2, Math.round(n / 2) * 2);
const q = (s) => `'${String(s).replace(/'/g, "'\\''")}'`;

function canvasGraph(fit, cw, ch) {
  // 输入 [0:v] → 输出 [c]（cw×ch）；contain = 完整显示 + 模糊背景填充
  if (fit === 'contain') {
    return `[0:v]split=2[a][b];[a]scale=${cw}:${ch}:force_original_aspect_ratio=increase,crop=${cw}:${ch},scale=iw/8:ih/8,boxblur=6:2,scale=${cw}:${ch},eq=brightness=-0.12[bg];` +
      `[b]scale=${cw}:${ch}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(main_w-overlay_w)/2:(main_h-overlay_h)/2[c]`;
  }
  return `[0:v]scale=${cw}:${ch}:force_original_aspect_ratio=increase,crop=${cw}:${ch}[c]`;
}

function zoompan(motion, frames, strength, W, H, fps) {
  const k = strength;
  const f = Math.max(1, frames);
  const cx = `x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
  let z;
  switch (motion) {
    case 'in': z = `z='1+${k}*on/${f}':${cx}`; break;
    case 'out': z = `z='${1 + k}-${k}*on/${f}':${cx}`; break;
    case 'pan-right': z = `z='${1 + k}':x='(iw-iw/zoom)*on/${f}':y='ih/2-(ih/zoom/2)'`; break;
    case 'pan-left': z = `z='${1 + k}':x='(iw-iw/zoom)*(1-on/${f})':y='ih/2-(ih/zoom/2)'`; break;
    default: return null;
  }
  return `zoompan=${z}:d=${f}:s=${W}x${H}:fps=${fps}`;
}

export async function render(project, { draft = false, force = false } = {}) {
  if (!hasCmd('ffmpeg')) die('未找到 ffmpeg（见 SETUP_CHECKLIST.md 安装）');
  const cfg = loadConfig(project);
  const tl = readJson(project.p('timeline.json'));
  const W = even(draft ? 960 : tl.width), H = even(draft ? 540 : tl.height), fps = draft ? 24 : tl.fps;
  const crf = draft ? 30 : cfg.video.crf, preset = draft ? 'ultrafast' : cfg.video.preset;
  const tmp = project.p(draft ? 'tmp_draft' : 'tmp');
  fs.mkdirSync(tmp, { recursive: true });
  fs.mkdirSync(project.p('out'), { recursive: true });
  const kb = cfg.visual.kenBurnsStrength;

  /* ---- 1. 镜头片段 ---- */
  const clips = [];
  const total = tl.visuals.length;
  for (let i = 0; i < total; i++) {
    const v = tl.visuals[i];
    const sf = Math.round(v.start * fps), ef = i === total - 1 ? Math.round(tl.duration * fps) : Math.round(tl.visuals[i + 1].start * fps);
    const frames = Math.max(1, ef - sf);
    const prevSegEmotion = i > 0 ? tl.visuals[i - 1].emotion : null;
    const fadeIn = v.firstInSegment && i > 0 && prevSegEmotion !== v.emotion && cfg.visual.fadeSeconds > 0 ? cfg.visual.fadeSeconds : 0;
    const key = crypto.createHash('md5').update(JSON.stringify([v.asset?.file, v.asset?.type, v.fit, v.motion, v.emotion, frames, W, H, fps, kb, fadeIn, cfg.emotions[v.emotion]?.grade])).digest('hex').slice(0, 8);
    const out = path.join(tmp, `clip_${String(i + 1).padStart(4, '0')}_${key}.mp4`);
    clips.push(out);
    if (!force && fs.existsSync(out) && fs.statSync(out).size > 1000) continue;

    const grade = cfg.emotions[v.emotion]?.grade;
    const tail = [];
    if (grade) tail.push(grade);
    if (fadeIn) tail.push(`fade=t=in:st=0:d=${fadeIn}`);
    tail.push('format=yuv420p', 'setsar=1');

    const args = ['-y', '-hide_banner', '-loglevel', 'error'];
    let graph;
    const a = v.asset;
    if (!a) {
      args.push('-f', 'lavfi', '-i', `color=c=0x15171c:s=${W}x${H}:r=${fps}`);
      graph = `[0:v]${tail.join(',')}[v]`;
    } else if (a.type === 'video') {
      args.push('-stream_loop', '-1', '-i', project.p('assets', a.file));
      graph = `${canvasGraph(v.fit, W, H)};[c]fps=${fps},${tail.join(',')}[v]`;
    } else {
      args.push('-loop', '1', '-framerate', String(fps), '-i', project.p('assets', a.file));
      const zp = zoompan(v.motion, frames, kb, W, H, fps);
      if (zp) graph = `${canvasGraph(v.fit, even(W * 1.5), even(H * 1.5))};[c]${zp},${tail.join(',')}[v]`;
      else graph = `${canvasGraph(v.fit, W, H)};[c]fps=${fps},${tail.join(',')}[v]`;
    }
    args.push('-filter_complex', graph, '-map', '[v]', '-an', '-frames:v', String(frames), '-r', String(fps),
      '-c:v', 'libx264', '-preset', draft ? 'ultrafast' : 'veryfast', '-crf', draft ? '30' : '14', '-pix_fmt', 'yuv420p', out);
    process.stdout.write(`\r[${i + 1}/${total}] ${v.id} ${v.motion}   `);
    try { await run('ffmpeg', args, { quiet: true }); }
    catch (e) { fs.rmSync(out, { force: true }); throw new Error(`镜头 ${v.id} 渲染失败：\n${e.message}`); }
  }
  console.log('\n片段完成，开始拼接…');

  /* ---- 2. 拼接 ---- */
  const list = path.join(tmp, 'list.txt');
  fs.writeFileSync(list, clips.map((c) => `file ${q(path.basename(c))}`).join('\n'));
  const concat = path.join(tmp, 'video_concat.mp4');
  await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', concat], { quiet: true });

  /* ---- 3. 字幕 + 音频 ---- */
  const D = tl.duration;
  const A = cfg.audio;
  const narr = tl.narration ? project.p(tl.narration) : null;
  if (!narr || !fs.existsSync(narr)) die('缺少旁白音频 narration.*（先 hv tts 或把你的录音放进项目目录）');

  const inputs = ['-i', concat, '-i', narr];
  const g = [];
  const extra = [];
  let idx = 2;
  for (const m of tl.music) {
    const dur = Math.max(1, m.end - m.start);
    const f = Math.min(A.musicFadeSeconds, dur / 3);
    const s0 = Math.max(0, m.start - f / 2), d0 = Math.min(D, m.end + f / 2) - s0;
    inputs.push('-stream_loop', '-1', '-i', path.join(KIT_ROOT, m.file));
    g.push(`[${idx}:a]atrim=0:${d0.toFixed(3)},asetpts=PTS-STARTPTS,aresample=48000,afade=t=in:st=0:d=${f.toFixed(2)},afade=t=out:st=${(d0 - f).toFixed(2)}:d=${f.toFixed(2)},volume=${m.volume ?? A.musicVolume},adelay=${Math.round(s0 * 1000)}|${Math.round(s0 * 1000)},apad=whole_dur=${D.toFixed(3)}[m${idx}]`);
    extra.push(`[m${idx}]`); idx++;
  }
  const bed = [];
  if (extra.length) {
    g.push(extra.length === 1 ? `${extra[0]}anull[mus]` : `${extra.join('')}amix=inputs=${extra.length}:duration=longest:dropout_transition=0,volume=${extra.length}[mus]`);
    bed.push('[mus]');
  }
  const amb = [];
  for (const a of tl.ambience) {
    const s0 = a.start, d0 = Math.min(D, a.end) - s0;
    inputs.push('-stream_loop', '-1', '-i', path.join(KIT_ROOT, a.file));
    g.push(`[${idx}:a]atrim=0:${d0.toFixed(3)},asetpts=PTS-STARTPTS,aresample=48000,afade=t=in:st=0:d=1,afade=t=out:st=${Math.max(0, d0 - 1).toFixed(2)}:d=1,volume=${a.volume ?? A.ambienceVolume},adelay=${Math.round(s0 * 1000)}|${Math.round(s0 * 1000)},apad=whole_dur=${D.toFixed(3)}[a${idx}]`);
    amb.push(`[a${idx}]`); idx++;
  }
  if (amb.length) g.push(`${amb.join('')}amix=inputs=${amb.length}:duration=longest:dropout_transition=0,volume=${amb.length}[amb]`);

  const voice = `[1:a]aresample=48000,volume=${A.voiceVolume},apad=whole_dur=${D.toFixed(3)}`;
  const tailA = A.loudnorm ? ',loudnorm=I=-16:TP=-1.5:LRA=11' : '';
  if (!extra.length && !amb.length) {
    g.push(`${voice}${tailA}[aout]`);
  } else {
    g.push(`${voice},asplit=2[vo][vsc]`);
    let under = '[amb]';
    if (extra.length) {
      const dk = A.ducking;
      g.push(`[mus][vsc]sidechaincompress=threshold=${dk.threshold}:ratio=${dk.ratio}:attack=${dk.attack}:release=${dk.release}[duck]`);
      under = '[duck]';
      if (amb.length) { g.push(`[duck][amb]amix=inputs=2:duration=longest:dropout_transition=0,volume=2[under]`); under = '[under]'; }
    } else g.push(`[vsc]anullsink`);
    g.push(`[vo]${under}amix=inputs=2:duration=longest:dropout_transition=0,volume=2${tailA}[aout]`);
  }
  // 字幕：cwd=KIT_ROOT + 相对路径，避开 Windows 盘符转义问题
  // 字体：只把真正的字体文件交给 libass。fonts/ 里的 README 之类会被当成字体加载并报错
  const srcFonts = path.join(KIT_ROOT, 'fonts');
  let fontsOpt = '';
  if (fs.existsSync(srcFonts)) {
    const fontFiles = fs.readdirSync(srcFonts).filter((f) => /\.(ttf|otf|ttc|woff2?)$/i.test(f));
    if (fontFiles.length) {
      const dir = project.p('tmp_fonts');
      fs.mkdirSync(dir, { recursive: true });
      for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f), { force: true });
      for (const f of fontFiles) fs.copyFileSync(path.join(srcFonts, f), path.join(dir, f));
      fontsOpt = `:fontsdir=${rel(dir)}`;
    } else {
      log.warn('fonts/ 里没有字体文件，中文字幕可能显示成方块（放一个思源黑体，见 fonts/README.md）');
    }
  }
  g.unshift(`[0:v]ass=${rel(project.p('subtitles.ass'))}${fontsOpt}[vout]`);

  const outFile = project.p('out', `${project.name}${draft ? '_draft' : ''}.mp4`);
  console.log('混音 + 字幕烧录 + 编码…');
  await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'warning', '-stats', ...inputs, '-filter_complex', g.join(';'), '-map', '[vout]', '-map', '[aout]',
    '-t', D.toFixed(3), '-c:v', 'libx264', '-preset', preset, '-crf', String(crf), '-pix_fmt', 'yuv420p', '-r', String(fps), '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', outFile], { cwd: KIT_ROOT });
  log.ok(`渲染完成：${rel(outFile)}`);
}
