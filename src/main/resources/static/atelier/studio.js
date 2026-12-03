import { request, params, download } from './api.js';
import { $, $$, esc, text, date, chips, empty, error, options, link, notify, task, showDialog, confirmAction } from './ui.js';
import { learning } from './practice.js?v=story-memory-1';
import { filterDemo, dataKindLabel } from './auth.js';
import { harborMotionEnabled, playHarborSequence, turnHarborPaper } from './harbor-motion.js';
import { activeResumeId, rememberResume, renderResumeGallery, showResumeGallery } from './resume-choice.js';
import { resumeBookshelf, rememberBookTone } from './resume-bookshelf.js?v=6';

const profile = [
  ['ownerName','姓名','text',true],['targetRole','目标岗位','text',true],['city','城市'],
  ['phone','电话','tel'],['email','邮箱','email']
];
const school = [
  ['school','院校'],['major','专业'],['education','学历'],['graduationYear','毕业年份','number'],
  ['educationCategory','学历类别'],['duration','学制'],['studyMode','学习形式'],
  ['college','学院'],['department','系'],['enrollmentDate','入学日期'],
  ['studentStatus','学籍状态'],['expectedGraduationDate','预计毕业日期']
];
const groups = {
  projects: { name:'项目经历', fields:[['name','项目名称','text',true],['role','我的角色'],['techStack','技术栈'],['description','负责内容','textarea'],['challenge','遇到的挑战','textarea'],['highlight','结果或亮点','textarea']] },
  experiences: { name:'工作与实习', fields:[['company','组织或公司'],['position','岗位'],['period','时间'],['description','工作内容','textarea'],['achievement','成果','textarea']] }
};
const sections = [
  ['profile','个人资料'],['school','教育背景'],['skills','技能'],['projects','项目经历'],
  ['experiences','工作与实习'],['selfEvaluation','个人概述']
];
let draft = {};
let currentId = '';
let saved = [];

function field([key,label,type='text',required=false], data, prefix='') {
  const attrs = `name="${prefix+key}" ${required?'required':''}`;
  return `<label>${label}${type==='textarea'
    ? `<textarea ${attrs} rows="3">${esc(data[key])}</textarea>`
    : `<input ${attrs} type="${type}" value="${esc(data[key])}">`}</label>`;
}

function group(key, values) {
  const item = groups[key];
  return `<div class="split"><h3>${item.name}</h3><button class="quiet" type="button" data-add="${key}">＋ 添加</button></div><div class="stack">${(values || []).map((row,i)=>
    `<fieldset class="group"><legend>${item.name} ${i+1}</legend><div class="fields">${item.fields.map(spec=>field(spec,row,`${key}.${i}.`)).join('')}</div><button class="quiet" type="button" data-remove="${key}:${i}">移除这一项</button></fieldset>`).join('')}</div>`;
}

function getDraft(form) {
  const values = new FormData(form);
  const data = {rawText:draft.rawText || ''};
  [...profile,...school].forEach(([key])=>data[key]=String(values.get(key) ?? '').trim());
  data.graduationYear = data.graduationYear ? Number(data.graduationYear) : null;
  data.skills = [...new Set(String(values.get('skills') || '').split(/[,，;；、\n]/).map(s=>s.trim()).filter(Boolean))];
  data.selfEvaluation = String(values.get('selfEvaluation') || '').trim();
  for (const [key,item] of Object.entries(groups)) {
    data[key]=(draft[key] || []).map((_,i)=>Object.fromEntries(item.fields.map(([name])=>
      [name,String(values.get(`${key}.${i}.${name}`) || '').trim()])));
  }
  return data;
}

export async function studio(root, signal, query) {
  if (query.has('library')) return resumeBookshelf(root,signal);
  const requestedResume = query.get('resume');
  root.innerHTML = `<div class="workspace">${empty('正在打开简历档案')}</div>`;
  const items = filterDemo(await request('/resumes',{signal}));
  if (signal.aborted) return;
  const selected = query.has('new') ? null : items.find(item=>String(item.id)===(requestedResume || activeResumeId()));
  if (items.length && !selected && !query.has('new')) {
    root.innerHTML = '<div class="workspace archive-entry"><h2 tabindex="-1">选一份简历，开始准备</h2><div></div></div>';
    $('.archive-entry > h2',root).focus({preventScroll:true});
    renderResumeGallery($('.archive-entry > div',root),items,'',{
      onSelect(item) {
        rememberResume(item.id);
        history.replaceState(history.state,'','#studio?work=1');
        openEditor(root,signal,items,item,query.get('chapter'));
        $('#resume-form input',root)?.focus({preventScroll:true});
      },
      onNew() { openEditor(root,signal,items); $('#resume-form input',root)?.focus({preventScroll:true}); }
    });
    return;
  }
  if (selected && requestedResume) rememberResume(selected.id);
  openEditor(root,signal,items,selected,query.get('chapter'));
}

