import { $, $$, esc, error } from './ui.js';
import { cityArtwork } from './job-city-art.js?v=4';
import { harborMotionEnabled } from './harbor-motion.js';

const smooth=p=>p*p*p*(p*(p*6-15)+10);
const clamp=v=>Math.max(0,Math.min(1,v));
const cities=['上海','杭州','长沙','北京','广州','深圳'];
const SLOT_COUNT=16,STEP=360/SLOT_COUNT,BROWSE_STEP=7,BROWSE_PERSPECTIVE=2400;
const ORBIT_GAP=BROWSE_PERSPECTIVE*Math.tan(BROWSE_STEP*Math.PI/180);
const RAIL_GAP=294;
const signalCards=[];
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
  let cards=[],entries=[],items=[],timeline,spin,settleTimer,pageReveal,active=0,generation=0,source,detailController,focusJob,dragStart,dragX=0,dragged=false,closed=false;
  const state={angle:20,build:0,pitch:-24,roll:-22,radius:300,depth:0,perspective:1200,scale:.42,align:0,flat:0,pan:0};
  const moveWorld=gsap.quickSetter(world,'css');
  let viewWidth=view.clientWidth,viewHeight=view.clientHeight,shownCount=-1,lastAlign,lastPerspective;
  const initialRadius=()=>Math.min(340,viewWidth*.29,viewHeight*.42);
  const orbitCamera=()=>{
    const visible=Math.max(1,Math.floor((viewWidth-150)/ORBIT_GAP));
    if(items.length<=visible)return (items.length-1)/2;
    const half=Math.min(1.5,(visible-1)/2);
    return Math.max(half,Math.min(items.length-1-half,active));
  };
  const railCamera=index=>{
    const half=Math.min((items.length-1)/2,Math.max(0,Math.floor((viewWidth-264)/(2*RAIL_GAP))));
    return Math.max(half,Math.min(items.length-1-half,index));
  };
  function phase(name) {
    deck.dataset.state=name;
    deck.dispatchEvent(new CustomEvent('job-deck-state',{bubbles:true,detail:name}));
  }
  function stop(){timeline?.kill();spin?.kill();settleTimer?.kill();pageReveal?.progress(1);timeline=spin=settleTimer=pageReveal=null;}
  function placeRail(){
    const center=railCamera(active);
    for(const entry of entries){
      const x=(entry.i-center)*RAIL_GAP+state.pan;
      const visible=Math.abs(x)<viewWidth/2+140;
      if(visible) entry.move({x,y:0,z:0,rotationY:0,scale:1,opacity:1});
      if(entry.visible!==visible){
        entry.visible=visible;
        entry.element.style.visibility=visible?'visible':'hidden';
        entry.element.inert=!visible;
      }
    }
  }
  function dealPage(direction){
    if(!direction||!harborMotionEnabled())return;
    const faces=entries.filter(entry=>entry.visible).map(entry=>$('.job-card-front',entry.element));
    pageReveal=gsap.fromTo(faces,{x:direction*44,y:5,rotation:direction*2,opacity:.38},{
      x:0,y:0,rotation:0,opacity:1,duration:.20,ease:'power2.out',
      stagger:{amount:.08,from:direction>0?'start':'end'},clearProps:'transform,opacity'
    });
  }
  function place(){
    if(deck.dataset.state==='ready'){placeRail();return;}
    if(lastPerspective!==state.perspective){lastPerspective=state.perspective;view.style.perspective=state.perspective+'px';}
    moveWorld({rotationX:state.pitch,rotationZ:state.roll,z:state.depth*(1-state.flat)});
    const count=Math.min(SLOT_COUNT,Math.floor(state.build*SLOT_COUNT));
    if(count!==shownCount){shownCount=count;assemblyNumber.textContent=String(count).padStart(2,'0');}
    if(lastAlign!==state.align){
      lastAlign=state.align;
      assembly.style.opacity=String(1-state.align);
      world.style.setProperty('--job-art-height',(148-62*state.align)+'px');
      world.style.setProperty('--job-info-opacity',clamp((state.align-.48)/.52));
    }
    const center=orbitCamera(),railCenter=railCamera(active),pitchCos=Math.cos(state.pitch*Math.PI/180);
    for(const entry of entries){
      const {i,slot,decorative,order}=entry;
      const startAngle=slot*STEP;
      const targetAngle=decorative?startAngle:180-(i-center)*BROWSE_STEP;
      const angle=startAngle+(targetAngle-startAngle)*state.align+state.angle;
      const rad=angle*Math.PI/180;
      const born=deck.dataset.state==='gathering'?smooth(clamp(state.build*SLOT_COUNT-order)):1;
      const nearby=state.align<.95||Math.abs(i-center)<4.1;
      const z=Math.cos(rad)*state.radius;
      const cameraDistance=state.perspective-state.depth-pitchCos*z;
      // Fade before the near plane magnifies a passing card excessively.
      const nearClip=clamp((cameraDistance-state.perspective*(.12+.5*state.align))/(state.perspective*.18));
      const unreceived=1-clamp((state.align-.65)/.35);
      const opacity=born*nearClip*(decorative?unreceived:nearby?1:0);
      const flat=state.flat;
      if(flat&&decorative)continue;
      const x=Math.sin(rad)*state.radius;
      const railX=(i-railCenter)*RAIL_GAP;
      const heading=flat?((angle%360+360)%360)-180:angle+180;
      entry.move({x:x*(1-flat)+railX*flat,y:0,z:z*(1-flat),rotationY:heading*(1-flat),
        scale:state.scale*(.2+.8*born),opacity:opacity*(1-flat)+(Math.abs(railX)<viewWidth/2+140?flat:0)});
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
    state.pan+=(railCamera(active)-railCamera(from))*RAIL_GAP;label();timeline?.kill();
    if(harborMotionEnabled())timeline=gsap.to(state,{pan:0,duration:.62,ease:'power3.out',onUpdate:place});
    else{state.pan=0;place();}
    // Place once before focus so an off-screen card is no longer inert.
    if(focus){
      place();
      const card=cards[active];
      if(card?.inert){state.pan=0;place();}
      card?.focus({preventScroll:true});
    }
  }
  function back(job,i){return `<span class="job-card-back" aria-hidden="true">${cityArtwork(job,i+200)}</span>`;}
  function placeholder(slot,order=slot){
    if(!signalCards[slot]){
      const job={city:cities[slot%cities.length],id:slot,company:'signal'};
      signalCards[slot]=`<span class="job-card-front">${cityArtwork(job,slot+40)}</span>${back(job,slot)}`;
    }
    return `<div class="job-signal-card job-signal-placeholder" data-slot="${slot}" data-order="${order}" aria-hidden="true">${signalCards[slot]}</div>`;
  }
  function card(item,i,slot,withBack=false){
    const job=item.job,score=item.agent?.finalScore??item.matchScore;
    return `<button type="button" class="job-signal-card job-option" data-job="${i}" data-slot="${slot}" inert aria-haspopup="dialog" aria-label="${esc(job.company||'招聘公司未公开')}，${esc(job.title)}，${esc(job.city||'地点待确认')}${isSample(job)?'，示例岗位':''}"><span class="job-card-front">${cityArtwork(job,i)}<span class="job-card-information"><span class="job-card-company">${esc(job.company||'公司未公开')}<i>${isSample(job)?'示例 · ':''}${esc(job.city||'地点待确认')}</i></span><strong>${esc(job.title)}</strong><span class="job-card-facts"><b>${esc(job.salary||'薪资面议')}</b><small>${score==null?esc(job.experience||'经验未注明'):`匹配 ${esc(score)} 分`}</small></span></span></span>${withBack?back(job,i):''}</button>`;
  }
  function collect(){
    cards=$$('.job-option',world);
    entries=$$('.job-signal-card',world).map(element=>({element,i:Number(element.dataset.job??0),slot:Number(element.dataset.slot),order:Number(element.dataset.order??0),decorative:!element.hasAttribute('data-job'),move:gsap.quickSetter(element,'css')}));
  }
  function loading(mode='match'){
    close(false);stop();generation++;items=[];active=0;empty.hidden=true;nav.hidden=true;
    phase('gathering');deck.dataset.motionStage='assembling';deck.setAttribute('aria-busy','true');counter.textContent='正在建立观测轨道';message.textContent=mode==='match'?'正在用当前简历核对岗位要求…':'正在按你的条件接收岗位信号…';
    world.innerHTML=Array.from({length:SLOT_COUNT},(_,i)=>placeholder(i,i)).join('');collect();
    Object.assign(state,{angle:20,build:0,pitch:-24,roll:-22,radius:initialRadius(),depth:0,perspective:1200,scale:.42,align:0,flat:0,pan:0});place();
    if(harborMotionEnabled()){
      timeline=gsap.to(state,{build:1,duration:1.2,ease:'none',onComplete:()=>{phase('receiving');counter.textContent='轨道已建立 · 等待岗位信号';}});
      spin=gsap.to(state,{angle:'-=360',duration:12,repeat:-1,ease:'none',onUpdate:place});
    }else{state.build=1;place();phase('receiving');}
  }
  function idle(){
    close(false);stop();generation++;items=[];cards=[];entries=[];active=0;world.innerHTML='';empty.hidden=true;nav.hidden=true;
    phase('idle');deck.dataset.motionStage='idle';deck.removeAttribute('aria-busy');counter.textContent='等待开始观测';
    $('.deck-heading h2',deck).textContent='接收你的下一种可能';
    message.textContent='从一份简历或一个关键词开始，发现属于你的职业坐标。';
  }
  function show(rows,{total,mode='match',playEntrance=true,pageTurn=0}={}){
    const run=++generation;
    const enter=()=>{
      if(signal.aborted||run!==generation)return;
      const animate=playEntrance&&harborMotionEnabled()&&deck.dataset.state!=='ready';
      if(closed)focusJob?.progress(1);else close(false);
      stop();items=rows;active=0;state.pan=0;state.build=1;empty.hidden=true;
      if(animate)phase('entering');
      const orbitCount=Math.min(items.length,SLOT_COUNT),middle=Math.floor(orbitCount/2),used=new Set();
      const html=(animate?items.slice(0,orbitCount):items).map((item,i)=>{
        const slot=8-(i-middle);
        if(animate)used.add((slot+SLOT_COUNT)%SLOT_COUNT);
        return card(item,i,slot,animate);
      });
      if(animate){
        for(let slot=0;slot<SLOT_COUNT;slot++)if(!used.has(slot))html.push(placeholder(slot,0));
      }
      world.innerHTML=html.join('');collect();
      if(animate)counter.textContent=`已收到 ${items.length} 个岗位 · 正在进入轨道`;
      const ready=()=>{
        $$('.job-signal-placeholder,.job-option .job-card-back',world).forEach(e=>e.remove());
        if(animate&&items.length>orbitCount){
          world.insertAdjacentHTML('beforeend',items.slice(orbitCount).map((item,i)=>card(item,i+orbitCount,0)).join(''));
        }
        collect();
        moveWorld({rotationX:0,rotationZ:0,z:0});
        deck.removeAttribute('aria-busy');deck.dataset.motionStage='settled';
        if(!items.length){phase('empty');empty.hidden=false;empty.innerHTML='<span>NO SIGNAL FOUND</span><h3>这一轮，还没有收到合适的岗位。</h3><p>换一个城市、关键词，或减少筛选条件后再试。</p>';counter.textContent='收到 0 个岗位';message.textContent='没有生成虚构岗位卡。';nav.hidden=true;return;}
        phase('ready');counter.textContent=total==null?`收到 ${items.length} 个岗位`:`共 ${total} 个岗位 · 本页 ${items.length} 个`;
        nav.hidden=false;message.textContent=mode==='match'?'左右浏览岗位 · 点选查看匹配依据':'左右浏览岗位 · 点选查看完整要求';label();place();
        dealPage(pageTurn);
      };
      if(animate){
        const angle=Math.round(state.angle/360)*360-360;
        deck.dataset.motionStage='flattening';place();
        timeline=gsap.timeline({onUpdate:place,onComplete:ready})
          .to(state,{pitch:0,roll:0,duration:.48,ease:smooth},0)
          .call(()=>deck.dataset.motionStage='accelerating',[],.5)
          .to(state,{angle,duration:1,ease:'power2.inOut'},.5)
          .call(()=>deck.dataset.motionStage='advancing',[],.86)
          .to(state,{radius:BROWSE_PERSPECTIVE,depth:BROWSE_PERSPECTIVE,perspective:BROWSE_PERSPECTIVE,scale:1,align:1,duration:.94,ease:smooth},.86);
        if(items.length)timeline
          .call(()=>{place();deck.dataset.motionStage='sliding';},[],1.8)
          .to(state,{flat:1,duration:.42,ease:'power2.inOut'},1.8);
      }else ready();
    };
    // Keep the original assembly and its pause even when the query returns immediately.
    const wait=playEntrance&&harborMotionEnabled()&&deck.dataset.state==='gathering'?Math.max(0,timeline.duration()-timeline.time())+.1:0;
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
    pageReveal?.progress(1);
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
  world.addEventListener('click',e=>{const card=e.target.closest('.job-option');if(card&&!dragged)open(Number(card.dataset.job));});
  $$('[data-deck-step]',deck).forEach(button=>button.addEventListener('click',()=>shift(Number(button.dataset.deckStep),true)));
  plane.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();shift(e.key==='ArrowRight'?1:-1,true);}});
  view.addEventListener('pointerdown',e=>{if(e.button!==0||deck.dataset.state!=='ready'||!e.target.closest('.job-signal-card'))return;timeline?.kill();dragStart=e.clientX;dragX=state.pan;dragged=false;});
  view.addEventListener('pointermove',e=>{if(dragStart==null)return;const delta=e.clientX-dragStart;if(Math.abs(delta)>7){dragged=true;view.setPointerCapture(e.pointerId);view.classList.add('is-dragging');state.pan=dragX+delta;place();}});
  function release(e){if(dragStart==null)return;dragStart=null;view.classList.remove('is-dragging');if(view.hasPointerCapture(e.pointerId))view.releasePointerCapture(e.pointerId);if(dragged){shift(Math.round(-state.pan/RAIL_GAP));setTimeout(()=>dragged=false,0);}}
  view.addEventListener('pointerup',release);view.addEventListener('pointercancel',release);
  let wheel=0;
  view.addEventListener('wheel',e=>{if(deck.dataset.state!=='ready'||items.length<2)return;e.preventDefault();wheel+=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;if(Math.abs(wheel)>45){shift(Math.sign(wheel));wheel=0;}},{passive:false});
  const observer=new ResizeObserver(([{contentRect}])=>{viewWidth=contentRect.width;viewHeight=contentRect.height;if(entries.length)place();});observer.observe(view);
  const finishMotion=()=>{
    if(harborMotionEnabled()){spin?.resume();return;}
    timeline?.progress(1);settleTimer?.progress(1);spin?.pause();focusJob?.progress(1);pageReveal?.progress(1);
    if(entries.length)place();
  };
  document.addEventListener('atelier-motion-change',finishMotion,{signal});document.addEventListener('visibilitychange',finishMotion,{signal});
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',finishMotion,{signal});
  signal.addEventListener('abort',()=>{generation++;stop();focusJob?.kill();clearFlight();detailController?.abort();observer.disconnect();if(dialog.open)dialog.close();},{once:true});
  return {loading,show,fail,open,idle,element:deck};
}
