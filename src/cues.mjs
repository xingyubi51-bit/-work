// 生成“带时间的句子”(cues.json)：三种来源任选其一
//  A. hv tts        —— edge-tts 合成配音，同时拿到时间轴（全自动，免费）
//  B. hv transcribe —— 你自己的录音 → whisper 语音识别
//  C. hv cues <文件> —— 导入剪映/Whisper/任何工具导出的 .srt / .vtt / .json
import fs from 'node:fs';
import path from 'node:path';
import { readJson, writeJson, parseCueFile, run, hasCmd, log, die, AUDIO_EXT, probe } from './util.mjs';
import { loadScript } from './script.mjs';

export function findNarration(project) {
  const f = fs.readdirSync(project.dir).find((x) => /^narration\./.test(x) && AUDIO_EXT.test(x));
  return f ? path.join(project.dir, f) : null;
}

export function importCues(project, file) {
  const abs = path.isAbsolute(file) ? file : fs.existsSync(path.resolve(file)) ? path.resolve(file) : project.p(file);
  if (!fs.existsSync(abs)) die(`找不到字幕文件：${file}`);
  const raw = fs.readFileSync(abs, 'utf8');
  let cues = abs.endsWith('.json') ? JSON.parse(raw) : parseCueFile(raw);
  cues = cues.filter((c) => c.text && c.end > c.start).sort((a, b) => a.start - b.start);
  if (!cues.length) die('没有解析到任何字幕条目');
  writeJson(project.p('cues.json'), cues);
  log.ok(`cues.json：${cues.length} 条，总时长 ≈ ${cues[cues.length - 1].end.toFixed(1)}s`);
  return cues;
}

export async function tts(project, { voice, rate = '+0%' } = {}) {
  const script = loadScript(project);
  const text = script.segments.map((s) => s.text.trim()).join('\n');
  fs.writeFileSync(project.p('narration.txt'), text);
  let bin = ['edge-tts'], ok = hasCmd('edge-tts', ['--version']);
  if (!ok) { bin = ['python', '-m', 'edge_tts']; ok = hasCmd('python', ['-m', 'edge_tts', '--version']); }
  if (!ok) { bin = ['python3', '-m', 'edge_tts']; ok = hasCmd('python3', ['-m', 'edge_tts', '--version']); }
  if (!ok) die('未安装 edge-tts：pip install edge-tts');
  const v = voice || process.env.EDGE_TTS_VOICE || 'zh-CN-YunyangNeural';
  log.info(`合成配音：${v}，语速 ${rate}`);
  await run(bin[0], [...bin.slice(1), '--file', 'narration.txt', '--voice', v, `--rate=${rate}`, '--write-media', 'narration.mp3', '--write-subtitles', 'narration.vtt'], { cwd: project.dir });
  importCues(project, project.p('narration.vtt'));
}

export async function transcribe(project, { model = 'small' } = {}) {
  const audio = findNarration(project);
  if (!audio) die('项目目录里没有 narration.mp3/wav/m4a（把你的配音文件放进去并命名为 narration.xxx）');
  if (!hasCmd('whisper-ctranslate2', ['--version'])) die('未安装 whisper-ctranslate2：pip install whisper-ctranslate2');
  await run('whisper-ctranslate2', [path.basename(audio), '--model', model, '--language', 'zh', '--initial_prompt', '以下是普通话的句子。', '--output_format', 'srt', '--output_dir', '.'], { cwd: project.dir });
  const srt = fs.readdirSync(project.dir).find((f) => f.startsWith('narration') && f.endsWith('.srt'));
  if (!srt) die('whisper 没有输出 srt');
  importCues(project, project.p(srt));
}

export function narrationDuration(project, cues) {
  const a = findNarration(project);
  const info = a && probe(a);
  if (info?.duration) return info.duration;
  return cues[cues.length - 1].end + 0.6;
}

export const readCues = (project) => {
  const f = project.p('cues.json');
  if (!fs.existsSync(f)) die('缺少 cues.json：先运行 hv tts / hv transcribe / hv cues <字幕文件>');
  return readJson(f);
};
