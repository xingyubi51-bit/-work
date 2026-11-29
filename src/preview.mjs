// 生成 preview.html：不渲染也能在浏览器里“试播”——配音 + 画面切换 + 字幕，逐镜头核对是否对得上稿子
import fs from 'node:fs';
import { readJson, log } from './util.mjs';

export function buildPreview(project) {
  const tl = readJson(project.p('timeline.json'));
  const data = JSON.stringify(tl).replace(/</g, '\\u003c');
  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>预览 · ${String(tl.title).replace(/</g, '&lt;')}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}body{margin:0;background:#0f1115;color:#e8e8ea;font:14px/1.5 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;display:grid;grid-template-columns:minmax(0,1fr) 420px;height:100vh}
.left{padding:16px;overflow:auto}.right{border-left:1px solid #23262d;overflow:auto;background:#14171c}
.stage{position:relative;width:100%;aspect-ratio:16/9;background:#000;overflow:hidden;border-radius:8px}
.stage img,.stage video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform-origin:center}
.stage img.contain,.stage video.contain{object-fit:contain}
.sub{position:absolute;left:5%;right:5%;bottom:6%;text-align:center;font-size:clamp(16px,2.6vw,34px);font-weight:700;color:#fff;text-shadow:0 0 4px #000,0 0 4px #000,0 0 8px #000;white-space:pre-wrap}
.ph{position:absolute;inset:0;display:grid;place-items:center;color:#888;font-size:20px}
audio{width:100%;margin:12px 0}.meta{color:#9aa0aa;font-size:13px}
.badge{display:inline-block;padding:1px 8px;border-radius:99px;background:#2b3140;color:#9ec1ff;font-size:12px;margin-right:6px}
.shot{display:grid;grid-template-columns:96px 1fr;gap:10px;padding:10px;border-bottom:1px solid #1f232a;cursor:pointer}
.shot.on{background:#1d2430}.shot.bad{box-shadow:inset 3px 0 #e5484d}
.th{width:96px;height:54px;background:#000;border-radius:4px;overflow:hidden}.th img,.th video{width:100%;height:100%;object-fit:cover}
.t{font-size:12px;color:#8b93a1}.tx{margin:2px 0;color:#d6d9df}.src{font-size:11px;color:#6f7785;word-break:break-all}
h1{font-size:18px;margin:0 0 4px}.warn{margin-top:12px;padding:8px 12px;background:#2a1d1d;border-radius:6px;color:#ffb4b4;font-size:12px}
</style></head><body>
<div class="left"><h1>${String(tl.title).replace(/</g, '&lt;')}</h1>
<div class="meta" id="info"></div>
<div class="stage" id="stage"><div class="sub" id="sub"></div></div>
<audio id="au" controls ${tl.narration ? `src="${tl.narration}"` : ''}></audio>
<div class="meta" id="cur"></div><div id="warns"></div></div>
<div class="right" id="list"></div>
<script>
const TL=${data};
const $=id=>document.getElementById(id);
const fmt=t=>{t=Math.max(0,t);const m=Math.floor(t/60),s=(t%60).toFixed(1);return m+':'+s.padStart(4,'0')};
$('info').textContent='时长 '+fmt(TL.duration)+' · 镜头 '+TL.visuals.length+' · 字幕 '+TL.subtitles.length+' · 对齐匹配率 '+Math.round(TL.matchRatio*100)+'%'+(TL.narration?'':' · ⚠ 没有 narration 音频，用空白计时播放');
if(TL.warnings.length)$('warns').innerHTML='<div class="warn">'+TL.warnings.map(w=>'⚠ '+w.replace(/</g,'&lt;')).join('<br>')+'</div>';
const src=a=>'assets/'+a.file;
// 右侧列表
$('list').innerHTML=TL.visuals.map((v,i)=>{const a=v.asset;const th=!a?'':(a.type==='video'?'<video muted preload="metadata" src="'+src(a)+'#t=0.5"></video>':'<img loading="lazy" src="'+src(a)+'">');
return '<div class="shot'+(a?'':' bad')+'" data-i="'+i+'"><div class="th">'+th+'</div><div><div class="t"><span class="badge">'+v.emotion+'</span>'+fmt(v.start)+' – '+fmt(v.end)+' · '+v.id+'</div><div class="tx">'+v.text.replace(/</g,'&lt;')+'</div><div class="src">'+(a?(a.provider+' · '+(a.title||'')+' · '+(a.license||'')):'⚠ 缺素材')+'</div></div></div>'}).join('');
document.querySelectorAll('.shot').forEach(el=>el.onclick=()=>{seek(TL.visuals[+el.dataset.i].start+0.01)});
// 播放
const au=$('au');let t0=0,playing=false,fake=0;
function now(){return TL.narration?au.currentTime:fake}
function seek(t){if(TL.narration)au.currentTime=t;else fake=t;render()}
if(!TL.narration){setInterval(()=>{if(playing){fake+=0.05;render()}},50);au.style.display='none';const b=document.createElement('button');b.textContent='播放/暂停';b.onclick=()=>playing=!playing;$('stage').after(b)}
let curIdx=-1,el=null;
function mount(v){if(el)el.remove();el=null;const a=v.asset;if(!a){el=document.createElement('div');el.className='ph';el.textContent='缺素材 · '+v.id}
else if(a.type==='video'){el=document.createElement('video');el.muted=true;el.loop=true;el.src=src(a);el.play().catch(()=>{})}else{el=document.createElement('img');el.src=src(a)}
if(v.fit==='contain')el.classList.add('contain');$('stage').prepend(el)}
function render(){const t=now();let i=TL.visuals.findIndex(v=>t>=v.start&&t<v.end);if(i<0)i=t>=TL.duration?TL.visuals.length-1:0;const v=TL.visuals[i];
if(i!==curIdx){curIdx=i;mount(v);document.querySelectorAll('.shot').forEach(s=>s.classList.toggle('on',+s.dataset.i===i));const on=document.querySelector('.shot.on');on&&on.scrollIntoView({block:'nearest'})}
const p=Math.min(1,Math.max(0,(t-v.start)/Math.max(.1,v.end-v.start)));
if(el&&el.tagName==='IMG'){const k=0.12;let s=1,x=0;if(v.motion==='in')s=1+k*p;else if(v.motion==='out')s=1+k*(1-p);else if(v.motion==='pan-right'){s=1+k;x=(0.5-p)*k*50}else if(v.motion==='pan-left'){s=1+k;x=(p-0.5)*k*50}el.style.transform='translateX('+x+'%) scale('+s+')'}
const sb=TL.subtitles.find(s=>t>=s.start&&t<s.end);$('sub').textContent=sb?sb.text:'';
$('cur').innerHTML='<span class="badge">'+v.emotion+'</span>'+fmt(t)+' · '+v.id+'：'+v.text.replace(/</g,'&lt;')}
(function loop(){render();requestAnimationFrame(loop)})();
</script></body></html>`;
  fs.writeFileSync(project.p('preview.html'), html);
  log.ok('preview.html 已生成：双击打开（需要与 assets/、narration.* 在同一目录）');
}
