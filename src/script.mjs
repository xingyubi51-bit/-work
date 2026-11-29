import { readJson, loadConfig, pad, log } from './util.mjs';
import { PROVIDERS } from './providers.mjs';

/** 读取 script.json 并补全 id / type */
export function loadScript(project) {
  const s = readJson(project.p('script.json'));
  s.segments ||= [];
  s.segments.forEach((seg, i) => {
    seg.id ||= `s${pad(i + 1)}`;
    seg.shots ||= [];
    seg.shots.forEach((sh, j) => {
      sh.id ||= seg.id + String.fromCharCode(97 + (j % 26));
      sh.type ||= sh.source?.type || 'image';
    });
  });
  return s;
}

const CHARS_PER_SEC = 4.6; // 普通话旁白约 4~5 字/秒，仅用于预估

/** 校验稿子 JSON，返回 {errors, warnings}；会打印结果 */
export function validateScript(project) {
  const cfg = loadConfig(project);
  const errors = [], warnings = [];
  let script;
  try { script = loadScript(project); } catch (e) { log.err('script.json 读取失败：' + e.message); return { errors: [e.message], warnings }; }

  if (!script.segments.length) errors.push('segments 为空');
  const ids = new Set();
  let totalChars = 0, totalShots = 0;

  for (const seg of script.segments) {
    const where = `段落 ${seg.id}`;
    if (!seg.text?.trim()) { errors.push(`${where}：缺少 text`); continue; }
    totalChars += seg.text.replace(/[\s，。！？；：、“”‘’《》（）…—]/g, '').length;
    if (!seg.emotion) warnings.push(`${where}：没有 emotion，将按 calm 处理`);
    else if (!cfg.emotions[seg.emotion]) errors.push(`${where}：未知 emotion "${seg.emotion}"（可用：${Object.keys(cfg.emotions).join(', ')}）`);
    if (!seg.shots.length) errors.push(`${where}：没有 shots，必须至少 1 个镜头`);

    let from = 0;
    const sigLen = seg.text.replace(/[\s，。！？；：、“”‘’《》（）…—]/g, '').length;
    seg.shots.forEach((sh, k) => {
      totalShots++;
      const w = `镜头 ${sh.id}`;
      if (ids.has(sh.id)) errors.push(`${w}：id 重复`);
      ids.add(sh.id);
      if (!['image', 'video'].includes(sh.type)) errors.push(`${w}：type 必须是 image 或 video`);
      if (!sh.file && !sh.source && !(sh.queries?.length)) errors.push(`${w}：需要 queries / source / file 三者之一`);
      if (sh.source && !sh.source.url) errors.push(`${w}：source 需要 url`);
      if (sh.source?.type === 'video' && !sh.source.full && (sh.source.start == null || sh.source.end == null)) errors.push(`${w}：视频 source 必须给 start/end（否则会下整条视频）`);
      for (const p of sh.providers || []) if (!PROVIDERS[p]) errors.push(`${w}：未知 provider "${p}"`);
      if (sh.anchor) {
        const idx = seg.text.indexOf(sh.anchor, from);
        if (idx < 0) errors.push(`${w}：anchor "${sh.anchor}" 在本段文字中找不到（或顺序早于上一个镜头）`);
        else from = idx;
      } else if (k > 0) warnings.push(`${w}：没有 anchor，将平均分配时间（强烈建议写 anchor 让画面对上稿子）`);
    });

    const est = sigLen / CHARS_PER_SEC;
    const per = est / Math.max(1, seg.shots.length);
    if (per > cfg.visual.maxImageSeconds && seg.shots.some((s) => s.type === 'image'))
      warnings.push(`${where}：预估 ${est.toFixed(0)} 秒仅 ${seg.shots.length} 个镜头，平均 ${per.toFixed(1)}s/镜头，建议增加镜头（目标 ≤ ${cfg.visual.maxImageSeconds}s）`);
  }

  const mins = totalChars / CHARS_PER_SEC / 60;
  log.info(`稿子：${script.segments.length} 段，${totalChars} 字，预估 ${mins.toFixed(1)} 分钟，${totalShots} 个镜头`);
  warnings.forEach((w) => log.warn(w));
  errors.forEach((e) => log.err(e));
  if (!errors.length) log.ok('script.json 校验通过');
  return { errors, warnings };
}
