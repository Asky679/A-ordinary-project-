import { request, download } from './api.js';
import { $, $$, esc, date, notify, task, confirmAction } from './ui.js';
import { filterDemo, dataKindLabel, currentUser } from './auth.js';
import { activeResumeId, rememberResume } from './resume-choice.js';
import { harborMotionEnabled, playHarborSequence } from './harbor-motion.js';

const tones=['slate','forest','moss','umber'];
const mod=(n,total)=>((n%total)+total)%total;
const title=item=>item.targetRole||'我的简历';
let toneCache;
function toneStore() {
  const user=currentUser(),key='atelier-book-covers:'+(user?.id??user?.username??'local');
  if(toneCache?.key!==key){let values={};try{const parsed=JSON.parse(localStorage.getItem(key)||'{}');if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))values=parsed;}catch{}toneCache={key,values};}
  return toneCache;
}
export function rememberBookTone(id,tone) {
  if(!id||!tones.includes(tone))return;
  const store=toneStore();store.values[String(id)]=tone;
  try{localStorage.setItem(store.key,JSON.stringify(store.values));}catch{}
}
function tone(item) {
  const saved=toneStore().values[String(item.id)];
  if(tones.includes(item._tone||saved))return item._tone||saved;
  const words=[item.targetRole,...(item.skills||[])].join(' ');
  if(/前端|交互|设计|UI|UX|figma|vue|react/i.test(words))return 'forest';
  if(/数据|算法|分析|python|SQL|机器学习/i.test(item.targetRole||''))return 'moss';
  if(/开发|软件|工程|Java|后端|架构|程序/i.test(words))return /应用|移动|客户端/.test(item.targetRole||'')?'umber':'slate';
  return 'umber';
}
function coverTitle(item) {
  const value=title(item),parts=value.match(/^([A-Za-z][A-Za-z0-9.+# /-]*?)\s+([\u3400-\u9fff].*)$/);
  return parts?`<span class="book-title-prefix">${esc(parts[1])}</span> <span>${esc(parts[2])}</span>`:esc(value);
}
function ornament(style) {
  const paths={
    slate:'M50 20C35 32 34 40 50 50C66 40 65 32 50 20ZM50 80C35 68 34 60 50 50C66 60 65 68 50 80ZM20 50C32 35 40 34 50 50C40 66 32 65 20 50ZM80 50C68 35 60 34 50 50C60 66 68 65 80 50ZM50 8V18M50 82V92M8 50H18M82 50H92',
    forest:'M50 16C14 24 14 76 50 85C86 76 86 24 50 16ZM50 28V73M50 42C32 43 31 28 35 27C48 28 50 37 50 42ZM50 55C68 55 69 39 65 38C52 39 50 49 50 55ZM50 67C32 67 31 51 35 50C48 51 50 61 50 67Z',
    moss:'M50 9L88 50L50 91L12 50ZM50 22L76 50L50 78L24 50ZM50 35L63 50L50 65L37 50ZM7 50H20M80 50H93M50 3V16M50 84V97',
    umber:'M50 14C14 14 14 86 50 86C86 86 86 14 50 14ZM50 22C24 22 24 78 50 78C76 78 76 22 50 22ZM36 50H64M50 36V64M10 10C25 8 25 25 10 25M90 10C75 8 75 25 90 25M10 90C25 92 25 75 10 75M90 90C75 92 75 75 90 75'
  };
  return `<svg class="book-art" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width=".7" aria-hidden="true"><path d="${paths[style]}"></path></svg>`;
}
function cover(item) {
  const style=tone(item),year=String(item.updatedAt||item.createdAt||'').slice(0,4);
  return `<span class="book-volume" data-tone="${style}"><span class="book-spine" aria-hidden="true"></span><span class="book-back" aria-hidden="true"></span>
    <span class="book-face">${ornament(style)}${item._blank?'':`<span class="book-lettering"><span class="book-imprint">个人履历<i>PRIVATE COLLECTION</i></span><strong class="book-title">${coverTitle(item)}</strong><span class="book-owner">${esc(item.ownerName||'未填写姓名')}</span></span><span class="book-colophon"><span>${esc(item.city||'求职档案')}</span><span>${esc(year)}</span></span>`}</span>
    <span class="book-pages" aria-hidden="true"></span><span class="book-top" aria-hidden="true"></span></span>`;
}
function paper(item) {
  return `<header><span>RESUME / 简历内容</span><h2>${esc(item.ownerName||'未填写姓名')}</h2><p>${esc([item.targetRole,item.city].filter(Boolean).join(' · '))}</p></header>
    ${item.school?`<section><h3>教育背景</h3><p>${esc([item.school,item.major,item.education].filter(Boolean).join(' · '))}</p></section>`:''}
    <section><h3>专业技能</h3><p>${esc((item.skills||[]).join(' / ')||'尚未填写技能，可打开编辑补充。')}</p></section>
    <section><h3>项目经历</h3>${item.projects?.length?item.projects.map(row=>`<h4>${esc(row.name||'未命名项目')}</h4><p>${esc(row.description||row.techStack||'尚未填写内容')}</p>`).join(''):'<p class="book-unfilled">尚未填写项目经历</p>'}</section>
    ${item.experiences?.length?`<section><h3>工作与实习</h3>${item.experiences.map(row=>`<h4>${esc([row.company,row.position].filter(Boolean).join(' · '))}</h4><p>${esc(row.description)}</p>`).join('')}</section>`:''}
    ${item.selfEvaluation?`<section><h3>个人概述</h3><p>${esc(item.selfEvaluation)}</p></section>`:''}`;
}

export async function resumeBookshelf(root,signal) {
  root.innerHTML=`<section class="workspace bookshelf-room" aria-labelledby="bookshelf-title">
    <img class="bookshelf-scene" src="/atelier/visuals/studio-shelf-view-v1.png" alt="琥珀灯下排满深色精装书的一层木质书架" fetchpriority="high">
    <header class="bookshelf-heading"><div><a class="shelf-back" href="#studio">← 回到工作室</a><span class="shelf-eyebrow">YOUR CAREER, IN VOLUMES</span><h1 id="bookshelf-title">简历书架</h1></div><nav class="bookshelf-tools" aria-label="藏书操作"><label class="shelf-search"><span>查找简历</span><input type="search" placeholder="姓名 / 求职方向" aria-label="查找简历"></label><a href="#studio?work=1&new=1">＋ 新建 / 导入</a></nav></header>
    <div class="bookshelf-stage" role="region" aria-roledescription="轮播" aria-label="简历书架，左右方向键或拖动浏览"><div class="bookshelf-track"></div><div class="bookshelf-empty" role="status">正在整理你的藏书…</div></div>
    <footer class="bookshelf-footer"><div class="shelf-instruction"><span aria-hidden="true">↔</span> 悬停让位 · 点击取书 · 拖动浏览</div><div class="shelf-selection" aria-live="polite" aria-atomic="true"></div><div class="shelf-navigation"><button type="button" data-shelf-step="-1" aria-label="上一本简历">←</button><span class="shelf-count"></span><button type="button" data-shelf-step="1" aria-label="下一本简历">→</button></div></footer>
    <dialog class="shelf-book-dialog" aria-label="简历书本详情"><button class="shelf-close" type="button" aria-label="把书放回书架">×</button><div class="shelf-open-layout"><div class="shelf-open-cover"></div><div class="shelf-open-page"><div class="shelf-paper-content"></div><footer class="shelf-book-actions"><a class="shelf-edit" href="#studio?work=1">打开编辑 ↗</a><button class="shelf-export" type="button">导出 PDF ↓</button><button class="shelf-delete" type="button">删除</button></footer><p class="shelf-book-status" role="status"></p><span class="shelf-turn-shadow" aria-hidden="true"></span></div></div></dialog></section>`;
  const room=$('.bookshelf-room',root),track=$('.bookshelf-track',root),stage=$('.bookshelf-stage',root),filter=$('.shelf-search input',root);
  const dialog=$('.shelf-book-dialog',root),rig=$('.shelf-open-layout',root),hero=$('.shelf-open-cover',root),page=$('.shelf-open-page',root),content=$('.shelf-paper-content',root),turnShadow=$('.shelf-turn-shadow',root);
  const selection=$('.shelf-selection',root),status=$('.shelf-book-status',root),steps=$$('[data-shelf-step]',root);
  let items=[],visible=[],catalogue=[],index=0,offset=0,animation,busy=false,start,pointerId,pressedBook,dragged=false,selected,source,revealed,pending,hoverTimer,leaveTimer,holdBounds;
  const jobs=new Set(),pitch=()=>stage.clientWidth/6;
  // Zero velocity and acceleration at both ends; no spring or overshoot.
  const settleEase=p=>p*p*p*(p*(p*6-15)+10);
  const current=()=>$('[data-current="true"]',track);
  const record=book=>catalogue[Number(book?.dataset.catalogue)];
  function summary(item=record(current())||catalogue[index],position=true) {
    if(!item){selection.textContent='';$('.shelf-count',root).textContent='0 份简历';return;}
    if(item._blank){selection.innerHTML='<strong>空白精装书</strong><span>放入一份简历后，这里才会出现你的书名。</span>';if(position)$('.shelf-count',root).textContent=items.length?'空白书位':'0 份简历';return;}
    selection.innerHTML=`<strong>${esc(title(item))}</strong><span>${esc(item.ownerName||'未填写姓名')}<i>·</i>${esc(item.city||'未填写城市')}<i>·</i>${date(item.updatedAt)} 更新${activeResumeId()===String(item.id)?'<b>当前使用</b>':''}</span>`;
    if(position)$('.shelf-count',root).textContent=`${visible.indexOf(item)+1} / ${visible.length}`;
  }
  function clearReveal(reset=true) {
    clearTimeout(hoverTimer);clearTimeout(leaveTimer);leaveTimer=null;pending=null;revealed=null;holdBounds=null;
    $$('.shelf-book',track).forEach(book=>{book.classList.remove('is-revealed');book.style.setProperty('--spread','0px');});
    if(reset)summary();
  }
  function reveal(book) {
    clearTimeout(hoverTimer);clearTimeout(leaveTimer);leaveTimer=null;pending=null;
    if(!book?.isConnected||busy||dragged||signal.aborted)return;
    if(revealed===book)return;
    const slot=Number(book.dataset.slot),width=$('.book-volume',book).offsetWidth,stageBounds=stage.getBoundingClientRect();
    const base=stage.clientWidth/2+slot*pitch()+offset;
    const centre=Math.max(width/2+24,Math.min(stage.clientWidth-width/2-24,base)),bias=centre-base;
    const space=Math.max(44,(width-pitch())/2+18);
    revealed=book;
    // Use layout coordinates, never the book's in-flight transformed rectangle.
    const top=stageBounds.top+book.offsetParent.offsetTop+book.offsetTop;
    holdBounds={left:stageBounds.left+Math.min(base-pitch()/2,centre-width/2)-14,right:stageBounds.left+Math.max(base+pitch()/2,centre+width/2)+14,top:top-14,bottom:top+book.offsetHeight+14};
    $$('.shelf-book',track).forEach(other=>{
      const diff=Number(other.dataset.slot)-slot;
      other.classList.toggle('is-revealed',other===book);
      other.style.setProperty('--spread',(bias+(diff===0?0:Math.sign(diff)*space))+'px');
    });
    summary(record(book),false);
  }
  function hoverBook(x,y) {
    const bounds=stage.getBoundingClientRect(),row=$('.bookshelf-row',track);
    if(!row)return null;
    // A stationary hit plane prevents moving covers from chasing the pointer.
    return $$('.shelf-book',track).find(book=>{
      const centre=bounds.left+stage.clientWidth/2+Number(book.dataset.slot)*pitch()+offset+parseFloat(book.style.getPropertyValue('--spread')||0);
      const top=bounds.top+row.offsetTop+book.offsetTop;
      return x>=centre-pitch()/2&&x<centre+pitch()/2&&y>=top&&y<=top+book.offsetHeight;
    });
  }
  function scheduleLeave() {
    clearTimeout(hoverTimer);pending=null;
    if(!leaveTimer)leaveTimer=setTimeout(()=>{leaveTimer=null;clearReveal();},110);
  }
  function markCurrent(book) {
    $$('.shelf-book',track).forEach(other=>{const active=other===book;other.dataset.current=String(active);other.tabIndex=active?0:-1;other.setAttribute('aria-hidden',String(!active));});
    summary(record(book));
  }
  function rebuildCatalogue() {
    const keyword=filter.value.trim().toLowerCase();
    visible=items.filter(item=>[item.ownerName,item.targetRole,item.city,item.school,...(item.skills||[]),...(item.projects||[]).map(row=>row.name)].join(' ').toLowerCase().includes(keyword));
    catalogue=[...visible];
    if(!keyword){const used=new Set(items.map(tone));const choices=[...tones.filter(t=>!used.has(t)),...tones];let i=0;while(catalogue.length<4){const style=choices[i++];catalogue.push({id:'@cover:'+style,_blank:true,_tone:style,skills:[]});}}
    index=catalogue.length?mod(index,catalogue.length):0;
  }
  function stopSlide() {animation?.kill();animation=null;offset=0;busy=false;stage.classList.remove('is-browsing');}
  function draw() {
    stopSlide();clearReveal(false);
    $('.bookshelf-empty',root).hidden=Boolean(catalogue.length);
    if(!catalogue.length){track.innerHTML='';$('.bookshelf-empty',root).textContent='没有找到这份简历，试试姓名或求职方向。';summary();steps.forEach(button=>button.disabled=true);return;}
    const reach=Math.ceil(stage.clientWidth/pitch()/2)+6;
    track.innerHTML=`<div class="bookshelf-row" data-row="0" role="group" aria-label="简历书架">${Array.from({length:reach*2+1},(_,i)=>i-reach).map(slot=>{
      const n=mod(index+slot,catalogue.length),item=catalogue[n],depth=Math.max(44,Math.min(78,innerHeight*.075))+(n%3)*3;
      const width=Math.max(220,Math.min(290,innerHeight*.27)),radius=Math.hypot(width,depth);
      const angle=Math.min(86,(Math.atan2(depth,width)+Math.acos(Math.min(.98,pitch()*.92/radius)))*180/Math.PI);
      const closedX=-width*Math.cos(angle*Math.PI/180)/2;
      return `<button class="shelf-book" type="button" data-row="0" data-slot="${slot}" data-catalogue="${n}" data-resume="${item._blank?'':esc(item.id)}" data-empty="${Boolean(item._blank)}" data-current="${slot===0}" tabindex="${slot===0?0:-1}" ${slot===0?'':'aria-hidden="true"'} style="--slot:${slot};--book-step:${pitch()}px;--depth:${depth}px;--closed-angle:${angle}deg;--closed-x:${closedX}px;--height:${94+(n%3)*2.5}%;--spread:0px" aria-label="${item._blank?'空白精装书，放入简历':'取下简历：'+esc(item.ownerName)+'，'+esc(title(item))}">${cover(item)}</button>`;
    }).join('')}</div>`;
    summary();steps.forEach(button=>button.disabled=catalogue.length<2);
  }
  function shift(amount,focus=false) {
    if(catalogue.length<2||dialog.open||busy||signal.aborted)return;
    const direction=Math.max(-8,Math.min(8,amount+(focus?Number(current()?.dataset.slot||0):0))),wasFocused=document.activeElement?.classList.contains('shelf-book');
    clearReveal();busy=true;stage.classList.add('is-browsing');
    const finish=()=>{index=mod(index+direction,catalogue.length);draw();if(focus||wasFocused)current()?.focus({preventScroll:true});};
    if(!harborMotionEnabled()){finish();return;}
    const state={x:offset},row=$('.bookshelf-row',track);
    animation=gsap.to(state,{x:-direction*pitch(),duration:.64,ease:'power3.out',onUpdate:()=>row.style.setProperty('--shelf-drag',state.x+'px'),onComplete:finish});
  }
  function timeline(done) {
    const job=gsap.timeline({onComplete:()=>{jobs.delete(job);done?.();}});jobs.add(job);return job;
  }
  function pageReady(ready) {
    page.inert=!ready;
    $$('button',page).forEach(button=>{button.disabled=!ready||button.getAttribute('aria-busy')==='true';});
    $$('a',page).forEach(anchor=>{if(ready)anchor.removeAttribute('aria-disabled');else anchor.setAttribute('aria-disabled','true');});
  }
  function closeBook(animate=true) {
    if(!dialog.open||busy)return;
    jobs.forEach(job=>job.kill());jobs.clear();busy=true;
    pageReady(false);
    const wasOpening=dialog.dataset.phase==='extracting';dialog.dataset.phase='closing';
    const finish=()=>{dialog.close();busy=false;pageReady(true);dialog.dataset.phase='closed';if(source?.isConnected){delete source.dataset.extracted;source.focus({preventScroll:true});}else clearReveal();};
    if(!animate||!harborMotionEnabled()){finish();return;}
    const bounds=source?.querySelector('.book-face')?.getBoundingClientRect(),target=dialog.getBoundingClientRect(),half=rig.offsetWidth/2;
    const job=timeline(finish),returnAt=wasOpening?0:.6;
    if(!wasOpening){job.to(hero,{rotationY:0,duration:.6,ease:settleEase},0).to(rig,{x:-half/2,y:0,scaleX:1,scaleY:1,duration:.6,ease:settleEase},0).to(turnShadow,{opacity:.35,duration:.5},0);}
    job.to(rig,{x:bounds?bounds.x-target.x-half:0,y:bounds?bounds.y-target.y:0,scaleX:bounds?bounds.width/half:.5,scaleY:bounds?bounds.height/rig.offsetHeight:.5,duration:.54,ease:settleEase},returnAt);
  }
  function openBook(book) {
    if(busy||dragged||dialog.open)return;
    selected=record(book);if(!selected)return;
    markCurrent(book);reveal(book);source=book;
    const from=$('.book-face',book).getBoundingClientRect();
    const volume=$('.book-volume',book);
    dialog.style.setProperty('--spread-ratio',String(2*volume.offsetWidth/volume.offsetHeight));
    hero.innerHTML=cover(selected)+`<span class="shelf-cover-lining" data-tone="${tone(selected)}">${ornament(tone(selected))}${selected._blank?'':`<span class="shelf-owner-plate"><small>EX LIBRIS</small><strong>${esc(selected.ownerName||'个人藏书')}</strong><span>${esc(title(selected))}</span></span>`}</span>`;
    hero.removeAttribute('style');rig.removeAttribute('style');page.removeAttribute('style');turnShadow.removeAttribute('style');
    dialog.classList.toggle('is-empty-book',Boolean(selected._blank));
    $('.shelf-book-actions',dialog).hidden=Boolean(selected._blank);
    if(selected._blank){
      content.innerHTML=`<header><span>YOUR NEXT VOLUME</span><h2>把简历放进这本书</h2><p>封面暂时留白，放入简历后才会显示真实书名和内容。</p></header><a class="shelf-add-resume" href="#studio?work=1&new=1&cover=${tone(selected)}">新建 / 导入简历 ↗</a>${items.length?`<section class="shelf-bind-list"><h3>或选择已保存的简历</h3>${items.map(item=>`<button type="button" data-bind-resume="${esc(item.id)}"><strong>${esc(title(item))}</strong><span>${esc(item.ownerName)} · ${esc(item.city)}</span><b aria-hidden="true">↗</b></button>`).join('')}</section>`:''}`;
      status.textContent='空白封皮 · 不计入已保存简历数量';
    }else{
      content.innerHTML=paper(selected);$('.shelf-edit',dialog).href='#studio?work=1&resume='+encodeURIComponent(selected.id);
      status.textContent=`${dataKindLabel(selected)} · 更新于 ${date(selected.updatedAt)}`;
    }
    dialog.showModal();content.scrollTop=0;$('.shelf-close',dialog).focus({preventScroll:true});pageReady(false);
    source.dataset.extracted='true';
    if(harborMotionEnabled()){
      const target=dialog.getBoundingClientRect(),half=rig.offsetWidth/2,x=from.x-target.x-half,y=from.y-target.y;
      dialog.dataset.phase='extracting';
      timeline(()=>{pageReady(true);dialog.dataset.phase='open';})
        .set(rig,{x,y,scaleX:from.width/half,scaleY:from.height/rig.offsetHeight})
        .set(hero,{rotationY:0},0).set(turnShadow,{opacity:.35},0)
        .to(rig,{x:-half/2,y:0,scaleX:1,scaleY:1,duration:.63,ease:settleEase},0)
        .call(()=>{dialog.dataset.phase='opening';},[],.63)
        .to(hero,{rotationY:-176,duration:.8,ease:settleEase},.63)
        .to(rig,{x:0,duration:.8,ease:settleEase},.63)
        .call(()=>pageReady(true),[],1.05)
        .to(turnShadow,{opacity:0,duration:.75,ease:'power2.out'},.68);
    }else{hero.style.transform='rotateY(-176deg)';turnShadow.style.opacity='0';pageReady(true);dialog.dataset.phase='open';}
  }
  track.addEventListener('click',event=>{const book=event.target.closest('.shelf-book');if(book)openBook(book);});
  track.addEventListener('focusin',event=>{const book=event.target.closest('.shelf-book');if(book&&!dialog.open){markCurrent(book);reveal(book);}});
  stage.addEventListener('pointermove',event=>{
    if(dialog.open||busy)return;
    if(start!=null){
      offset=Math.max(-pitch()*8,Math.min(pitch()*8,event.clientX-start));
      if(Math.abs(offset)>7){clearReveal();dragged=true;stage.setPointerCapture(event.pointerId);stage.classList.add('is-dragging');$('.bookshelf-row',track).style.setProperty('--shelf-drag',offset+'px');}return;
    }
    if(revealed&&holdBounds&&event.clientX>=holdBounds.left&&event.clientX<=holdBounds.right&&event.clientY>=holdBounds.top&&event.clientY<=holdBounds.bottom){clearTimeout(hoverTimer);clearTimeout(leaveTimer);pending=null;leaveTimer=null;return;}
    const book=hoverBook(event.clientX,event.clientY);
    if(book){clearTimeout(leaveTimer);leaveTimer=null;if(pending!==book){clearTimeout(hoverTimer);pending=book;hoverTimer=setTimeout(()=>reveal(book),80);}}
    else scheduleLeave();
  });
  stage.addEventListener('pointerleave',()=>{if(!dialog.open&&start==null)scheduleLeave();});
  stage.addEventListener('pointerdown',event=>{
    if(event.button!==0||busy||dialog.open||catalogue.length<2||!event.target.closest('.bookshelf-row'))return;
    start=event.clientX;pointerId=event.pointerId;pressedBook=event.target.closest('.shelf-book');dragged=false;
  });
  stage.addEventListener('pointerup',event=>{
    if(start==null||pointerId!==event.pointerId)return;
    start=null;stage.classList.remove('is-dragging');if(stage.hasPointerCapture(event.pointerId))stage.releasePointerCapture(event.pointerId);
    if(dragged){const n=Math.abs(offset)>pitch()*.3?Math.sign(-offset)*Math.max(1,Math.round(Math.abs(offset)/pitch())):0;if(n)shift(n);else draw();setTimeout(()=>dragged=false,0);}
    else if(pressedBook?.isConnected)openBook(pressedBook);
    pressedBook=null;
  });
  stage.addEventListener('pointercancel',()=>{start=null;dragged=false;stage.classList.remove('is-dragging');draw();});
  stage.addEventListener('keydown',event=>{
    if(event.key==='Enter'||event.key===' '){event.preventDefault();if(busy&&animation)animation.progress(1);const book=event.target.closest('.shelf-book');if(!busy)openBook(book?.isConnected?book:current());return;}
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();shift(event.key==='ArrowRight'?1:-1,true);}
    if(event.key==='Home'&&catalogue.length){event.preventDefault();index=0;draw();current()?.focus({preventScroll:true});}
  });
  steps.forEach(button=>button.addEventListener('click',()=>shift(Number(button.dataset.shelfStep))));
  let wheel=0;
  stage.addEventListener('wheel',event=>{
    if(!event.target.closest('.bookshelf-row')||catalogue.length<2||dialog.open)return;
    event.preventDefault();if(busy)return;wheel+=Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY;
    if(Math.abs(wheel)>35){shift(Math.sign(wheel));wheel=0;}
  },{passive:false});
  filter.addEventListener('input',()=>{index=0;rebuildCatalogue();draw();});
  content.addEventListener('click',event=>{
    const button=event.target.closest('[data-bind-resume]');if(!button||!selected?._blank)return;
    const item=items.find(row=>String(row.id)===button.dataset.bindResume);if(!item)return;
    rememberBookTone(item.id,tone(selected));closeBook(false);rebuildCatalogue();index=catalogue.indexOf(item);draw();current()?.focus({preventScroll:true});notify('已为这份简历换上所选封皮。');
  });
  $('.shelf-close',dialog).addEventListener('click',()=>closeBook());
  dialog.addEventListener('cancel',event=>{event.preventDefault();closeBook();});
  dialog.addEventListener('click',event=>{if(event.target===dialog){const b=dialog.getBoundingClientRect();if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom)closeBook();}});
  $('.shelf-edit',dialog).addEventListener('click',()=>{if(!selected?._blank)rememberResume(selected.id);});
  const exportButton=$('.shelf-export',dialog);
  exportButton.addEventListener('click',task(exportButton,async()=>{
    const item=selected;if(!item||item._blank)return;status.textContent='正在生成 PDF…';
    const blob=await request('/resumes/'+encodeURIComponent(item.id)+'/pdf',{file:true,signal});if(signal.aborted)return;
    if(!(blob instanceof Blob)||!blob.type.includes('pdf'))throw new Error('当前服务未返回 PDF，请稍后重试。');
    download(blob,(item.ownerName||'简历')+'-'+title(item)+'.pdf');if(selected===item)status.textContent='PDF 已导出';
  },cause=>{status.textContent=cause.message;}));
  const deleteButton=$('.shelf-delete',dialog);
  deleteButton.addEventListener('click',task(deleteButton,async()=>{
    const item=selected;if(!item||item._blank)return;
    if(!await confirmAction('确认删除「'+(item.ownerName||'')+' · '+title(item)+'」？删除后无法恢复。')||signal.aborted)return;
    await request('/resumes/'+encodeURIComponent(item.id),{method:'DELETE',signal});if(signal.aborted)return;
    if(activeResumeId()===String(item.id))rememberResume('');
    index=Math.max(0,Math.min(catalogue.indexOf(item),items.length-2));
    items=items.filter(row=>row!==item);dialog.close();rebuildCatalogue();draw();notify('这份简历已从书架移除。');(current()||filter).focus({preventScroll:true});
  },cause=>{status.textContent=cause.message;}));
  const observer=new ResizeObserver(()=>{if(catalogue.length&&!dialog.open){const focused=track.contains(document.activeElement);draw();if(focused)current()?.focus({preventScroll:true});}});observer.observe(stage);
  const settle=()=>{if(!harborMotionEnabled()){animation?.progress(1);jobs.forEach(job=>job.progress(1));}};
  document.addEventListener('atelier-motion-change',settle,{signal});document.addEventListener('visibilitychange',settle,{signal});
  signal.addEventListener('abort',()=>{clearTimeout(hoverTimer);clearTimeout(leaveTimer);animation?.kill();jobs.forEach(job=>job.kill());observer.disconnect();if(dialog.open)dialog.close();},{once:true});
  items=filterDemo(await request('/resumes',{signal}));if(signal.aborted)return;
  rebuildCatalogue();index=Math.max(0,catalogue.findIndex(item=>String(item.id)===activeResumeId()));draw();
  playHarborSequence(room,tl=>tl.from(track,{opacity:.35,duration:.6}),signal);
}
