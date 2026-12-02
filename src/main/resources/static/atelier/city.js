import { $ } from './ui.js';
import { request } from './api.js';
import { filterDemo } from './auth.js';
import { cityPlaces as places, placeIcon, roomAsset } from './golden-world.js';
import { travelIntoRoom } from './golden-journey.js';

async function nextStep(signal) {
  const [interviews,resumes] = await Promise.allSettled([request('/interviews',{signal}), request('/resumes',{signal})]);
  const sessions=interviews.status==='fulfilled'?filterDemo(interviews.value):[];
  const unfinished=sessions.find(item=>item.status==='IN_PROGRESS');
  if(unfinished)return {place:'interview',href:'#interview?work=1&session='+encodeURIComponent(unfinished.id)+(unfinished.difficulty==='压力'?'&room=meeting':''),label:'继续上次面试'};
  const completed=sessions.find(item=>item.status==='COMPLETED');
  if(completed)return {place:'growth',href:'#growth?work=1&session='+encodeURIComponent(completed.id),label:'回看最近的面试'};
  if(resumes.status==='fulfilled'&&filterDemo(resumes.value).length)return {place:'jobs',href:'#jobs?work=1',label:'继续探索职业方向'};
  return {place:'studio',href:'#studio?work=1',label:'从一份简历开始'};
}

