import { $, $$, esc, error } from './ui.js';
import { cityArtwork } from './job-city-art.js?v=4';
import { harborMotionEnabled } from './harbor-motion.js';

const smooth=p=>p*p*p*(p*(p*6-15)+10);
const clamp=v=>Math.max(0,Math.min(1,v));
const cities=['上海','杭州','长沙','北京','广州','深圳'];
const STEP=360/16,BROWSE_STEP=7,BROWSE_PERSPECTIVE=2400;
const GAP=BROWSE_PERSPECTIVE*Math.tan(BROWSE_STEP*Math.PI/180);
export function isSample(job) {
  return Boolean(job.externalId?.startsWith('seed-') || job.source?.includes('示例'));
}

export function jobDeck(root,signal,loadDetail) {
  root.innerHTML=`<section class="job-signal-deck" data-state="idle" aria-label="岗位观测结果">
    <header class="deck-heading"><div><span class="deck-eyebrow">CAREER SIGNAL / 01</span><h2>接收你的下一种可能</h2></div><span class="deck-counter" role="status">等待开始观测</span></header>
    <div class="deck-view"><div class="orbit-guide" aria-hidden="true"><i></i><i></i><svg class="observatory-instrument" viewBox="0 0 400 400" aria-hidden="true" focusable="false">
      <g class="instrument-grid"><circle cx="200" cy="200" r="112"/><circle cx="200" cy="200" r="143" stroke-dasharray="1 7"/><path d="M18 200h45m274 0h45M200 18v45m0 274v45M199 189h2m-1 0v22m-11-11h22"/></g>
      <g class="instrument-calibration"><path d="M39 151a169 169 0 0 1 71-95m251 193a169 169 0 0 1-71 95" stroke-width="1.6" stroke-dasharray="1 5"/><path d="M200 21v9m179 170h-9M200 379v-9M21 200h9M55 114l29-23h34M346 289l-24 24h-32"/><circle cx="55" cy="114" r="3"/><circle cx="346" cy="289" r="3"/></g>
      <path class="instrument-links" d="M104 248 153 131 253 114 296 221 243 279 104 248m49-117 90 148"/>
      <g class="instrument-nodes"><circle class="instrument-signal" cx="104" cy="248" r="3"/><circle class="instrument-signal" cx="153" cy="131" r="2.7" style="--signal-delay:-1.1s"/><circle class="instrument-signal" cx="253" cy="114" r="3" style="--signal-delay:-2.7s"/><circle class="instrument-signal" cx="296" cy="221" r="2.5" style="--signal-delay:-1.7s"/><circle class="instrument-signal" cx="243" cy="279" r="2" style="--signal-delay:-3.1s"/></g>
      <g class="instrument-scan"><path d="M200 200 151 47A160 160 0 0 1 200 40Z" fill="#86bed416"/><path d="M200 40v160" stroke="#a9d4dd75"/><circle cx="200" cy="40" r="3.1" fill="#b7e1e9"/></g>
      <g class="instrument-satellite"><path d="M200 60A140 140 0 0 0 149 70" fill="none" stroke="#e6c0817d" stroke-width="1.4"/><circle cx="200" cy="60" r="3" fill="#f0cf91"/></g>
    </svg><span>YOUR NEXT ORBIT</span></div><div class="deck-lock-ring" aria-hidden="true"></div><div class="deck-card-plane" role="group" aria-label="岗位卡片，可拖动或使用左右方向键"><div class="deck-orbit-world"></div></div><div class="deck-empty" hidden></div><div class="orbit-assembly" aria-hidden="true"><small>轨道组装 / ORBIT ASSEMBLY</small><div><strong>00</strong><span>/ 16</span></div></div></div>
    <footer class="deck-footer"><p class="deck-message" role="status">从一份简历或一个关键词开始，发现属于你的职业坐标。</p><nav class="deck-navigation" aria-label="浏览岗位卡片" hidden><button type="button" data-deck-step="-1" aria-label="上一个岗位">←</button><span class="deck-position">—</span><button type="button" data-deck-step="1" aria-label="下一个岗位">→</button></nav></footer>
    <dialog class="job-card-dialog" aria-label="岗位详情"><button class="job-focus-close" type="button" aria-label="收起岗位详情">×</button><div class="job-focus-layout"><div class="job-focus-cover"></div><section class="job-inspector" aria-label="岗位详情内容"></section></div><div class="job-card-flight" aria-hidden="true" hidden></div></dialog>
  </section>`;
  const deck=$('.job-signal-deck',root),view=$('.deck-view',root),plane=$('.deck-card-plane',root),world=$('.deck-orbit-world',root),message=$('.deck-message',root),counter=$('.deck-counter',root),empty=$('.deck-empty',root),position=$('.deck-position',root),nav=$('.deck-navigation',root);
  const dialog=$('.job-card-dialog',root),layout=$('.job-focus-layout',root),cover=$('.job-focus-cover',root),inspector=$('.job-inspector',root);
  const flight=$('.job-card-flight',dialog),closeButton=$('.job-focus-close',dialog);
  const assembly=$('.orbit-assembly',root),assemblyNumber=$('strong',assembly);
  let cards=[],entries=[],items=[],timeline,spin,settleTimer,active=0,generation=0,source,detailController,focusJob,dragStart,dragX=0,dragged=false,closed=false;
  const state={angle:20,build:0,pitch:-24,roll:-22,radius:300,depth:0,perspective:1200,scale:.42,align:0,pan:0};
  const gap=()=>state.perspective*Math.tan(BROWSE_STEP*Math.PI/180);
  const initialRadius=()=>Math.min(340,view.clientWidth*.29,view.clientHeight*.42);
  const camera=index=>{
    const visible=Math.max(1,Math.floor((view.clientWidth-150)/GAP));
    if(items.length<=visible)return (items.length-1)/2;
    const half=Math.min(1.5,(visible-1)/2);
    return Math.max(half,Math.min(items.length-1-half,index));
  };
  function phase(name) {
    deck.dataset.state=name;
    deck.dispatchEvent(new CustomEvent('job-deck-state',{bubbles:true,detail:name}));
  }
  function stop(){timeline?.kill();spin?.kill();settleTimer?.kill();timeline=spin=settleTimer=null;}
  function place(){
    view.style.perspective=state.perspective+'px';
    gsap.set(world,{rotationX:state.pitch,rotationZ:state.roll,z:state.depth});
    assemblyNumber.textContent=String(Math.min(16,Math.floor(state.build*16))).padStart(2,'0');
    assembly.style.opacity=String(1-state.align);
    for(const entry of entries){
      const {element,i,slot,decorative,order}=entry;
      const startAngle=slot*STEP;
      const targetAngle=decorative?startAngle:180-(i-camera(active))*BROWSE_STEP;
      const angle=startAngle+(targetAngle-startAngle)*state.align+state.angle-state.pan/gap()*BROWSE_STEP;
      const rad=angle*Math.PI/180;
      const born=deck.dataset.state==='gathering'?smooth(clamp(state.build*16-order)):1;
      const nearby=decorative||state.align<.95?i<16:Math.abs(i-camera(active))<4.1;
      const cameraDistance=state.perspective-state.depth-Math.cos(state.pitch*Math.PI/180)*Math.cos(rad)*state.radius;
      // Fade before the near plane magnifies a passing card excessively.
      const nearClip=clamp((cameraDistance-state.perspective*(.12+.5*state.align))/(state.perspective*.18));
      const unreceived=1-clamp((state.align-.65)/.35);
      const opacity=born*nearClip*(decorative?unreceived:nearby?1:0);
      gsap.set(element,{x:Math.sin(rad)*state.radius,y:0,z:Math.cos(rad)*state.radius,rotationY:angle+180,scale:state.scale*(.2+.8*born),opacity});
      if(!decorative){
        const height=148;
        element.style.height=height+'px';element.style.marginTop=-height/2+'px';
        $('.job-card-front>.job-city-art',element).style.height=(148-62*state.align)+'px';
        $('.job-card-information',element).style.opacity=clamp((state.align-.48)/.52);
        const available=deck.dataset.state==='ready'&&nearby;
        element.inert=!available;element.style.pointerEvents=available?'auto':'none';
        element.setAttribute('aria-hidden',String(!available));
      }
    }
  }
  function label(){
    position.textContent=items.length?`${active+1} / ${items.length}`:'—';
    $$('[data-deck-step]',deck).forEach(b=>b.disabled=items.length<2||(Number(b.dataset.deckStep)<0?active===0:active===items.length-1));
    cards.forEach((card,i)=>{card.tabIndex=i===active?0:-1;card.setAttribute('aria-pressed',String(i===active));});
  }
  function shift(amount,focus=false){
    if(deck.dataset.state!=='ready'||dialog.open||!items.length)return;
    
    const from=active;active=Math.max(0,Math.min(items.length-1,active+amount));
    state.pan+=(camera(active)-camera(from))*gap();label();timeline?.kill();
    if(harborMotionEnabled())timeline=gsap.to(state,{pan:0,duration:.62,ease:'power3.out',onUpdate:place});
    else{state.pan=0;place();}
    // Place once before focus so an off-screen card is no longer inert.
    if(focus){place();cards[active]?.focus({preventScroll:true});}
  }
  function back(job,i){return `<span class="job-card-back" aria-hidden="true">${cityArtwork(job,i+200)}</span>`;}
  function placeholder(slot,order=slot){
    const job={city:cities[((slot%6)+6)%6],id:slot,company:'signal'};
    return `<div class="job-signal-card job-signal-placeholder" data-slot="${slot}" data-order="${order}" aria-hidden="true"><span class="job-card-front">${cityArtwork(job,slot+40)}</span>${back(job,slot)}</div>`;
  }
  function card(item,i,slot){
    const job=item.job,score=item.agent?.finalScore??item.matchScore;
    return `<button type="button" class="job-signal-card job-option" data-job="${i}" data-slot="${slot}" aria-haspopup="dialog" aria-label="${esc(job.company||'招聘公司未公开')}，${esc(job.title)}，${esc(job.city||'地点待确认')}${isSample(job)?'，示例岗位':''}"><span class="job-card-front">${cityArtwork(job,i)}<span class="job-card-information"><span class="job-card-company">${esc(job.company||'公司未公开')}<i>${isSample(job)?'示例 · ':''}${esc(job.city||'地点待确认')}</i></span><strong>${esc(job.title)}</strong><span class="job-card-facts"><b>${esc(job.salary||'薪资面议')}</b><small>${score==null?esc(job.experience||'经验未注明'):`匹配 ${esc(score)} 分`}</small></span></span></span>${back(job,i)}</button>`;
  }
  function collect(){
    cards=$$('.job-option',world);
    entries=$$('.job-signal-card',world).map((element,i)=>({element,i:element.hasAttribute('data-job')?Number(element.dataset.job):i,slot:Number(element.dataset.slot),order:Number(element.dataset.order??i),decorative:!element.hasAttribute('data-job')}));
  }
  function loading(mode='match'){
    close(false);stop();generation++;items=[];active=0;empty.hidden=true;nav.hidden=true;
    phase('gathering');deck.dataset.motionStage='assembling';deck.setAttribute('aria-busy','true');counter.textContent='正在建立观测轨道';message.textContent=mode==='match'?'正在用当前简历核对岗位要求…':'正在按你的条件接收岗位信号…';
    world.innerHTML=Array.from({length:16},(_,i)=>placeholder(i,i)).join('');collect();
    Object.assign(state,{angle:20,build:0,pitch:-24,roll:-22,radius:initialRadius(),depth:0,perspective:1200,scale:.42,align:0,pan:0});place();
    if(harborMotionEnabled()){
      timeline=gsap.to(state,{build:1,duration:1.2,ease:'none',onUpdate:place,onComplete:()=>{phase('receiving');counter.textContent='轨道已建立 · 等待岗位信号';}});
      spin=gsap.to(state,{angle:'-=360',duration:12,repeat:-1,ease:'none',onUpdate:place});
    }else{state.build=1;place();phase('receiving');}
  }
  function idle(){
    close(false);stop();generation++;items=[];cards=[];entries=[];active=0;world.innerHTML='';empty.hidden=true;nav.hidden=true;
    phase('idle');deck.dataset.motionStage='idle';deck.removeAttribute('aria-busy');counter.textContent='等待开始观测';
    $('.deck-heading h2',deck).textContent='接收你的下一种可能';
    message.textContent='从一份简历或一个关键词开始，发现属于你的职业坐标。';
  }
  function show(rows,{total,mode='match'}={}){
    const run=++generation;
    const enter=()=>{
      if(signal.aborted||run!==generation)return;stop();items=rows;active=0;state.pan=0;state.build=1;empty.hidden=true;phase('entering');
      const middle=Math.floor(Math.min(items.length,16)/2),used=new Set();
      const html=items.map((item,i)=>{const slot=8-(i-middle);used.add(((slot%16)+16)%16);return card(item,i,slot);});
      for(let slot=0;slot<16;slot++)if(!used.has(slot))html.push(placeholder(slot,0));
      world.innerHTML=html.join('');collect();
      cards.forEach((button,i)=>button.addEventListener('click',()=>{if(!dragged)open(i);}));
      counter.textContent=`已收到 ${items.length} 个岗位 · 正在进入轨道`;
      const ready=()=>{
        $$('.job-signal-placeholder',world).forEach(e=>e.remove());collect();deck.removeAttribute('aria-busy');deck.dataset.motionStage='settled';
        if(!items.length){phase('empty');empty.hidden=false;empty.innerHTML='<span>NO SIGNAL FOUND</span><h3>这一轮，还没有收到合适的岗位。</h3><p>换一个城市、关键词，或减少筛选条件后再试。</p>';counter.textContent='收到 0 个岗位';message.textContent='没有生成虚构岗位卡。';nav.hidden=true;return;}
        phase('ready');counter.textContent=total==null?`收到 ${items.length} 个岗位`:`共 ${total} 个岗位 · 本页 ${items.length} 个`;
        nav.hidden=false;message.textContent=mode==='match'?'拖动旋转轨道 · 点选岗位查看匹配依据':'拖动旋转轨道 · 点选岗位查看完整要求';label();place();
      };
      const radius=BROWSE_PERSPECTIVE,angle=Math.round(state.angle/360)*360-360;
      place();
      if(harborMotionEnabled()){
        deck.dataset.motionStage='flattening';
        timeline=gsap.timeline({onComplete:ready})
          // Hold rotation and camera until the tilted ring is fully horizontal.
          .to(state,{pitch:0,roll:0,duration:.48,ease:smooth,onUpdate:place},0)
          .call(()=>deck.dataset.motionStage='accelerating',[],.5)
          .to(state,{angle,duration:1,ease:'power2.inOut',onUpdate:place},.5)
          .call(()=>deck.dataset.motionStage='advancing',[],.86)
          .to(state,{radius,depth:BROWSE_PERSPECTIVE,perspective:BROWSE_PERSPECTIVE,scale:1,align:1,duration:.94,ease:smooth,onUpdate:place},.86);
      }else{Object.assign(state,{angle:0,radius,depth:BROWSE_PERSPECTIVE,perspective:BROWSE_PERSPECTIVE,pitch:0,roll:0,scale:1,align:1});place();ready();}
    };
    // Let the actual assembly tween finish; DOM construction time is not animation time.
    const wait=harborMotionEnabled()&&deck.dataset.state==='gathering'?Math.max(0,(timeline?.duration()||0)-(timeline?.time()||0))+.1:0;
    if(wait)settleTimer=gsap.delayedCall(wait,enter);else enter();
  }
  function fail(cause){
    stop();generation++;items=[];cards=[];entries=[];world.innerHTML='';empty.hidden=false;
    empty.innerHTML=`<span>SIGNAL INTERRUPTED</span><h3>这次连接没有完成。</h3>${error(cause)}`;
    phase('error');deck.dataset.motionStage='idle';deck.removeAttribute('aria-busy');nav.hidden=true;counter.textContent='未收到结果';message.textContent='点击下方匹配或搜索，调整条件后重试。';
  }
  function clearFlight(){
    flight.hidden=true;
    flight.replaceChildren();
    layout.inert=false;
    dialog.classList.remove('is-opening');
    source?.removeAttribute('data-flying');
  }
  function animateOpen(origin,job,index){
    const target=layout.getBoundingClientRect();
    if(!origin.width||!origin.height||origin.right<=0||origin.left>=innerWidth)return;
    flight.innerHTML=cityArtwork(job,index+400);
    flight.append($('.job-card-information',source).cloneNode(true));
    flight.hidden=false;
    layout.inert=true;
    dialog.classList.add('is-opening');
    source.dataset.flying='true';
    gsap.set(layout,{opacity:0});
    gsap.set(flight,{left:origin.left,top:origin.top,width:origin.width,height:origin.height,opacity:1,borderRadius:10});
    focusJob=gsap.timeline({onComplete:clearFlight})
      .to(flight,{left:target.left,top:target.top,width:target.width,height:target.height,borderRadius:17,duration:.5,ease:'power3.inOut'},0)
      .to([...flight.children],{opacity:0,duration:.12,ease:'power2.in'},.21)
      .to(layout,{opacity:1,duration:.17,ease:'power2.out'},.33)
      .to(flight,{opacity:0,duration:.17,ease:'power2.inOut'},.33);
  }
  function close(animate=true) {
    if(!dialog.open||closed)return;
    closed=true;detailController?.abort();focusJob?.kill();
    const finish=()=>{clearFlight();dialog.close();source?.removeAttribute('data-open');source?.focus({preventScroll:true});closed=false;};
    if(animate&&harborMotionEnabled())focusJob=gsap.to(flight.hidden?layout:[layout,flight],{opacity:0,duration:.18,ease:'power2.in',onComplete:finish});
    else finish();
  }
  async function open(i) {
    if(deck.dataset.state!=='ready'||!items[i]||dialog.open)return;
    
    source=cards[i];const origin=source.getBoundingClientRect();shift(i-active);
    source.dataset.open='true';cover.innerHTML=cityArtwork(items[i].job,i)+`<div><span>${esc(items[i].job.company||'公司未公开')}</span><h2>${esc(items[i].job.title)}</h2><p>${esc(items[i].job.city||'地点待确认')} · ${esc(items[i].job.salary||'薪资面议')}</p></div>`;
    inspector.innerHTML='<p class="job-detail-loading" role="status">正在读取岗位说明与匹配依据…</p>';
    focusJob?.kill();layout.removeAttribute('style');dialog.showModal();closeButton.focus({preventScroll:true});
    if(harborMotionEnabled())animateOpen(origin,items[i].job,i);
    detailController?.abort();const controller=new AbortController();detailController=controller;
    try {await loadDetail(items[i],controller.signal,inspector,item=>{
      const found=items.findIndex(row=>String(row.job.id)===String(item.job.id));
      if(found>=0){close(false);open(found);}else loadDetail(item,controller.signal,inspector);
    });}catch(cause){if(!controller.signal.aborted)inspector.innerHTML=error(cause);}
  }
  closeButton.addEventListener('click',()=>close());
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  dialog.addEventListener('click',e=>{if(e.target===dialog)close();});
  $$('[data-deck-step]',deck).forEach(button=>button.addEventListener('click',()=>shift(Number(button.dataset.deckStep),true)));
  plane.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();shift(e.key==='ArrowRight'?1:-1,true);}});
  view.addEventListener('pointerdown',e=>{if(e.button!==0||deck.dataset.state!=='ready'||!e.target.closest('.job-signal-card'))return;timeline?.kill();dragStart=e.clientX;dragX=state.pan;dragged=false;});
  view.addEventListener('pointermove',e=>{if(dragStart==null)return;const delta=e.clientX-dragStart;if(Math.abs(delta)>7){dragged=true;view.setPointerCapture(e.pointerId);view.classList.add('is-dragging');state.pan=dragX+delta;place();}});
  function release(e){if(dragStart==null)return;dragStart=null;view.classList.remove('is-dragging');if(view.hasPointerCapture(e.pointerId))view.releasePointerCapture(e.pointerId);if(dragged){shift(Math.round(-state.pan/gap()));setTimeout(()=>dragged=false,0);}}
  view.addEventListener('pointerup',release);view.addEventListener('pointercancel',release);
  let wheel=0;
  view.addEventListener('wheel',e=>{if(deck.dataset.state!=='ready'||items.length<2)return;e.preventDefault();wheel+=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;if(Math.abs(wheel)>45){shift(Math.sign(wheel));wheel=0;}},{passive:false});
  const observer=new ResizeObserver(()=>{if(entries.length)place();});observer.observe(view);
  const finishMotion=()=>{if(harborMotionEnabled())return;timeline?.progress(1);settleTimer?.progress(1);spin?.pause();focusJob?.progress(1);};
  document.addEventListener('atelier-motion-change',finishMotion,{signal});document.addEventListener('visibilitychange',finishMotion,{signal});
  signal.addEventListener('abort',()=>{generation++;stop();focusJob?.kill();clearFlight();detailController?.abort();observer.disconnect();if(dialog.open)dialog.close();},{once:true});
  return {loading,show,fail,open,idle,element:deck};
}