function openEditor(root, signal, items, selected, initialChapter) {
  const requestedCover=new URLSearchParams(location.hash.split('?')[1]).get('cover');
  saved = items;
  currentId = selected ? String(selected.id) : '';
  draft = selected || {};
  let activeChapter = sections.some(([key])=>key===initialChapter) ? initialChapter : 'profile';
  let dirty = false;
  root.innerHTML = `
    <section class="workspace studio-layout computer-desk" aria-label="窗边简历文档编辑台">
      <div class="computer-room-view" aria-hidden="true"><img src="/atelier/visuals/studio-seated-view-v1.png" alt="" fetchpriority="high"></div>
      <div class="computer-monitor"><div class="computer-screen">
      <div class="panel studio-editor-panel">
        <header class="document-titlebar"><span class="document-app-icon" aria-hidden="true">W</span><strong id="document-title">我的简历</strong><span class="document-file-kind">简历文档</span><nav class="document-window-nav" aria-label="离开电脑"><a href="#home">城市地图</a><a href="#studio" class="document-room-back">离开电脑 ↗</a></nav></header>
        <div class="studio-toolbar">
          <div class="studio-topbar">
            <button class="quiet studio-current" id="resume-archive" type="button">选择简历</button>
            <button class="quiet" id="import-resume" type="button">导入</button>
            <details class="studio-menu"><summary>简历工具</summary><div class="paper-tools" id="resume-tools"></div></details>
            <button class="quiet" id="studio-open-proof" type="button" aria-haspopup="dialog" aria-controls="studio-proof-drawer">看校样</button>
            <button class="button primary" id="resume-save" type="submit" form="resume-form">保存简历</button>
            <span class="studio-save-status" role="status"></span>
            <a class="studio-next" id="studio-next" href="#jobs?work=1" hidden>查看匹配岗位 →</a>
          </div>
        </div>
        <div class="studio-edit-grid">
          <nav class="studio-index" aria-label="简历章节"><div class="document-nav-heading">导航<span>文档章节</span></div>${sections.map(([key,label],i)=>`<button type="button" data-jump="${key}" aria-controls="chapter-${key}"><span class="chapter-number">${String(i+1).padStart(2,'0')}</span><span>${label}</span><i class="chapter-filled" aria-hidden="true"></i></button>`).join('')}<p class="document-nav-note">从一段真实经历开始，<br>慢慢写清你的可能。</p></nav>
          <div class="document-canvas" tabindex="-1" aria-label="可编辑的简历文档"><div class="document-ruler" aria-hidden="true"><span>0</span><span>2</span><span>4</span><span>6</span><span>8</span><span>10</span><span>12</span><span>14</span><span>16</span></div><div id="resume-editor"></div><p class="document-page-end">文档结束 · 每次修改后记得保存</p></div>
        </div>
        <footer class="document-statusbar"><span id="document-current-chapter">个人资料</span><span id="document-completion"></span><span>中文 · A4 文档</span></footer>
      </div>
      <aside aria-labelledby="studio-preview-title" id="studio-preview" tabindex="-1"><div class="proof-view-label"><h2 id="studio-preview-title">实时校样</h2><span aria-hidden="true">A4</span></div><div class="paper-format" role="group" aria-label="预览版式">
      <button class="quiet" type="button" data-format="editorial">简洁</button><button class="quiet" type="button" data-format="formal">正式</button><button class="quiet" type="button" data-format="english">英文标题</button>
      </div><div class="paper" id="resume-paper"></div></aside>
      <dialog id="studio-proof-drawer" aria-labelledby="studio-preview-title"><button class="quiet" type="button" id="studio-close-proof">关闭校样</button></dialog>
      </div></div>
    </section>`;
  // Keep the same navigation control, now inside the computer's software chrome.
  const quickNav = $('.quick-nav');
  if (quickNav) {
    const origin = document.createComment('document navigation return point');
    quickNav.before(origin);
    $('.document-window-nav',root).prepend(quickNav);
    signal.addEventListener('abort',()=>origin.replaceWith(quickNav),{once:true});
  }
  const select = $('#resume-archive',root), editor = $('#resume-editor',root);
  const paper = $('#resume-paper',root), tools = $('#resume-tools',root), save = $('#resume-save',root);
  const previewPane = $('#studio-preview',root), index = $('.studio-index',root);
  const canvas = $('.document-canvas',root);
  signal.addEventListener('abort',()=>globalThis.gsap?.killTweensOf([previewPane,canvas]),{once:true});
  const drawer = $('#studio-proof-drawer',root), openProof = $('#studio-open-proof',root);
  const closeProof = $('#studio-close-proof',root);
  openProof.addEventListener('click',()=>{
    drawer.append(previewPane);
    drawer.showModal();
    closeProof.focus({preventScroll:true});
    markPreview();
    playHarborSequence(drawer,timeline=>timeline.from(drawer,{x:42,opacity:.55,duration:.32}),signal);
  },{signal});
  closeProof.addEventListener('click',()=>drawer.close(),{signal});
  drawer.addEventListener('close',()=>{
    drawer.before(previewPane);
    openProof.focus({preventScroll:true});
  },{signal});
  let format = 'editorial';
  try { format = localStorage.getItem('atelier-resume-format') || format; } catch {}
  const formats = $$('[data-format]',previewPane);
  function syncFormat() {
    paper.dataset.format = format;
    for (const button of formats) button.setAttribute('aria-pressed',String(button.dataset.format===format));
  }
  function heading(cn,en) { return format==='english' ? en : cn; }
  for (const button of formats) button.onclick = ()=>{
    if (format === button.dataset.format) return;
    format = button.dataset.format;
    try { localStorage.setItem('atelier-resume-format',format); } catch {}
    syncFormat();
    preview(draft);
    turnHarborPaper(paper,signal);
  };
  syncFormat();

  function showChapter(key) {
    activeChapter = key;
    for (const button of $$('[data-jump]',index)) {
      if (button.dataset.jump === key) button.setAttribute('aria-current','location');
      else button.removeAttribute('aria-current');
    }
    $('#document-current-chapter',root).textContent = sections.find(([id])=>id===key)?.[1] || '';
  }
  function jumpToChapter(key, moveFocus = true) {
    const section = $(`[data-edit="${key}"]`,editor);
    if (!section) return;
    showChapter(key);
    if (section.tagName === 'DETAILS') section.open = true;
    const target = Math.max(0,canvas.scrollTop + section.getBoundingClientRect().top-canvas.getBoundingClientRect().top-30);
    if (harborMotionEnabled()) gsap.to(canvas,{scrollTop:target,duration:.38,ease:'power2.out',overwrite:'auto'});
    else canvas.scrollTop = target;
    const control = $('input, textarea',section) || $('button',section) || section;
    if (moveFocus) control.focus({preventScroll:true});
    const marked = markPreview(control);
    if (moveFocus && marked && previewPane.offsetWidth) {
      playHarborSequence(paper,timeline=>timeline.fromTo(marked,
        {backgroundColor:'#edd39a'},{backgroundColor:'#f7e8c9',duration:.52}),signal);
    }
  }
  index.addEventListener('click',event=>{
    const button = event.target.closest('[data-jump]');
    if (button) jumpToChapter(button.dataset.jump);
  },{signal});
  editor.addEventListener('focusin',event=>{
    const section = event.target.closest('[data-edit]');
    if (section) showChapter(section.dataset.edit);
    markPreview(event.target);
  },{signal});
  canvas.addEventListener('scroll',()=>{
    const top = canvas.getBoundingClientRect().top;
    const chapters = $$('[data-edit]',editor);
    const nearest = canvas.scrollTop+canvas.clientHeight >= canvas.scrollHeight-4 ? chapters.at(-1) :
      chapters.findLast(node=>node.getBoundingClientRect().top <= top+80) || chapters[0];
    if (nearest) showChapter(nearest.dataset.edit);
  },{signal,passive:true});

  function syncDocument() {
    const filled = {
      profile:profile.some(([key])=>draft[key]), school:school.some(([key])=>draft[key]),
      skills:Boolean(draft.skills?.length), projects:draft.projects?.some(row=>Object.values(row).some(Boolean)),
      experiences:draft.experiences?.some(row=>Object.values(row).some(Boolean)), selfEvaluation:Boolean(draft.selfEvaluation)
    };
    for (const button of $$('[data-jump]',index)) {
      button.dataset.filled = String(Boolean(filled[button.dataset.jump]));
      button.setAttribute('aria-label',`${sections.find(([key])=>key===button.dataset.jump)[1]}${filled[button.dataset.jump]?'，已有内容':'，待填写'}`);
    }
    $('#document-completion',root).textContent = `${Object.values(filled).filter(Boolean).length} / ${sections.length} 个章节已填写`;
    $('#document-title',root).textContent = draft.ownerName ? `${draft.ownerName}的简历` : '我的第一份简历';
  }

  function refreshSelect(){
    const item = saved.find(row=>String(row.id)===currentId);
    const next = $('#studio-next',root);
    next.hidden = !item;
    if (item) next.href = '#jobs?work=1&resumeId='+encodeURIComponent(item.id);
    select.textContent = item ? item.targetRole || item.ownerName || '当前简历' : '新简历';
    select.setAttribute('aria-label',`切换简历，当前为${select.textContent}`);
  }
  function markPreview(control) {
    const section = control?.closest('[data-edit]')?.dataset.edit || activeChapter;
    const fieldset = control?.closest('.group');
    const match = fieldset && /^(\w+)\.(\d+)\./.exec(control.name || $('input',fieldset)?.name || '');
    for (const button of $$('[data-jump]',index)) {
      if (button.dataset.jump === section) button.setAttribute('aria-current','location');
      else button.removeAttribute('aria-current');
    }
    const key = match ? match[1]+'.'+match[2] : section;
    for (const node of $$('[data-paper]',paper)) node.toggleAttribute('data-editing',node.dataset.paper === key);
    const active = $('[data-editing]',paper);
    if (!active || previewPane.clientHeight >= previewPane.scrollHeight) return active;
    const region = previewPane.getBoundingClientRect(), bounds = active.getBoundingClientRect();
    if (bounds.bottom > region.bottom || bounds.top < region.top) {
      const target = previewPane.scrollTop + bounds.top-region.top-100;
      if (harborMotionEnabled()) gsap.to(previewPane,{scrollTop:target,duration:.36,ease:'power2.out',overwrite:'auto'});
      else previewPane.scrollTop = target;
    }
    return active;
  }

  function preview(data, control){
    paper.innerHTML = `<header class="paper-block" data-paper="profile"><h2>${text(data.ownerName,'你的姓名')}</h2><p class="paper-role">${text(data.targetRole,'目标岗位')}</p>
      <p class="muted">${[data.city,data.phone,data.email].filter(Boolean).map(esc).join(' · ')}</p></header>
      ${[data.school,data.major,data.education,data.graduationYear].some(Boolean)?`<section class="paper-block" data-paper="school"><h3>${heading('教育背景','Education')}</h3><p>${[data.school,data.major,data.education,data.graduationYear].filter(Boolean).map(esc).join(' · ')}</p></section>`:''}
      ${data.skills?.length?`<section class="paper-block" data-paper="skills"><h3>${heading('技能','Skills')}</h3><div>${chips(data.skills)}</div></section>`:''}
      ${data.projects?.length?`<section class="paper-block" data-paper="projects"><h3>${heading('项目经历','Projects')}</h3>${data.projects.map((item,i)=>`<div class="paper-block" data-paper="projects.${i}"><h4>${text(item.name,'待填写项目名称')}</h4><small>${[item.role,item.techStack].filter(Boolean).map(esc).join(' · ')}</small><p>${esc(item.description)}</p><p>${esc(item.highlight)}</p></div>`).join('')}</section>`:''}
      ${data.experiences?.length?`<section class="paper-block" data-paper="experiences"><h3>${heading('工作与实习','Experience')}</h3>${data.experiences.map((item,i)=>`<div class="paper-block" data-paper="experiences.${i}"><h4>${[item.company,item.position,item.period].filter(Boolean).map(esc).join(' · ') || '待填写工作或实习'}</h4><p>${esc(item.description)}</p><p>${esc(item.achievement)}</p></div>`).join('')}</section>`:''}
      ${data.selfEvaluation?`<section class="paper-block" data-paper="selfEvaluation"><h3>${heading('个人概述','Profile')}</h3><p>${esc(data.selfEvaluation)}</p></section>`:''}`;
    for (const [key,label] of sections) {
      if (!$('[data-paper="'+key+'"]',paper)) {
        paper.insertAdjacentHTML('beforeend',`<section class="paper-block paper-unfilled" data-paper="${key}"><h3>${label}</h3><p>等待填写</p><i aria-hidden="true"></i><i aria-hidden="true"></i></section>`);
      }
    }
    for (const [key] of sections) paper.append($('[data-paper="'+key+'"]',paper));
    markPreview(control);
    syncDocument();
  }
  function render(){
    editor.innerHTML = `<form class="flow" id="resume-form">
      <header class="document-paper-heading"><span>CURRICULUM VITAE</span><h2>个人简历</h2><p>让每一段经历，都有清楚的表达。</p></header>
      <section data-edit="profile" id="chapter-profile"><h2>个人资料</h2><div class="fields">${profile.map(spec=>field(spec,draft)).join('')}</div></section>
      <section data-edit="school" id="chapter-school"><h2>教育背景</h2><div class="fields">${school.slice(0,4).map(spec=>field(spec,draft)).join('')}</div><details class="document-more-education"><summary>补充学籍与院系信息</summary><div class="fields">${school.slice(4).map(spec=>field(spec,draft)).join('')}</div></details></section>
      <section data-edit="skills" id="chapter-skills"><h2>技能</h2>${field(['skills','掌握的技能 · 用逗号分隔'],{skills:(draft.skills || []).join('，')})}</section>
      <section data-edit="projects" id="chapter-projects">${group('projects',draft.projects)}</section>
      <section data-edit="experiences" id="chapter-experiences">${group('experiences',draft.experiences)}</section>
      <section data-edit="selfEvaluation" id="chapter-selfEvaluation"><h2>个人概述</h2>${field(['selfEvaluation','用几句话，介绍你的优势与方向','textarea'],draft)}</section>
    </form>`;
    const form = $('form',editor);
    showChapter(activeChapter);
    $('.studio-save-status',root).textContent = dirty ? '有未保存修改' : '';
    function markDraft() {
      dirty = true;
      $('.studio-save-status',root).textContent = '有未保存修改';
    }
    form.addEventListener('input',event=>{
      markDraft();
      draft=getDraft(form);
      preview(draft,event.target);
    });
    $$('[data-add]',form).forEach(button=>button.addEventListener('click',()=>{
      markDraft();
      draft=getDraft(form);
      (draft[button.dataset.add] ||= []).push({});
      render();
      const inputs=$$(`[name^="${button.dataset.add}."]`,editor);
      inputs.at(-(groups[button.dataset.add].fields.length))?.focus();
    }));
    $$('[data-remove]',form).forEach(button=>button.addEventListener('click',async()=>{
      if (!await confirmAction('移除这段经历？保存简历后会写入这项修改。') || signal.aborted) return;
      markDraft();
      draft=getDraft(form);
      const [key,index]=button.dataset.remove.split(':');
      draft[key].splice(Number(index),1);
      render();
    }));
    form.addEventListener('submit',task(save,async()=>{
      const submitted=getDraft(form), id=currentId;
      $('.studio-save-status',root).textContent = '正在保存…';
      const item=await request('/resumes'+(id?'/'+id:''),{method:id?'PUT':'POST',data:submitted,signal});
      if (signal.aborted) return;
      saved=[item,...saved.filter(entry=>entry.id!==item.id)];
      if(currentId===id) {
        currentId=String(item.id);
        rememberResume(item.id);
        if(!id&&requestedCover)rememberBookTone(item.id,requestedCover);
        if (!id) history.replaceState(history.state,'','#studio?work=1');
        if(JSON.stringify(getDraft(form))===JSON.stringify(submitted)) {
          dirty=false;
          $('.studio-save-status',root).textContent = '已保存';
        }
      }
      refreshSelect();
      if (paper.isConnected && !document.body.classList.contains('no-motion')) {
        paper.animate?.(
          [{ boxShadow:'0 0 0 3px #ab8c565e' },{ boxShadow:'0 14px 34px #3328191a' }],
          { duration:630, easing:'ease-out' }
        );
      }
      notify('简历已保存。');
    },cause=>{
      $('.studio-save-status',root).textContent = '保存失败，草稿仍在';
      notify(cause.message,true);
    }));
    form.addEventListener('invalid',event=>{
      event.target.closest('details')?.setAttribute('open','');
      const key = event.target.closest('[data-edit]')?.dataset.edit;
      if (key && event.target.matches(':invalid') && !$('.studio-save-status',root).dataset.validation) {
        $('.studio-save-status',root).dataset.validation = 'active';
        queueMicrotask(()=>delete $('.studio-save-status',root).dataset.validation);
        jumpToChapter(key,false);
      }
    },true);
    preview(draft);
    renderTools();
  }

  function renderTools() {
    tools.innerHTML = `${link('studio?work=1&library=1','简历仓库','quiet')}
      <button type="button" class="quiet" data-tool="ats">ATS 检查</button>
      <button type="button" class="quiet" data-tool="education">上传学历证明</button>`+
      (currentId? `<button type="button" class="quiet" data-tool="pdf">导出 PDF</button>
      <button type="button" class="quiet" data-tool="versions">版本备份</button>
      <button type="button" class="quiet" data-tool="guidance">写作指导</button>
      <button type="button" class="quiet" data-tool="locks">事实保护</button>`:'');
    $$('[data-tool]',tools).forEach(button=>button.addEventListener('click',task(button,async()=>{
      const id=currentId;
      const menu = tools.closest('details');
      menu.open = false;
      $('summary',menu).focus({preventScroll:true});
      if(button.dataset.tool==='ats') openAts();
      if(button.dataset.tool==='pdf') {
        const blob=await request('/resumes/'+encodeURIComponent(id)+'/pdf',{file:true});
        if(!(blob instanceof Blob)||!blob.type.includes('pdf'))throw new Error('当前服务未返回 PDF，请稍后重试。');
        const filename=`${draft.ownerName||'简历'}-${draft.targetRole||'目标岗位'}.pdf`.replace(/[\\/:*?"<>|]/g,'-');
        download(blob,filename);
        notify('PDF 已导出。');
      }
      if(button.dataset.tool==='versions') await versions(id,()=>{
        request('/resumes/'+id).then(item=>{
          saved=[item,...saved.filter(entry=>entry.id!==item.id)];
          if(currentId===id){draft=item;render();}
          refreshSelect();
        }).catch(cause=>notify(cause.message,true));
      });
      if(button.dataset.tool==='education') {
        if (!id) {
          notify('请先保存简历，再上传学历证明。', true);
          return;
        }
        await education(id,values=>{
          if (currentId!==id) return;
          draft={...draft,...values};
          dirty=true;
          activeChapter='school';
          render();
          $('#dialog').close();
          const section = $('[data-edit="school"]',editor);
          section.open = true;
          $('input',section)?.focus({preventScroll:true});
          section.scrollIntoView({block:'nearest'});
          notify('已填入草稿，核对后保存简历。');
        });
      }
      if(button.dataset.tool==='locks') await locks(id);
      if(button.dataset.tool==='guidance') {
        let projectIndex;
        await guidance(id,draft.targetRole,(key,value)=>{
          if (currentId!==id || (projectIndex===undefined && !value)) return;
          const projects = draft.projects ||= [];
          if (projectIndex===undefined) projectIndex = projects.length;
          const entry = projects[projectIndex] ||= {};
          entry[key] = value;
          dirty=true;
          activeChapter='projects';
          if (!entry.description && !entry.highlight) {
            projects.splice(projectIndex,1);
            projectIndex = undefined;
          }
          render();
          const control = $$('textarea',editor).find(node=>node.name === 'projects.'+projectIndex+'.'+key);
          if (control) {
            markPreview(control);
          }
        });
      }
    })));
  }

  select.addEventListener('click',async()=>{
    if (save.disabled || (dirty && !await confirmAction('当前简历有未保存修改。继续切换会丢弃这些修改。'))) return;
    if (signal.aborted) return;
    const open = item=>{
      if (item && currentId===String(item.id)) return;
      if (item) rememberResume(item.id);
      history.replaceState(history.state,'',item ? '#studio?work=1' : '#studio?work=1&new=1');
      currentId = item ? String(item.id) : '';
      draft = item || {};
      dirty = false;
      activeChapter = 'profile';
      refreshSelect();
      render();
      select.focus({preventScroll:true});
    };
    showResumeGallery(saved,currentId,{onSelect:open,onNew:()=>open(null)});
  });
  $('#studio-next',root).addEventListener('click',async event=>{
    if (!dirty && !save.disabled) return;
    event.preventDefault();
    if (save.disabled) return;
    const destination = event.currentTarget.hash;
    if (await confirmAction('简历还有未保存修改。继续查看已保存版本的岗位匹配？') && !signal.aborted) location.hash = destination;
  });
  $('#import-resume',root).addEventListener('click',()=>{
    const dialog=showDialog('导入简历',`<p class="document-import-note">从已有文档继续写。解析后先预览，确认后才填入新草稿。</p><form class="flow document-import-form"><label class="document-file-picker"><span class="document-file-icon" aria-hidden="true">↥</span><strong>选择一份简历文件</strong><span>支持 PDF、DOCX、TXT 或图片</span><input type="file" name="file" accept=".pdf,.docx,.txt,image/*" required></label><details class="document-import-extra"><summary>图片或扫描件已有识别文字？</summary><label>补充识别文字（选填）<textarea name="extractedText" rows="3" placeholder="粘贴已有文字，帮助核对识别结果"></textarea></label></details><button class="button primary">解析文件</button></form><div class="stack" id="import-result" aria-live="polite"></div>`);
    const importWindow = dialog.closest('dialog');
    importWindow.classList.add('document-import-window');
    importWindow.addEventListener('close',()=>{
      importWindow.classList.remove('document-import-window');
      if (!signal.aborted) $('#import-resume',root).focus({preventScroll:true});
    },{once:true});
    const form=$('form',dialog);
    const fileControl = $('[type=file]',form);
    fileControl.addEventListener('change',()=>{
      const file = fileControl.files?.[0];
      $('.document-file-picker strong',form).textContent = file?.name || '选择一份简历文件';
      $('.document-file-picker > span:not(.document-file-icon)',form).textContent = file ? `${(file.size/1024).toFixed(1)} KB · 可重新选择文件` : '支持 PDF、DOCX、TXT 或图片';
    });
    form.addEventListener('submit',task($('button',form),async()=>{
      const payload=new FormData(form);
      const file=payload.get('file');
      if(file?.type.startsWith('image/') && !String(payload.get('extractedText') || '').trim()) {
        payload.set('extractedText',await recognizeImage(file));
        payload.set('extractionMethod','OCR_BROWSER');
      } else if(payload.get('extractedText')) {
        payload.set('extractionMethod','CLIENT_TEXT');
      }
      let parsed;
      try {
        parsed=await request('/resumes/import',{method:'POST',data:payload,signal});
      } catch (cause) {
        if (!/\.pdf$/i.test(file?.name || '') || payload.get('extractedText') ||
            cause.status !== 400 || !cause.message.startsWith('没有识别到足够的简历文字')) throw cause;
        const result = $('#import-result',dialog);
        payload.set('extractedText',await recognizeScannedPdf(file,signal,message=>{ result.textContent=message; }));
        payload.set('extractionMethod','PDF_OCR');
        parsed=await request('/resumes/import',{method:'POST',data:payload,signal});
      }
      if (!importWindow.open || signal.aborted) return;
      $('#import-result',dialog).innerHTML=`<p>${esc(parsed.ownerName || '未识别姓名')} · ${esc(parsed.targetRole || '待填写目标岗位')}</p><ul>${(parsed.warnings||[]).map(item=>`<li>${esc(item)}</li>`).join('')}</ul><button type="button" class="button" id="use-import">填入新草稿</button>`;
      $('#use-import',dialog).addEventListener('click',()=>{
        history.replaceState(history.state,'','#studio?work=1&new=1');
        draft=parsed;currentId='';dirty=true;activeChapter='profile';refreshSelect();render();$('#dialog').close();
      });
    }));
  });
  refreshSelect();
  render();
  playHarborSequence($('.computer-screen',root),timeline=>timeline.from($('.computer-screen',root),{opacity:.4,duration:.32}),signal);
  if (initialChapter) jumpToChapter(activeChapter,false);
}


async function versions(id, restored) {
  const dialog=showDialog('简历版本备份',`<div class="version-intro"><strong>版本备份不会自动更新。</strong><p>点击“保存当前简历快照”时，系统会保存一份完整备份；之后继续修改或普通保存，都不会改变这份备份。</p><p>“恢复此版本”会用历史备份覆盖当前简历，请确认后再操作。</p></div><form class="flow"><label>版本名称<small>用于区分用途，例如：秋招母版、Java投递版、英文版</small><input name="label" maxlength="64" placeholder="例如：秋招母版"></label><label>备注<small>可选，记录目标公司、岗位或修改原因</small><textarea name="note" rows="2" placeholder="例如：投递长沙 Java 后端实习岗位"></textarea></label><button class="button primary">保存当前简历快照</button></form><div id="version-list"></div>`);
  const form=$('form',dialog), list=$('#version-list',dialog);
  async function refresh(){
    const items=await request('/resumes/'+id+'/versions');
    list.innerHTML=items.length ? `<h3 class="version-section-title">已保存的历史快照</h3><p class="muted">选中“恢复此版本”后，当前简历会被该快照覆盖。</p><div class="stack">${items.map(item=>`<div class="note split"><div><strong>${text(item.label,'版本 '+item.versionNo)}</strong><p>创建于 ${date(item.createdAt)} · ${esc(item.note || '无备注')}</p></div><div class="version-actions"><button class="quiet" type="button" data-restore="${esc(item.id)}">恢复此版本</button><button class="quiet danger" type="button" data-delete-version="${esc(item.id)}">删除此版本</button></div></div>`).join('')}</div>` : empty('尚未保存历史快照','填写版本名称后，点击“保存当前简历快照”。');
    if(items.length>1){
      list.insertAdjacentHTML('beforeend',`<h3 class="version-section-title">对比两个历史版本</h3><p class="muted">选择旧版本和新版本，查看具体修改了哪些字段。</p><form id="compare" class="fields"><label>旧版本<select name="left">${options(items,items[1].id,item=>item.label||'版本 '+item.versionNo)}</select></label><label>新版本<select name="right">${options(items,items[0].id,item=>item.label||'版本 '+item.versionNo)}</select></label><button class="quiet">对比差异</button></form><div id="changes"></div>`);
      const compare=$('#compare',list);
      compare.addEventListener('submit',task($('button',compare),async()=>{
        const result=await request('/resumes/'+id+'/versions/compare?'+new URLSearchParams(new FormData(compare)));
        const changes = result.diffs || [];
        const output = $('#changes',list);
        output.innerHTML = changes.length ? `<div class="version-spread">
          ${[[result.left,'原版本','left'],[result.right,'对比版本','right']].map(([version,label,key])=>`
            <section class="version-sheet"><h3>${label} · ${text(version.label,'版本 '+version.versionNo)}</h3>
            ${changes.map(item=>`<div class="version-change"><strong>${esc(item.label)}</strong><p>${text(item[key],'未填写')}</p></div>`).join('')}
            </section>`).join('')}</div>` : empty('这两个版本没有差异');
        output.scrollIntoView({block:'nearest'});
      }));
    }
    $$('[data-restore]',list).forEach(button=>button.addEventListener('click',task(button,async()=>{
      if(!await confirmAction('恢复后，当前简历会被这份历史快照覆盖。确定继续吗？')) return;
      await request('/resumes/'+id+'/versions/'+button.dataset.restore+'/restore',{method:'POST'});
      restored();
      $('#dialog').close();
      notify('已恢复历史快照，请检查当前简历内容。');
    })));

    $$('[data-delete-version]',list).forEach(button=>button.addEventListener('click',task(button,async()=>{
      if(!await confirmAction('删除后只移除这份历史快照，当前简历不会被修改。确定删除吗？')) return;
      await request('/resumes/'+id+'/versions/'+button.dataset.deleteVersion,{method:'DELETE'});
      notify('历史快照已删除，当前简历未改变。');
      await refresh();
    })));
  }
  form.addEventListener('submit',task($('button',form),async()=>{
    await request('/resumes/'+id+'/versions',{method:'POST',data:Object.fromEntries(new FormData(form))});
    form.reset();
    notify('历史快照已保存，当前简历不会被改变。');
    await refresh();
  }));
  await refresh();
}

function openAts(){
  const dialog=showDialog('ATS 检查','<form class="flow"><label>上传 PDF 简历<input name="file" type="file" accept=".pdf,application/pdf" required></label><button class="button primary">检查简历</button></form><div id="ats-result"></div>');
  const form=$('form',dialog);
  form.addEventListener('submit',task($('button',form),async()=>{
    const report=await request('/ats/check',{method:'POST',data:new FormData(form)});
    const target=$('#ats-result',dialog);
    target.innerHTML=`<h3>${esc(report.atsScore)} 分 · ${esc(report.level)}</h3>${(report.issues||[]).map(item=>`<div class="note"><strong>${esc(item.issue)}</strong><p>${esc(item.action)}</p></div>`).join('')}<button class="quiet" type="button">下载检查报告</button>`;
    const button=$('button',target);
    button.addEventListener('click',task(button,async()=>download(await request('/ats/report',{method:'POST',data:report,file:true}),'ATS-检查报告.pdf')));
  }));
}

async function education(id,apply){
  const dialog=showDialog('教育核验','<form class="flow"><label>上传教育材料<input name="file" type="file" accept=".pdf,image/*" required></label><label>材料 OCR 文本（可选）<textarea name="ocrText" rows="3"></textarea></label><button class="button primary">核验材料</button></form><div id="education-result"></div>');
  const form=$('form',dialog), target=$('#education-result',dialog);
  function show(result) {
    if (!result) { target.innerHTML=empty('暂无核验记录'); return; }
    const values = Object.fromEntries(school.map(([key])=>[key,result['proof'+key[0].toUpperCase()+key.slice(1)]]).filter(([,value])=>value));
    target.innerHTML=`<h3>${esc(result.statusLabel || result.status)}</h3><p>${esc(result.summary)}</p>
      ${(result.checks||[]).map(item=>`<div class="note"><strong>${esc(item.label)}</strong><p>${esc(item.resumeValue)} · ${esc(item.proofValue)}</p></div>`).join('')}
      <div class="actions">${Object.keys(values).length?'<button class="quiet" data-fill-proof type="button">将识别字段填入草稿</button>':''}
      <button class="quiet" data-clear-proof type="button">取消核验记录</button></div>`;
    $('[data-fill-proof]',target)?.addEventListener('click',()=>apply(values));
    const button=$('[data-clear-proof]',target);
    button.addEventListener('click',task(button,async()=>{
      if (!await confirmAction('取消当前简历的教育核验记录？')) return;
      await request('/resumes/'+id+'/education-verification',{method:'DELETE'});
      show(null);
    }));
  }
  form.addEventListener('submit',task($('button',form),async()=>{
    const data=new FormData(form), file=data.get('file');
    if (file?.type.startsWith('image/') && !String(data.get('ocrText')||'').trim()) {
      target.textContent='正在识别材料文字…';
      try { data.set('ocrText',await recognizeImage(file)); }
      catch (cause) { target.textContent=cause.message; return; }
    }
    show(await request('/resumes/'+id+'/education-verification',{method:'POST',data}));
  }));
  show(await request('/resumes/'+id+'/education-verification'));
}

let ocrLoader;
function loadOcr() {
  if(!ocrLoader) {
    ocrLoader=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
      script.onload=()=>resolve(window.Tesseract);
      script.onerror=()=>reject(new Error('OCR 组件加载失败，可以粘贴已识别文字后重试。'));
      document.head.append(script);
    }).catch(cause=>{ocrLoader=null;throw cause;});
  }
  return ocrLoader;
}