export function city(root,signal) {
  root.innerHTML=`<section class="city golden-city" aria-labelledby="city-title">
    <div class="city-map-world"><div class="city-map-plane"><img class="city-map-art" src="/atelier/visuals/golden-city.webp" alt="黄昏中的金色玻璃滨水小城，五座功能建筑沿街道与海岸分布" fetchpriority="high"><div class="city-map-reflections" aria-hidden="true"></div><nav class="city-map-landmarks" aria-label="城市功能建筑">${places.map(p=>`<button type="button" class="city-landmark" data-destination="${p.id}" style="--map-x:${p.x}%;--map-y:${p.y}%" aria-expanded="false" aria-controls="city-place-card"><span class="map-beacon">${placeIcon(p.id)}</span><span class="map-label">${p.name}</span></button>`).join('')}</nav></div></div>
    <header class="city-intro"><h1 id="city-title">下一站，<br>由你抵达。</h1><p>一座关于你的未来之城。<br>选择一个地方，开始今天的准备。</p></header>
    <aside id="city-place-card" class="city-place-card" aria-labelledby="city-place-name" hidden>
      <button type="button" class="city-place-close" aria-label="关闭地点介绍">×</button>
      <span></span><h2 id="city-place-name"></h2><p></p>
      <a class="city-place-enter">走进 <b aria-hidden="true">↗</b></a>
    </aside>
    <nav class="city-dock golden-dock" aria-label="选择功能地点">${places.map(p=>`<button type="button" data-city-select="${p.id}" aria-expanded="false" aria-controls="city-place-card">${placeIcon(p.id)}<span>${p.name}</span></button>`).join('')}</nav>
    <p class="city-map-help">点击地标，查看地点介绍</p>
    <a class="city-continue" href="#studio?work=1" data-destination="studio">从一份简历开始 <span>↗</span></a>
    <div class="city-arrival" aria-hidden="true"><video muted playsinline preload="metadata" hidden></video><img alt=""><i class="arrival-door"></i><i class="arrival-door"></i><i class="arrival-light"></i></div><p class="city-travel-status" role="status"></p><button type="button" class="city-skip-entry" hidden>跳过进入动画</button>
  </section>`;
  const scene = $('.golden-city',root);
  const card = $('.city-place-card',scene);
  const entry = $('.city-place-enter',card);
  const markers = [...scene.querySelectorAll('.city-landmark')];
  const selectors = [...markers,...scene.querySelectorAll('[data-city-select]')];
  let entering = false;
  let selectedId;
  let opener;

  function syncSelection() {
    selectors.forEach(button=>{
      const id = button.dataset.citySelect || button.dataset.destination;
      button.setAttribute('aria-expanded',String(id===selectedId));
    });
  }

  function positionCard() {
    if (card.hidden || entering) return;
    const marker = markers.find(button=>button.dataset.destination===selectedId);
    const bounds = scene.getBoundingClientRect();
    const pin = marker.getBoundingClientRect();
    const beacon = $('.map-beacon',marker).getBoundingClientRect();
    const {width,height} = card.getBoundingClientRect();
    const gap = 14;
    const floor = Math.min(bounds.bottom,window.innerHeight) - gap;
    const ceiling = Math.max(bounds.top + gap, $('.bar')?.getBoundingClientRect().bottom ?? 0) + 6;
    const clamp = (value,min,max)=>Math.max(min,Math.min(max,value));
    const x = (beacon.left + beacon.right) / 2;
    const y = (beacon.top + beacon.bottom) / 2;
    const obstacles = [...markers,$('.city-dock',scene),$('.city-intro',scene),$('.city-continue',scene),$('.city-map-help',scene)]
      .map(element=>element.getBoundingClientRect());
    const candidates = [
      [pin.right + gap,y - height / 2],
      [pin.left - gap - width,y - height / 2],
      [x - width / 2,pin.top - gap - height],
      [x - width / 2,pin.bottom + gap]
    ].map(([left,top],index)=>{
      const fittedX = clamp(left,bounds.left + gap,bounds.right - gap - width);
      const fittedY = clamp(top,ceiling,floor - height);
      const overlap = obstacles.reduce((area,rect)=>area
        + Math.max(0,Math.min(fittedX + width,rect.right) - Math.max(fittedX,rect.left))
        * Math.max(0,Math.min(fittedY + height,rect.bottom) - Math.max(fittedY,rect.top)),0);
      // Prefer either side of the building when it leaves the other landmarks readable.
      const verticalPenalty = index < 2 ? 0 : width / 3;
      return {x:fittedX,y:fittedY,score:overlap + Math.abs(fittedX - left) + Math.abs(fittedY - top) + verticalPenalty};
    }).sort((a,b)=>a.score-b.score);
    card.style.left = `${candidates[0].x-bounds.left}px`;
    card.style.top = `${candidates[0].y-bounds.top}px`;
  }

  function closeCard(restoreFocus = false) {
    card.hidden = true;
    selectedId = undefined;
    syncSelection();
    if (restoreFocus) opener?.focus({preventScroll:true});
    opener = undefined;
  }

  function select(id, trigger, keyboard) {
    if (entering) return;
    if (id===selectedId) { closeCard(keyboard); return; }
    const place = places.find(item=>item.id===id);
    if (!place) return;
    opener = trigger;
    selectedId = id;
    $('span',card).textContent = place.type;
    $('h2',card).textContent = place.name;
    $('p',card).textContent = place.detail;
    entry.href = place.href;
    entry.dataset.destination = id;
    entry.firstChild.textContent = '走进'+place.short+' ';
    card.hidden = false;
    positionCard();
    syncSelection();
    if (keyboard) entry.focus({preventScroll:true});
    const image = new Image();
    image.src = roomAsset(id);
  }
  function enter(id,href){
    if(entering)return;
    const place=places.find(p=>p.id===id);if(!place)return;
    entering=true;
    travelIntoRoom(scene,place,signal,()=>{if(signal.aborted)return;document.body.dataset.roomArrival=id;location.hash=href||place.href;});
  }
  scene.addEventListener('click',event=>{
    const anchor=event.target.closest('a[data-destination]');
    if(anchor&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();enter(anchor.dataset.destination,anchor.hash);return;}
    const pick = event.target.closest('.city-landmark,[data-city-select]');
    if (pick) { select(pick.dataset.citySelect || pick.dataset.destination,pick,event.detail===0); return; }
    if (entering || card.hidden) return;
    if (event.target.closest('.city-place-close')) closeCard(true);
    else if (!card.contains(event.target)) closeCard(card.contains(document.activeElement));
  },{signal});
  document.addEventListener('keydown',event=>{
    if (event.key!=='Escape' || entering || card.hidden || event.defaultPrevented) return;
    if ($('dialog[open]') || $('.quick-nav[open]')) return;
    event.preventDefault();
    closeCard(true);
  },{signal});
  window.addEventListener('resize',positionCard,{signal});
  nextStep(signal).then(result=>{if(signal.aborted)return;const link=$('.city-continue',scene);link.href=result.href;link.dataset.destination=result.place;link.firstChild.textContent=result.label+' ';}).catch(()=>{});
}
