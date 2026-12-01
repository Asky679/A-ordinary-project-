import { currentUser } from './auth.js';
import { $, $$, chips, date, esc, showDialog } from './ui.js';

let selection;
const accountKey = () => {
  const user = currentUser();
  const id = user?.id ?? user?.username;
  return id == null ? '' : 'atelier-active-resume:' + id;
};

export function activeResumeId() {
  const key = accountKey();
  if (!key) return '';
  if (selection?.key === key) return selection.id;
  try { return localStorage.getItem(key) || ''; } catch { return ''; }
}

export function rememberResume(id) {
  const key = accountKey();
  if (!key) return;
  selection = { key, id: String(id ?? '') };
  try {
    if (selection.id) localStorage.setItem(key, selection.id);
    else localStorage.removeItem(key);
  } catch {}
}

function resumeLabel(item) {
  return [item.targetRole, item.ownerName].filter(Boolean).join(' · ') || '未命名简历';
}

function miniature(item) {
  return `<span class="archive-paper" aria-hidden="true">
    <strong>${esc(item.ownerName || '简历')}</strong><span>${esc(item.targetRole)}</span>
    ${item.skills?.length ? `<span class="archive-paper-section"><b>技能</b>${esc(item.skills.join(' · '))}</span>` : ''}
    ${(item.projects || []).slice(0,2).map(project => `<span class="archive-paper-section"><b>${esc(project.name)}</b>${esc(project.description || project.techStack)}</span>`).join('')}
    ${(item.experiences || []).slice(0,1).map(entry => `<span class="archive-paper-section"><b>${esc(entry.position || entry.company)}</b>${esc(entry.description)}</span>`).join('')}
  </span>`;
}

export function renderResumeGallery(root, items, currentId, { onSelect, onNew } = {}) {
  let index = Math.max(0, items.findIndex(item => String(item.id) === String(currentId)));
  root.innerHTML = `<section class="archive-gallery" aria-label="简历档案">
    ${items.length ? `<div class="archive-gallery-stage">
      <div class="archive-track" role="group" aria-label="简历预览，可拖动或使用方向键">
        ${items.map((item,i) => `<button class="archive-card" type="button" data-archive-index="${i}" aria-label="${esc(resumeLabel(item))}">${miniature(item)}</button>`).join('')}
      </div>
      ${items.length > 1 ? '<div class="archive-navigation"><button type="button" class="quiet" data-archive-step="-1" aria-label="上一份简历">←</button><span data-archive-position></span><button type="button" class="quiet" data-archive-step="1" aria-label="下一份简历">→</button></div>' : ''}
    </div>` : ''}
    <div class="archive-summary">
      <div data-archive-summary aria-live="polite"></div>
      ${items.length ? '<button class="button primary" type="button" data-archive-use>使用这份简历</button>' : ''}
      ${onNew ? '<button class="quiet" type="button" data-archive-new>新建简历</button>' : '<a class="quiet" href="#studio?work=1&new=1">新建或导入简历</a>'}
      ${items.length > 1 ? `<details class="archive-list"><summary>列表查找</summary><label>按名称筛选<input type="search" placeholder="姓名或目标岗位"></label><div>${items.map((item,i)=>`<button class="quiet" type="button" data-archive-list="${i}">${esc(resumeLabel(item))}</button>`).join('')}</div></details>` : ''}
    </div></section>`;
  const cards = $$('[data-archive-index]',root);
  const summary = $('[data-archive-summary]',root);
  if (!cards.length) {
    summary.innerHTML = '<h3>还没有简历</h3><p>新建或导入一份简历，就能带着它去匹配岗位、练习面试。</p>';
  }
  $('[data-archive-new]',root)?.addEventListener('click',onNew);
  if (!cards.length) return;
  const track = $('.archive-track',root);
  const steps = $$('[data-archive-step]',root);
  const position = $('[data-archive-position]',root);
  const list = $('.archive-list',root);
  let pointerStart;
  let ignoreClick = false;

  function select(next, focus = false) {
    index = Math.max(0, Math.min(cards.length - 1, next));
    track.style.removeProperty('--drag');
    cards.forEach((card,i) => {
      const offset = i - index;
      card.style.setProperty('--slot', Math.max(-3, Math.min(3, offset)));
      card.style.setProperty('--depth', Math.min(3, Math.abs(offset)));
      card.dataset.distant = String(Math.abs(offset) > 2);
      card.setAttribute('aria-pressed',String(i === index));
      card.tabIndex = i === index ? 0 : -1;
    });
    if (position) position.textContent = `${index + 1} / ${cards.length}`;
    steps.forEach(button => button.disabled = button.dataset.archiveStep === '-1' ? index === 0 : index === cards.length - 1);
    const item = items[index];
    summary.innerHTML = `<h3>${esc(item.targetRole || '未填写目标岗位')}</h3>
      <p>${esc([item.ownerName,item.city].filter(Boolean).join(' · '))}</p>
      ${item.updatedAt ? `<p class="archive-date">更新于 ${esc(date(item.updatedAt))}</p>` : ''}
      <div class="chips">${chips((item.skills || []).slice(0,4))}</div>`;
    if (focus) cards[index].focus({preventScroll:true});
  }

  track.addEventListener('click', event => {
    if (ignoreClick) { ignoreClick = false; return; }
    const card = event.target.closest('[data-archive-index]');
    if (card) select(Number(card.dataset.archiveIndex),true);
  });
  track.addEventListener('keydown',event => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    select({ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:cards.length-1}[event.key],true);
  });
  track.addEventListener('pointerdown',event => {
    if (event.button !== 0 || cards.length < 2) return;
    ignoreClick = false;
    pointerStart = event.clientX;
  });
  track.addEventListener('pointermove',event => {
    if (pointerStart == null || !event.buttons) return;
    const delta = event.clientX - pointerStart;
    if (Math.abs(delta) < 8 && !ignoreClick) return;
    ignoreClick = true;
    track.setPointerCapture(event.pointerId);
    track.dataset.dragging = 'true';
    track.style.setProperty('--drag', `${Math.max(-80,Math.min(80,delta/2))}px`);
  });
  function finishDrag(event) {
    if (pointerStart == null) return;
    const delta = event.clientX - pointerStart;
    pointerStart = undefined;
    delete track.dataset.dragging;
    select(event.type === 'pointerup' && Math.abs(delta) > 32 ? index - Math.sign(delta) : index);
  }
  track.addEventListener('pointerup',finishDrag);
  track.addEventListener('pointercancel',finishDrag);
  track.addEventListener('lostpointercapture',finishDrag);
  steps.forEach(button => button.addEventListener('click',() => {
    select(index + Number(button.dataset.archiveStep));
    if (button.disabled) cards[index].focus({preventScroll:true});
  }));
  $('[data-archive-use]',root).addEventListener('click',()=>onSelect(items[index]));
  list?.addEventListener('input',event => {
    const query = event.target.value.trim().toLowerCase();
    $$('[data-archive-list]',list).forEach(button => button.hidden = !button.textContent.toLowerCase().includes(query));
  });
  list?.addEventListener('click',event => {
    const button = event.target.closest('[data-archive-list]');
    if (button) select(Number(button.dataset.archiveList),true);
  });
  select(index);
}