async function recognizeImage(file) {
  const engine = await loadOcr();
  const result = await engine.recognize(file,'chi_sim+eng');
  return result.data.text;
}

async function recognizeScannedPdf(file, signal, onProgress) {
  const build = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.624/build/';
  onProgress('正在准备识别扫描件…');
  const pdfjs = await import(build+'pdf.min.mjs').catch(()=>{
    throw new Error('扫描件识别组件加载失败，可以粘贴已识别文字后重试。');
  });
  pdfjs.GlobalWorkerOptions.workerSrc = build+'pdf.worker.min.mjs';
  const loading = pdfjs.getDocument({data:await file.arrayBuffer(),isEvalSupported:false});
  let worker;
  try {
    const pdf = await loading.promise;
    const engine = await loadOcr();
    signal.throwIfAborted();
    worker = await engine.createWorker('chi_sim+eng');
    const count = Math.min(pdf.numPages,8);
    const canvas = document.createElement('canvas');
    const pages = [];
    for (let number = 1; number <= count; number++) {
      signal.throwIfAborted();
      onProgress(`正在识别第 ${number} / ${count} 页…`);
      const page = await pdf.getPage(number);
      const original = page.getViewport({scale:1});
      const viewport = page.getViewport({scale:Math.min(2.5,1800/Math.max(original.width,original.height))});
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({canvas,viewport}).promise;
      const result = await worker.recognize(canvas);
      pages.push(result.data.text);
      page.cleanup();
    }
    signal.throwIfAborted();
    return pages.join('\n\n');
  } finally {
    await Promise.allSettled([worker?.terminate(),loading.destroy()]);
  }
}

