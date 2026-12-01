// Keep real form values, replace only the operating-system dropdown surface.
export function holoSelect(select,signal) {
  if(select.dataset.holo||select.name==='resumeId')return;
  select.dataset.holo='true';select.classList.add('holo-native-select');select.tabIndex=-1;select.setAttribute('aria-hidden','true');
  const names={city:'城市',education:'学历',experience:'经验',sort:'城市结果排序',mode:'检索方式'};
  const id='holo-'+select.name,wrap=document.createElement('span');wrap.className='holo-select';
  const trigger=document.createElement('button');trigger.type='button';trigger.className='holo-select-trigger';trigger.setAttribute('role','combobox');trigger.setAttribute('aria-label',names[select.name]||select.name);trigger.setAttribute('aria-haspopup','listbox');trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls',id);
  const list=document.createElement('span');list.className='holo-select-options';list.id=id;list.role='listbox';list.setAttribute('aria-label',names[select.name]||select.name);list.hidden=true;
  wrap.append(trigger,list);select.after(wrap);
  let highlighted=select.selectedIndex;
  function close(){list.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.removeAttribute('aria-activedescendant');}
  function draw(){
    trigger.textContent=select.selectedOptions[0]?.textContent||'请选择';trigger.disabled=select.disabled;
    list.replaceChildren(...Array.from(select.options,(option,i)=>{
      const row=document.createElement('button');row.type='button';row.className='holo-select-option';row.role='option';row.id=id+'-'+i;row.tabIndex=-1;row.disabled=option.disabled;row.textContent=option.textContent;row.setAttribute('aria-selected',String(i===select.selectedIndex));
      row.addEventListener('pointermove',()=>highlight(i),{signal});row.addEventListener('click',()=>choose(i),{signal});return row;
    }));
  }
  function highlight(i){
    highlighted=Math.max(0,Math.min(select.options.length-1,i));
    [...list.children].forEach((row,n)=>row.dataset.highlighted=String(n===highlighted));
    trigger.setAttribute('aria-activedescendant',id+'-'+highlighted);
    const row=list.children[highlighted];
    if(row){if(row.offsetTop<list.scrollTop)list.scrollTop=row.offsetTop;else if(row.offsetTop+row.offsetHeight>list.scrollTop+list.clientHeight)list.scrollTop=row.offsetTop+row.offsetHeight-list.clientHeight;}
  }
  function open(){
    document.dispatchEvent(new CustomEvent('holo-select-open',{detail:wrap}));
    const bottom=select.closest('dialog')?.getBoundingClientRect().bottom??innerHeight;
    const above=bottom-trigger.getBoundingClientRect().bottom<Math.min(220,select.options.length*34+8)+12;
    list.style.top=above?'auto':'calc(100% + 5px)';list.style.bottom=above?'calc(100% + 5px)':'auto';
    list.hidden=false;trigger.setAttribute('aria-expanded','true');highlight(select.selectedIndex);
  }
  function choose(i){if(select.options[i]?.disabled)return;select.selectedIndex=i;select.dispatchEvent(new Event('change',{bubbles:true}));draw();close();trigger.focus({preventScroll:true});}
  trigger.addEventListener('click',()=>list.hidden?open():close(),{signal});
  trigger.addEventListener('keydown',event=>{
    if(['ArrowDown','ArrowUp','Home','End','Enter',' ','Escape'].includes(event.key)){
      if(event.key==='Escape'&&list.hidden)return;
      event.preventDefault();event.stopPropagation();
      if(event.key==='Escape'){close();return;}
      if(event.key==='Enter'||event.key===' '){if(list.hidden)open();else choose(highlighted);return;}
      if(list.hidden)open();
      highlight(event.key==='Home'?0:event.key==='End'?select.options.length-1:highlighted+(event.key==='ArrowDown'?1:-1));
    }else if(event.key==='Tab')close();
  },{signal});
  document.addEventListener('pointerdown',e=>{if(!wrap.contains(e.target))close();},{signal});
  document.addEventListener('holo-select-open',e=>{if(e.detail!==wrap)close();},{signal});
  select.addEventListener('change',draw,{signal});draw();
}
