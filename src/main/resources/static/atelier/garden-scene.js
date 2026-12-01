import { request } from './api.js';
import { filterDemo } from './auth.js';
import { harborMotionEnabled, playHarborSequence } from './harbor-motion.js';

export function gardenScene() {
  return `<div class="garden-scroll"><section class="moss-stage" aria-labelledby="space-title">
    <img class="moss-landscape" src="/atelier/visuals/garden-island.png" alt="云雾中悬浮的苔藓岛，嫩绿树苗从岩石上生长">
    <div class="moss-haze" aria-hidden="true"></div>
    <header class="moss-heading"><span>GROWTH / 成长花园</span><a href="#growth?work=1">我的成长记录 ↗</a></header>
    <div class="moss-intro"><p>每一次练习，都在生长</p><h1 id="space-title">把进步，<br>种在时间里。</h1><span>留下经历，回看反馈。<br>那些认真准备的时刻，会慢慢长成你的底气。</span><button type="button" data-garden-explore>走进这座花园 <b>↓</b></button></div>
    <div class="moss-observation"><p>观察生长的痕迹</p><h2>成长的答案，<br>藏在每一次回看里。</h2></div>
    <div class="moss-hotspots" aria-label="成长花园观察点"><button type="button" data-garden-point="practice" style="--x:48%;--y:60%" aria-label="查看练习积累" aria-pressed="true">+</button><button type="button" data-garden-point="feedback" style="--x:72%;--y:38%" aria-label="查看反馈复盘" aria-pressed="false">+</button><button type="button" data-garden-point="next" style="--x:85%;--y:65%" aria-label="查看下一步行动" aria-pressed="false">+</button></div>
    <aside class="moss-glass" aria-live="polite"><span>你的生长记录 / PRACTICE</span><strong data-garden-count>—</strong><p data-garden-caption>正在读取练习记录</p><div class="moss-spark" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><a href="#growth?work=1">打开成长记录 ↗</a></aside>
    <div class="moss-bottom"><span>一座属于你的成长花园</span><span data-garden-phase>01 / 初见</span><span>向下滚动，观察生长 ↓</span></div>
  </section></div><section class="garden-next"><div><p>KEEP GROWING</p><h2>给下一次进步，<br>一个具体的开始。</h2></div><nav><a href="#growth?work=1"><span>01 / 回看</span><h3>从一条反馈开始</h3><p>回看诊断与面试记录，找出需要补清楚的地方。</p><b>查看成长记录 ↗</b></a><a href="#interview?work=1"><span>02 / 再练一次</span><h3>把建议变成行动</h3><p>带着新的理解，重新回答一个真实的项目问题。</p><b>开始面试练习 ↗</b></a></nav></section>`;
}

export async function mountGarden(root,signal) {
  const stage=root.querySelector('.moss-stage'), scroll=root.querySelector('.garden-scroll');
  const landscape=stage.querySelector('.moss-landscape'),intro=stage.querySelector('.moss-intro'),observation=stage.querySelector('.moss-observation'),glass=stage.querySelector('.moss-glass'),points=stage.querySelector('.moss-hotspots');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0;
  const timeline=globalThis.gsap?.timeline({paused:true}).to(landscape,{scale:1.8,xPercent:-17,yPercent:12,duration:1,ease:'none'},0).to(intro,{opacity:0,y:-45,duration:.25},.03).fromTo(observation,{opacity:0,y:25},{opacity:1,y:0,duration:.3},.3).fromTo([glass,points],{opacity:0,y:25},{opacity:1,y:0,duration:.3},.46);
  function update(){frame=0;const amount=Math.max(0,Math.min(1,(66-scroll.getBoundingClientRect().top)/(scroll.offsetHeight-stage.offsetHeight)));const on=harborMotionEnabled();timeline?.progress(on?amount:0);stage.dataset.static=String(!on);glass.inert=on&&amount<.48;points.inert=on&&amount<.48;intro.inert=on&&amount>.25;stage.querySelector('[data-garden-phase]').textContent=amount>.45?'02 / 观察':'01 / 初见';}
  function queue(){if(!frame)frame=requestAnimationFrame(update);}
  window.addEventListener('scroll',queue,{passive:true,signal});window.addEventListener('resize',queue,{signal});document.addEventListener('atelier-motion-change',queue,{signal});reduced.addEventListener('change',queue,{signal});
  signal.addEventListener('abort',()=>{cancelAnimationFrame(frame);timeline?.kill();},{once:true});
  stage.querySelector('[data-garden-explore]').onclick=()=>window.scrollTo({top:scroll.offsetTop+(scroll.offsetHeight-stage.offsetHeight)*.82,behavior:harborMotionEnabled()?'smooth':'instant'});
  let count=null,reports=null,failed=false;
  const display=kind=>{
    stage.querySelectorAll('[data-garden-point]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.gardenPoint===kind)));
    const label=glass.querySelector('[data-garden-caption]'),number=glass.querySelector('[data-garden-count]');
    if(kind==='practice'){number.textContent=count??'—';label.textContent=failed?'记录暂时无法读取，请进入成长记录重试':count===null?'正在读取练习记录':count?'场面试练习，留下了你认真准备的痕迹':'还没有练习记录，开始种下第一份努力';}
    if(kind==='feedback'){number.textContent=reports??'—';label.textContent=failed?'记录暂时无法读取，请进入成长记录重试':reports===null?'正在读取诊断记录':reports?'份诊断报告，帮你看清下一步':'完成练习后，回看你的第一份反馈';}
    if(kind==='next'){number.textContent='下一步';label.textContent='选一条具体建议，再练习一次。成长从一次行动开始。';}
    playHarborSequence(number,t=>t.from(number,{y:8,opacity:.6,duration:.3}));
  };
  stage.querySelectorAll('[data-garden-point]').forEach(b=>b.onclick=()=>display(b.dataset.gardenPoint));update();
  try{const [sessions,diagnoses]=await Promise.all([request('/interviews',{signal}),request('/diagnoses',{signal})]);if(signal.aborted)return;count=filterDemo(sessions).length;reports=filterDemo(diagnoses).length;}catch(e){if(signal.aborted)return;failed=true;}
  display(stage.querySelector('[data-garden-point][aria-pressed="true"]').dataset.gardenPoint);
}