async function locks(id){
  const fields=[['ownerName','姓名'],['phone','电话'],['email','邮箱'],['school','院校'],['education','学历'],['major','专业'],['graduationYear','毕业年份']];
  const active=await request('/resumes/'+id+'/fact-locks');
  const dialog=showDialog('事实保护',`<form class="flow"><p>已锁定的字段不能通过普通编辑修改。</p>
    <div class="checklist">${fields.map(([key,label])=>`<label><input type="checkbox" name="fields" value="${key}" ${active.includes(key)?'checked':''}>${label}</label>`).join('')}</div><button class="button primary">保存保护设置</button></form>`);
  const form=$('form',dialog);
  form.addEventListener('submit',task($('button',form),async()=>{
    await request('/resumes/'+id+'/fact-locks',{method:'PUT',data:{fields:new FormData(form).getAll('fields')}});
    $('#dialog').close();
    notify('事实保护已更新。');
  }));
}

async function guidance(id, role, apply){
  const dialog=showDialog('写作指导','<label>准备方向<select id="guidance-role"></select></label><div id="guidance-result" aria-live="polite"><p class="muted">正在读取写作建议…</p></div><button id="make-plan" type="button" class="button">生成学习路线</button><div id="plan"></div>');
  const button=$('#make-plan',dialog), roleInput=$('#guidance-role',dialog);
  const directions = [...new Set([role || 'Java 后端开发'])];
  const renderRoles = selected=>{
    roleInput.innerHTML = options(directions.map(name=>({id:name})),selected,item=>item.id);
  };
  renderRoles(directions[0]);
  request('/resume-guidance/directions').then(items=>{
    if (!roleInput.isConnected) return;
    const selected=roleInput.value;
    for (const item of items) if (!directions.includes(item)) directions.push(item);
    renderRoles(selected);
  }).catch(()=>{});
  button.addEventListener('click',task(button,async()=>{
    const plan=await request('/learning-paths',{method:'POST',data:{resumeId:Number(id),targetRole:roleInput.value}});
    $('#plan',dialog).innerHTML=learning(plan);
  }));
  dialog.insertAdjacentHTML('beforeend',`<hr><h3>整理一个项目</h3><form class="flow" id="draft-project"><div class="fields">
    ${[['background','项目背景','textarea'],['responsibility','我的职责','textarea'],['techStack','技术栈'],['challenge','挑战','textarea'],['result','结果','textarea']].map(spec=>field(spec,{})).join('')}</div>
    <div class="checklist"><label><input type="checkbox" name="useAi"> 使用 AI 润色草稿</label></div>
    <button class="button">生成项目草稿</button></form><div id="draft-result" aria-live="polite"></div>`);
  const form=$('#draft-project',dialog);
  const applied = new Map();
  form.addEventListener('submit',task($('button',form),async()=>{
    const values=Object.fromEntries(new FormData(form));
    if (!Object.entries(values).some(([key,value])=>key!=='useAi' && value.trim())) {
      throw new Error('先填写至少一条你能确认的项目事实。');
    }
    const target = $('#draft-result',dialog);
    target.setAttribute('aria-busy','true');
    try {
      const result = await request('/resume-guidance/draft',{method:'POST',data:{role:roleInput.value,...values,useAi:form.elements.useAi.checked}});
      if (!target.isConnected) return;
      target.innerHTML = `<div class="draft-proof"><nav aria-label="选择要审阅的建议">
        ${[['description','项目描述'],['highlight','项目亮点']].filter(([key])=>result[key] || applied.has(key)).map(([key,label])=>
          `<button type="button" data-proof="${key}" aria-pressed="false">${label}</button>`).join('')}</nav>
        <div class="draft-paper"><small>项目经历 · 新项目段落</small><div class="draft-annotation"></div></div>
        <button type="button" class="quiet draft-return">回到简历</button></div>`;
      const proof = $('.draft-annotation',target);
      function show(key) {
        for (const button of $$('[data-proof]',target)) button.setAttribute('aria-pressed',String(button.dataset.proof===key));
        const previous = applied.get(key);
        proof.innerHTML = `<dl><dt>当前草稿</dt><dd>${text(previous,'尚未填写')}</dd>
          <dt>本次建议</dt><dd>${text(result[key],'暂无建议')}</dd></dl>
          ${result[key] && previous!==result[key]?'<button class="button" type="button" data-adopt>采纳这条</button>':''}
          ${previous?'<button class="quiet" type="button" data-undo>撤回这条</button>':''}`;
        $('[data-adopt]',proof)?.addEventListener('click',()=>{
          applied.set(key,result[key]);
          apply(key,result[key]);
          show(key);
          $('[data-undo]',proof)?.focus();
        });
        $('[data-undo]',proof)?.addEventListener('click',()=>{
          applied.delete(key);
          apply(key,'');
          show(key);
          $('[data-adopt]',proof)?.focus();
        });
      }
      for (const button of $$('[data-proof]',target)) button.onclick = ()=>show(button.dataset.proof);
      $('.draft-return',target).onclick = ()=>$('#dialog').close();
      $('[data-proof]',target)?.click();
    } finally {
      target.removeAttribute('aria-busy');
    }
  }));
  const target = $('#guidance-result',dialog);
  let revision = 0;
  async function refresh() {
    const stamp = ++revision;
    target.textContent = '正在读取写作建议…';
    try {
      const report = await request('/resume-guidance/'+id+'?'+params({role:roleInput.value}));
      if (!target.isConnected || stamp!==revision) return;
      target.innerHTML=`<h3>可以补充的技能</h3>${chips(report.missingSkills) || '<p>暂未发现缺口。</p>'}
        <h3>把经历写具体</h3>${(report.questions||[]).map(item=>`<div class="note"><strong>${esc(item.label)}</strong><p>${esc(item.hint)}</p></div>`).join('')}`;
    } catch (cause) {
      if (target.isConnected && stamp===revision) target.textContent = cause.message;
    }
  }
  roleInput.addEventListener('change',refresh);
  await refresh();
}