export function showResumeGallery(items, id, callbacks) {
  const content = showDialog('选择简历', '<div class="archive-dialog-content"></div>');
  renderResumeGallery($('.archive-dialog-content',content),items,id,{
    onSelect(item) { $('#dialog').close(); callbacks.onSelect(item); },
    onNew: callbacks.onNew && (()=>{ $('#dialog').close(); callbacks.onNew(); })
  });
}

export function bindResumeChoice(select, items, signal, { onChange, showGeneric = false } = {}) {
  if (!items.length) return;
  const label = select.closest('label');
  const summary = document.createElement('div');
  summary.className = 'resume-context';
  summary.innerHTML = '<span class="resume-context-label">当前简历</span><strong></strong><button type="button" class="quiet">切换</button>';
  label.insertAdjacentElement('afterend',summary);
  label.hidden = true;
  const button = $('button',summary);
  if (showGeneric) {
    const generic = document.createElement('button');
    generic.type = 'button';
    generic.className = 'quiet';
    generic.textContent = '查看通用图谱';
    generic.onclick = () => { select.value = ''; update(); select.dispatchEvent(new Event('change')); };
    summary.append(generic);
  }
  function update() {
    const current = items.find(item=>String(item.id) === select.value);
    $('strong',summary).textContent = current ? resumeLabel(current) : showGeneric ? '通用图谱' : '请选择简历';
    button.textContent = current ? '切换' : '选择';
    button.setAttribute('aria-label',current ? '切换当前简历' : '选择当前简历');
  }
  button.addEventListener('click',()=>showResumeGallery(items,select.value,{
    onSelect(item) {
      if (signal.aborted) return;
      rememberResume(item.id);
      select.value = String(item.id);
      update();
      select.dispatchEvent(new Event('change'));
      onChange?.();
      button.focus({preventScroll:true});
    }
  }),{signal});
  select.addEventListener('change',update,{signal});
  update();
}
