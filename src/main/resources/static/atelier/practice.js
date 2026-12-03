import { bindBlueprint } from './interview-blueprint.js';
import { request } from './api.js';
import { filterDemo, dataKindLabel } from './auth.js';
import { $, $$, esc, date, options, empty, link, task, notify, confirmAction } from './ui.js';
import { playHarborSequence, revealHarborPanel } from './harbor-motion.js';
import { unfoldRecord } from './interior-motion.js?v=task-interiors-3';
import { activeResumeId, bindResumeChoice } from './resume-choice.js';
import { cafeSeatArt, cafeWaitDots, mountCafeSession } from './cafe-session.js?v=type-reply-1';

const answerDrafts = new Map();
const advisoryFeedback = value => String(value || '')
  .replace(/(?:本轮)?(?:得分|评分)\s*[：:]?\s*\d+(?:\.\d+)?\s*分?[。；;，,\s]*/gi, '')
  .trim();


function scoreVersionLabel(item) {
  if (!item || item.status !== 'COMPLETED') return '';
  if (!item.scoreComparable) return `旧评分规则 · ${item.scoreBand || '不可跨版本比较'}`;
  if (item.legacyOverallScore != null) {
    return `新规则重算 · 原 ${item.legacyOverallScore} → 现 ${item.overallScore} 分`;
  }
  return `当前评分规则 · ${item.overallScore} 分`;
}


const guideRoleOptions = [
  ['主导并独立实现核心模块','我负责主要模块和关键实现',true],
  ['参与部分模块','我实现其中一部分，其他人也参与'],
  ['联调、测试或文档为主','我主要负责配合与交付验证'],
  ['课程或个人项目','主要由我独立完成']
];
const guideBoundaryOptions = ['前端页面','支付/退款','部署运维','测试验收','数据库设计','需求沟通'];
const guideFocusOptions = [
  ['职责与业务链路','职责与业务链路',true],
  ['接口与数据实现','接口与数据实现',true],
  ['故障与方案取舍','故障与方案取舍',true],
  ['结果验证与证据','结果验证与证据',false]
];
const guideProofOptions = ['项目文档','接口截图','测试记录','部署记录','暂时没有'];
const interviewModeOptions = [
  ['综合面','综合面','项目、动机、协作和反思','校招/实习最常用，覆盖项目、动机、团队协作和学习反思。'],
  ['技术面','技术面','项目深挖、故障和技术取舍','更适合技术面试，但仍会保留背景和候选人反问。'],
  ['HR面','HR/招聘面','动机、稳定性、规划和沟通','重点验证求职动机、城市/到岗意愿、沟通和职业规划。'],
  ['主管面','主管面','业务判断、协作和成长','更关注项目负责、业务判断、团队协作和成长潜力。'],
  ['行为面','行为面','冲突、失败、抗压和推动改变','用真实经历验证沟通、冲突处理、失败复盘和抗压能力。']
];

function guideChips(name, items, type='checkbox') {
  return items.map((item,index)=>{
    const [value,label,checked] = Array.isArray(item) ? [item[0],item[1],item[2]] : [item,item,false];
    return `<label class="guide-chip"><input type="${type}" name="${name}" value="${value}" ${checked?'checked':''}><span>${label}</span></label>`;
  }).join('');
}

function projectClaim(project) {
  const description = String(project?.description || '').trim();
  if (!description) return '';
  return description.split(/[。；;\n]/).map(item=>item.trim()).filter(Boolean).slice(0,2).join('。') + '。';
}

function inferInterviewLevel(job) {
  const title = String(job?.title || '').toLowerCase();
  const experience = String(job?.experience || '').toLowerCase();
  if (/架构师|architect|技术专家|principal/.test(title)) return '架构师';
  if (/技术经理|研发经理|技术负责人|总监|cto/.test(title)) return '架构师';
  if (/高级|资深|senior|lead/.test(title)) return '高级';
  if (/初级|实习|应届|校招|junior|intern/.test(title)) return '初级';
  if (/5-10年|5年以上|10年以上/.test(experience)) return '高级';
  if (/3-5年/.test(experience)) return '中级';
  if (/1-3年|1年以内/.test(experience)) return '初级';
  return '中级';
}

export async function interview(root, signal, query) {
  const prepRoom = query.get('room') === 'meeting' ? 'meeting' : 'window';
  const difficulty = prepRoom === 'meeting' ? '压力' : '标准';
  root.innerHTML = `
    <div class="workspace columns interview-layout" data-interview-view="setup">
      <div class="panel" id="interview-settings" tabindex="0" role="region" aria-label="面试准备与练习记录">
        <div class="cafe-prep-loader">
          <p role="status">${cafeWaitDots} ${query.has('session') ? '正在打开练习记录' : '正在读取面试资料'}</p>
          <div class="cafe-prep-placeholder" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span></div>
        </div>
      </div>
      <section class="panel transcript" id="interview-chat" hidden></section>
      <figure class="interview-scene" aria-labelledby="cafe-scene-title">
        <img src="/atelier/visuals/${cafeSeatArt(prepRoom)}" alt="" class="cafe-table-art">
        <figcaption><strong id="cafe-scene-title"></strong><p>先选简历和岗位，再确认面试方式和项目线索。</p></figcaption>
      </figure>
    </div>`;
  const layout = $('.interview-layout',root);
  const settings = $('#interview-settings',root), chat = $('#interview-chat',root);
  const scene = $('.interview-scene',layout);
  const sceneImage = $('img',scene);
  const sceneTitle = $('#cafe-scene-title',scene);
  const sceneHint = $('figcaption p',scene);
  let seat;
  function showRoom(room) {
    const src = '/atelier/visuals/'+cafeSeatArt(room);
    if (sceneImage.getAttribute('src') !== src) sceneImage.src = src;
    scene.dataset.cafeRoom = room;
    layout.dataset.cafeRoom = room;
    sceneTitle.textContent = room === 'meeting' ? '里间卡座 · 压力练习' : '窗边圆桌 · 标准练习';
  }
  function placeChat(view) {
    layout.dataset.interviewView = view;
    chat.hidden = view === 'setup';
    scene.hidden = view === 'summary';
    sceneHint.hidden = view !== 'setup';
    if (view === 'active') {
      if (settings.previousElementSibling !== chat) settings.before(chat);
    } else if (chat.previousElementSibling !== settings) {
      chat.before(settings);
    }
    if (view === 'setup') showRoom(prepRoom);
  }
  showRoom(prepRoom);
  const selectedJob = query.get('job');
  const jobs = [];
  const jobRequest = request('/jobs?limit=200',{signal})
    .then(items=>({items}),()=>({items:[],failed:true}));
  const responses = await Promise.allSettled([
    request('/resumes',{signal}), request('/interviews',{signal})
  ]);
  if (signal.aborted) return;
  const [resumeRows,sessionRows]=responses.map(result=>result.status==='fulfilled'?result.value:[]);
  const resumes=filterDemo(resumeRows);
  const sessions=filterDemo(sessionRows);
  const unavailable=responses.some(result=>result.status==='rejected');
  settings.innerHTML = `<button class="quiet" type="button" data-cafe-settings-back hidden>↑ 返回对话</button><details class="interview-setup" open>
    <summary>安排本场练习</summary>
    <form class="flow" id="interview-start">
      <ol class="interview-prep-steps" aria-label="准备步骤"><li>确认岗位</li><li>选择面试方式</li><li>确认项目线索</li></ol>
      <div class="prep-page" data-prep-page="0">
      <label>练习用的简历<select name="resumeId" required><option value="">选择简历</option>${options(resumes, '', item => item.ownerName+' · '+item.targetRole)}</select></label>
      <label>目标岗位<select name="jobId" required disabled><option value="">正在读取岗位…</option></select></label>
      <p class="muted" data-job-status role="status" hidden></p>
      </div>
      <div class="prep-page" data-prep-page="1">
      <label>按什么岗位级别评估<select name="targetLevel"><option>初级</option><option selected>中级</option><option>高级</option><option>架构师</option></select><small>系统会先按岗位推断，你可以手动调整；问题深度会随级别变化。</small></label>
      <fieldset class="interview-mode-fieldset">
        <legend>选择面试类型</legend>
        <div class="interview-mode-grid">${interviewModeOptions.map(([value,label,compact,help],index)=>`
          <label class="interview-mode-card"><input type="radio" name="interviewMode" value="${value}" ${index===0?'checked':''}><span><strong>${label}</strong><small>${compact}</small></span></label>`).join('')}
        </div>
        <small id="interview-mode-help">${interviewModeOptions[0][3]}</small>
      </fieldset>
      <p id="chosen-room" class="chosen-room">${difficulty==='压力'?'里间卡座 · 压力练习':'窗边圆桌 · 标准练习'}</p>
      </div>
      ${unavailable?'<p class="muted">部分资料暂时无法加载，可以刷新重试。</p>':''}
      <div class="prep-page" data-prep-page="2">
      <details class="evidence-guide" id="guided-evidence" open>
        <summary>面试前 60 秒：确认项目线索 <small>不需要填写九模块</small></summary>
        <p class="muted">先点选你已经确认的事实。接口、数据、故障和取舍会在面试中继续追问。</p>
        <label>从简历选择项目<select name="projectIndex"></select></label>
        <p class="guide-project-hint" id="guide-project-hint"></p>
        <fieldset><legend>1. 你在项目中的主要参与方式</legend><div class="guide-chips">${guideChips('guideRole',guideRoleOptions,'radio')}</div></fieldset>
        <fieldset><legend>2. 哪些明确不是你负责的</legend><div class="guide-chips" id="guide-boundary-options"><span class="muted">正在分析项目工作方面…</span></div><small id="guide-clue-summary" class="guide-clue-summary"></small></fieldset>
        <fieldset><legend>3. 这场面试优先验证什么</legend><div class="guide-chips">${guideChips('guideFocus',guideFocusOptions)}</div></fieldset>
        <fieldset><legend>4. 你能提供哪些证据（可选）</legend><div class="guide-chips">${guideChips('guideProof',guideProofOptions)}</div></fieldset>
        <details class="guide-claim"><summary>可选：补充一段最想讲清的项目事实</summary><textarea name="guideClaim" rows="3" placeholder="系统会从简历自动带出建议，你可以修改。"></textarea></details>
      </details>
      <div id="interview-blueprint"></div>
      </div>
      <p class="cafe-start-notice" role="status"></p>
      <div class="prep-navigation"><button class="quiet" type="button" data-prep-back>上一步</button><button class="button primary" type="button" data-prep-next>下一步</button><button class="button primary cafe-start" type="submit"><span>开始引导式面试</span><span>${cafeWaitDots} 正在安排本场练习</span></button></div>
      ${resumes.length ? '' : link('studio?work=1','先写一份简历 ↗','text-link')}
    </form>
    </details>
    <details class="candidate-stories" hidden>
      <summary>候选人故事库 <small class="story-bank-count"></small></summary>
      <p class="muted">这里保存你在不同面试里讲过的真实故事。下一场面试会自动带入，避免反复使用同一个例子。</p>
      <div class="story-bank-list"></div>
      <button class="quiet story-rebuild" type="button">选择历史面试整理</button>
      <div class="story-rebuild-picker" hidden>
        <p class="muted">只勾选你认可、愿意复用的面试记录；面试表现不好的场次不会混入。</p>
        <div class="story-rebuild-list"></div>
        <button class="button primary story-rebuild-confirm" type="button">整理勾选的面试</button>
      </div>
      <div class="story-danger-actions">
        <button class="quiet danger story-clear" type="button">一键删除全部故事</button>
        <button class="quiet danger clear-all-memory" type="button">一键删除故事和练习记录</button>
      </div>
    </details>
    <details class="interview-history" hidden>
      <summary>练习记录</summary><div class="stack"></div>
      <button class="quiet danger history-clear" type="button">一键删除全部练习记录</button>
    </details>
    <details class="trash-bin" hidden>
      <summary>回收站 <small class="trash-count"></small></summary>
      <p class="muted">删除的内容会先放在这里，可以恢复，也可以永久删除。</p>
      <section class="trash-section"><h3>已删除故事</h3><div class="trash-story-list"></div></section>
      <section class="trash-section"><h3>已删除练习记录</h3><div class="trash-session-list"></div></section>
      <button class="quiet danger empty-trash" type="button">清空回收站</button>
    </details>
    <p class="session-load-status muted" role="status" hidden></p>`;
  const form = $('#interview-start',settings);
  const chosenResume = [query.get('resume'),activeResumeId()].find(id=>resumes.some(item=>String(item.id)===id));
  if (chosenResume) form.elements.resumeId.value = chosenResume;
  bindResumeChoice(form.elements.resumeId,resumes,signal);
  const pages = $$('[data-prep-page]',form), steps = $$('.interview-prep-steps li',form);
  const back = $('[data-prep-back]',form), next = $('[data-prep-next]',form);
  const start = $('[type="submit"]',form);
  const startNotice = $('.cafe-start-notice',form);
  let prepStep = 0;
  function showPrep(i, moveFocus = false) {
    const direction = Math.sign(i - prepStep);
    prepStep = i;
    startNotice.textContent = '';
    pages.forEach((page,index)=>page.hidden = index !== i);
    steps.forEach((step,index)=>{
      if (index === i) step.setAttribute('aria-current','step');
      else step.removeAttribute('aria-current');
      step.toggleAttribute('data-complete',index < i);
    });
    back.hidden = i === 0;
    next.hidden = i === pages.length - 1;
    start.hidden = !next.hidden;
    if (moveFocus) {
      settings.scrollTop = 0;
      const first = i === 0 ? form.elements.jobId : $('select,button,summary',pages[i]);
      first?.focus({preventScroll:true});
      playHarborSequence(form,timeline=>timeline.from(pages[i],{x:direction*14,opacity:.56,duration:.32}),signal);
    }
  }
  back.onclick = ()=>showPrep(prepStep-1,true);
  next.onclick = ()=>{
    if (prepStep === 0 && !form.elements.resumeId.value) {
      if (resumes.length) $('.resume-context button',form).click();
      else form.elements.resumeId.reportValidity();
      return;
    }
    if (prepStep === 0 && (form.elements.jobId.disabled || !form.elements.jobId.reportValidity())) return;
    showPrep(prepStep+1,true);
  };
  showPrep(0);
  const setup = $('.interview-setup',settings), historyPanel = $('.interview-history',settings);
  const status = $('.session-load-status',settings);
  const storyPanel = $('.candidate-stories',settings);
  const storyList = $('.story-bank-list',storyPanel);
  const trashPanel = $('.trash-bin',settings);
  const trashStoryList = $('.trash-story-list',trashPanel);
  const trashSessionList = $('.trash-session-list',trashPanel);

  let storyResumeId = 0;
  let storyItems = [];

  function storyExcerpt(label, value) {
    return value ? `<p><strong>${label}</strong>${esc(value)}</p>` : '';
  }

  function storySources(story) {
    const ids = (story.sourceSessionIds && story.sourceSessionIds.length ? story.sourceSessionIds : [story.sourceSessionId])
      .map(Number).filter(Boolean);
    return ids.map(id=>sessions.find(item=>Number(item.id)===id) || {id});
  }

  function renderStories(stories) {
    const items = stories || [];
    storyItems = items;
    $('.story-bank-count',storyPanel).textContent = items.length ? `${items.length} 条` : '暂无';
    storyList.innerHTML = items.length ? items.map(story=>{
      const competencies = (story.competencies || []).map(item=>`<span class="chip">${esc(item)}</span>`).join('');
      const source = [dataKindLabel(story), story.projectName, story.interviewMode, story.usageCount ? `已使用 ${story.usageCount} 次` : '尚未复用'].filter(Boolean).join(' · ');
      const sources = storySources(story);
      const primarySource = sources[0] || {};
      const sourceLabel = primarySource.id ? `来源：${primarySource.jobTitle || '面试记录'} · ${primarySource.updatedAt ? date(primarySource.updatedAt) : '时间未知'} · #${primarySource.id}` : '来源：未知面试记录';
      return `<details class="story-card">
        <summary><strong>${esc(story.title || '面试故事')}</strong><small>${esc(source)}</small></summary>
        <div class="story-card-body">
          <p class="story-source-inline">${esc(sourceLabel)}</p>
          ${storyExcerpt('情境 ',story.situation)}
          ${storyExcerpt('任务 ',story.task)}
          ${storyExcerpt('行动 ',story.action)}
          ${storyExcerpt('结果 ',story.result)}
          ${storyExcerpt('反思 ',story.reflection)}
          ${story.evidence && story.evidence !== story.action ? `<blockquote>${esc(story.evidence)}</blockquote>` : ''}
          ${competencies ? `<div class="chips">${competencies}</div>` : ''}
            ${primarySource.id ? `<button class="quiet story-open" type="button" data-open-source="${esc(primarySource.id)}">打开来源记录</button>` : ''}
          <div class="story-actions">
          ${sources.length > 1 ? `<p class="story-source-list"><strong>全部来源 </strong>${sources.map(item=>`#${esc(item.id)} ${esc(item.jobTitle || '')} ${item.updatedAt ? esc(date(item.updatedAt)) : ''}`).join('；')}</p>` : ''}
          <button class="quiet story-delete" type="button" data-delete-story="${esc(story.id)}">删除这条故事</button>
          </div>
        </div>
      </details>`;
    }).join('') : empty('还没有故事','完成一场面试后会自动提取，也可以从历史面试整理。');
  }

  async function loadStories(resumeId) {
    storyResumeId = Number(resumeId || 0);
    if (!storyResumeId) {
      storyPanel.hidden = true;
      return;
    }
    storyPanel.hidden = false;
    storyList.innerHTML = '<p class="muted">正在读取跨场次故事库…</p>';
    try {
      const stories = filterDemo(await request('/stories?resumeId='+encodeURIComponent(storyResumeId),{signal}));
      if (storyResumeId === Number(resumeId)) renderStories(stories);
    } catch (cause) {
      if (!signal.aborted) storyList.innerHTML = `<p class="muted">${esc(cause.message)}</p>`;
    }
  }


  async function refreshActiveSessions() {
    const active = await request('/interviews',{signal});
    sessions.splice(0,sessions.length,...active);
    updateHistory(chat.dataset.session || '');
  }

  function resetInterviewWorkspace() {
    sessions.splice(0,sessions.length);
    seat?.dispose();
    seat = null;
    chat.dataset.session = '';
    placeChat('setup');
    chat.replaceChildren();
    setup.open = true;
    $('summary',setup).textContent = '安排本场练习';
    const path = new URLSearchParams(location.hash.split('?')[1] || '');
    path.delete('session');
    path.set('work','1');
    history.replaceState(history.state,'','#interview?'+path);
    updateHistory();
  }

  function renderTrash(stories, sessionsInTrash) {
    const storyItems = stories || [];
    const sessionItems = sessionsInTrash || [];
    $('.trash-count',trashPanel).textContent = (storyItems.length + sessionItems.length) ? `${storyItems.length + sessionItems.length} ?` : '';
    trashPanel.hidden = !(storyItems.length || sessionItems.length);
    trashStoryList.innerHTML = storyItems.length ? storyItems.map(story=>`<div class="trash-item">
      <div><strong>${esc(story.title || '面试故事')}</strong><small>${[story.projectName,story.deletedAt && date(story.deletedAt), '已删除'].filter(Boolean).map(esc).join(' · ')}</small></div>
      <div class="trash-actions"><button class="quiet" type="button" data-trash-story-restore="${esc(story.id)}">恢复</button><button class="quiet danger" type="button" data-trash-story-delete="${esc(story.id)}">永久删除</button></div>
    </div>`).join('') : '<p class="muted">没有已删除的故事</p>';
    trashSessionList.innerHTML = sessionItems.length ? sessionItems.map(item=>`<div class="trash-item">
      <div><strong>${esc(item.jobTitle)}</strong><small>${[item.interviewMode || '综合面',item.deletedAt && date(item.deletedAt),'已删除'].filter(Boolean).map(esc).join(' · ')}</small></div>
      <div class="trash-actions"><button class="quiet" type="button" data-trash-session-restore="${esc(item.id)}">恢复</button><button class="quiet danger" type="button" data-trash-session-delete="${esc(item.id)}">永久删除</button></div>
    </div>`).join('') : '<p class="muted">没有已删除的练习</p>';
  }

  async function loadTrash() {
    const storyTrash = storyResumeId ? await request('/stories/trash?resumeId='+encodeURIComponent(storyResumeId),{signal}).catch(()=>[]) : [];
    const sessionTrash = await request('/interviews/trash',{signal}).catch(()=>[]);
    if (!signal.aborted) renderTrash(storyTrash,sessionTrash);
  }

  form.elements.resumeId.addEventListener('change',()=>{loadStories(form.elements.resumeId.value);loadTrash();},{signal});
  storyPanel.addEventListener('click',event=>{
    const open = event.target.closest('[data-open-source]');
    if (open) {
      task(open,async()=>{
        const source = sessions.find(item=>String(item.id)===open.dataset.openSource);
        if (!source) throw new Error('来源面试记录不在当前列表中。');
        showSession(source,true);
      })(event);
      return;
    }
    const remove = event.target.closest('[data-delete-story]');
    if (!remove) return;
    task(remove,async()=>{
      await request('/stories/'+encodeURIComponent(remove.dataset.deleteStory),{method:'DELETE',signal});
      await loadStories(storyResumeId);
      await loadTrash();
      notify('故事已删除。');
    })(event);
  });
  const rebuildPicker = $('.story-rebuild-picker',storyPanel);
  const storySourceList = $('.story-rebuild-list',storyPanel);
  const rebuildConfirm = $('.story-rebuild-confirm',storyPanel);

  function renderRebuildSources() {
    const existing = new Set(storyItems.flatMap(story=>
      story.sourceSessionIds && story.sourceSessionIds.length ? story.sourceSessionIds : [story.sourceSessionId]
    ).map(Number).filter(Boolean));
    const completed = sessions.filter(item=>item.status==='COMPLETED' && String(item.resumeId)===String(storyResumeId));
    storySourceList.innerHTML = completed.length ? completed.map(item=>{
      const done = existing.has(Number(item.id));
      return `<label class="story-source-option"><input type="checkbox" data-source-session="${esc(item.id)}" ${done?'disabled':''}><span><strong>${esc(item.jobTitle)}</strong><small>${esc(item.interviewMode || '综合面')} · ${esc(date(item.updatedAt))}</small></span>${done?'<small>已整理</small>':''}</label>`;
    }).join('') : empty('没有可整理的面试','完成一场面试后再来整理。');
  }

  const rebuildStories = $('.story-rebuild',storyPanel);
  rebuildStories.addEventListener('click',()=>{
    if (!storyResumeId) { notify('请先选择简历。',true); return; }
    rebuildPicker.hidden = false;
    renderRebuildSources();
  });

  rebuildConfirm.addEventListener('click',task(rebuildConfirm,async()=>{
    const ids = [...storySourceList.querySelectorAll('input[data-source-session]:checked')].map(input=>Number(input.dataset.sourceSession));
    if (!ids.length) throw new Error('请至少勾选一场面试。');
    storySourceList.setAttribute('aria-busy','true');
    const stories = await request('/stories/rebuild-selected',{method:'POST',signal,data:{resumeId:storyResumeId,sessionIds:ids}});
    renderStories(stories);
    rebuildPicker.hidden = true;
    notify('已从勾选的面试中整理故事。');
  }));

  const storyClear = $('.story-clear',storyPanel);
  storyClear.addEventListener('click',task(storyClear,async()=>{
    if (!storyResumeId) throw new Error('\u8bf7\u5148\u9009\u62e9\u7b80\u5386\u3002');
    if (!await confirmAction('\u786e\u5b9a\u5c06\u5168\u90e8\u6545\u4e8b\u79fb\u5165\u56de\u6536\u7ad9\u5417\uff1f')) return;
    const count = await request('/stories?resumeId='+encodeURIComponent(storyResumeId),{method:'DELETE',signal});
    await loadStories(storyResumeId);
    await loadTrash();
    notify(`\u5df2\u5c06 ${count} \u6761\u6545\u4e8b\u79fb\u5165\u56de\u6536\u7ad9\u3002`);
  }));

  const clearAllMemory = $('.clear-all-memory',storyPanel);
  clearAllMemory.addEventListener('click',task(clearAllMemory,async()=>{
    if (!await confirmAction('\u786e\u5b9a\u5220\u9664\u6545\u4e8b\u5e93\u548c\u5168\u90e8\u7ec3\u4e60\u8bb0\u5f55\u5417\uff1f')) return;
    if (storyResumeId) await request('/stories?resumeId='+encodeURIComponent(storyResumeId),{method:'DELETE',signal});
    await request('/interviews',{method:'DELETE',signal});
    resetInterviewWorkspace();
    await loadStories(storyResumeId);
    await loadTrash();
    notify('\u6545\u4e8b\u548c\u7ec3\u4e60\u8bb0\u5f55\u5df2\u79fb\u5165\u56de\u6536\u7ad9\u3002');
  }));

  const historyClear = $('.history-clear',historyPanel);
  historyClear.addEventListener('click',task(historyClear,async()=>{
    if (!await confirmAction('\u786e\u5b9a\u5c06\u5168\u90e8\u7ec3\u4e60\u8bb0\u5f55\u79fb\u5165\u56de\u6536\u7ad9\u5417\uff1f')) return;
    const count = await request('/interviews',{method:'DELETE',signal});
    resetInterviewWorkspace();
    await loadTrash();
    notify(`\u5df2\u5c06 ${count} \u6761\u7ec3\u4e60\u8bb0\u5f55\u79fb\u5165\u56de\u6536\u7ad9\u3002`);
  }));

  trashPanel.addEventListener('click',event=>{
    const storyRestore = event.target.closest('[data-trash-story-restore]');
    if (storyRestore) {
      task(storyRestore,async()=>{
        await request('/stories/'+encodeURIComponent(storyRestore.dataset.trashStoryRestore)+'/restore',{method:'POST',signal});
        await loadStories(storyResumeId);
        await loadTrash();
        notify('\u6545\u4e8b\u5df2\u6062\u590d\u3002');
      })(event);
      return;
    }
    const storyRemove = event.target.closest('[data-trash-story-delete]');
    if (storyRemove) {
      task(storyRemove,async()=>{
        if (!await confirmAction('\u786e\u5b9a\u6c38\u4e45\u5220\u9664\u8fd9\u6761\u6545\u4e8b\u5417\uff1f')) return;
        await request('/stories/'+encodeURIComponent(storyRemove.dataset.trashStoryDelete)+'/permanent',{method:'DELETE',signal});
        await loadTrash();
        notify('\u6545\u4e8b\u5df2\u6c38\u4e45\u5220\u9664\u3002');
      })(event);
      return;
    }
    const sessionRestore = event.target.closest('[data-trash-session-restore]');
    if (sessionRestore) {
      task(sessionRestore,async()=>{
        await request('/interviews/'+encodeURIComponent(sessionRestore.dataset.trashSessionRestore)+'/restore',{method:'POST',signal});
        await refreshActiveSessions();
        await loadTrash();
        notify('\u7ec3\u4e60\u8bb0\u5f55\u5df2\u6062\u590d\u3002');
      })(event);
      return;
    }
    const sessionRemove = event.target.closest('[data-trash-session-delete]');
    if (sessionRemove) {
      task(sessionRemove,async()=>{
        if (!await confirmAction('\u786e\u5b9a\u6c38\u4e45\u5220\u9664\u8fd9\u6761\u7ec3\u4e60\u8bb0\u5f55\u5417\uff1f')) return;
        await request('/interviews/'+encodeURIComponent(sessionRemove.dataset.trashSessionDelete)+'/permanent',{method:'DELETE',signal});
        await loadTrash();
        notify('\u7ec3\u4e60\u8bb0\u5f55\u5df2\u6c38\u4e45\u5220\u9664\u3002');
      })(event);
    }
  });

  const emptyTrash = $('.empty-trash',trashPanel);
  emptyTrash.addEventListener('click',task(emptyTrash,async()=>{
    if (!await confirmAction('\u786e\u5b9a\u6c38\u4e45\u6e05\u7a7a\u56de\u6536\u7ad9\u5417\uff1f\u8fd9\u4e0d\u80fd\u64a4\u9500\u3002')) return;
    if (storyResumeId) await request('/stories/trash?resumeId='+encodeURIComponent(storyResumeId),{method:'DELETE',signal});
    await request('/interviews/trash',{method:'DELETE',signal});
    await loadTrash();
    notify('\u56de\u6536\u7ad9\u5df2\u6e05\u7a7a\u3002');
  }));

  let viewRevision = 0;
  bindBlueprint(form.elements.jobId,$('#interview-blueprint',form),signal);

  const projectSelect = form.elements.projectIndex;
  const claimInput = form.elements.guideClaim;
  const projectHint = $('#guide-project-hint',form);
  const boundaryOptions = $('#guide-boundary-options',form);
  const clueSummary = $('#guide-clue-summary',form);
  let clueRevision = 0;
  const levelSelect = form.elements.targetLevel;
  let levelTouched = false;
  function syncSuggestedLevel() {
    if (levelTouched) return;
    const job = jobs.find(item => String(item.id) === String(form.elements.jobId.value));
    if (job) levelSelect.value = inferInterviewLevel(job);
  }
  form.elements.jobId.addEventListener('change',syncSuggestedLevel,{signal});
  const modeHelp = $('#interview-mode-help',form);
  form.addEventListener('change',event=>{
    if(event.target.name !== 'interviewMode') return;
    const selected = interviewModeOptions.find(([value])=>value===event.target.value);
    if(selected) modeHelp.textContent = selected[3];
  },{signal});
  levelSelect.addEventListener('change',()=>{ levelTouched = true; },{signal});
  syncSuggestedLevel();
  function selectedResumeProjects() {
    const resumeId = Number(form.elements.resumeId.value || 0);
    return resumes.find(item => Number(item.id) === resumeId)?.projects || [];
  }
  function fillGuideProject() {
    const project = selectedResumeProjects()[Number(projectSelect.value || 0)];
    projectHint.textContent = project
      ? [project.role, project.techStack].filter(Boolean).join(' \u00b7 ') || '\u5df2\u4ece\u7b80\u5386\u5e26\u5165\u9879\u76ee\uff0c\u9762\u8bd5\u4e2d\u4f1a\u7ee7\u7eed\u8ffd\u95ee'
      : '\u672c\u7b80\u5386\u6682\u65e0\u9879\u76ee\uff0c\u9762\u8bd5\u5b98\u4f1a\u5148\u8be2\u95ee\u9879\u76ee\u80cc\u666f';
    claimInput.value = projectClaim(project);
    loadProjectClues(project);
  }

  async function loadProjectClues(project) {
    const revision = ++clueRevision;
    if (!project) {
      boundaryOptions.innerHTML = '<span class="muted">\u672c\u7b80\u5386\u6682\u65e0\u9879\u76ee\uff0c\u65e0\u6cd5\u751f\u6210\u5de5\u4f5c\u65b9\u9762\u3002</span>';
      clueSummary.textContent = '';
      return;
    }
    boundaryOptions.innerHTML = '<span class="muted">\u6b63\u5728\u5206\u6790\u8fd9\u4e2a\u9879\u76ee\u53ef\u80fd\u6d89\u53ca\u7684\u5de5\u4f5c\u65b9\u9762\u2026</span>';
    clueSummary.textContent = '\u6b63\u5728\u6839\u636e\u9879\u76ee\u63cf\u8ff0\u5f52\u7eb3\uff0c\u4e0d\u4ee3\u8868\u4f60\u5df2\u7ecf\u505a\u8fc7\u3002';
    const resume = resumes.find(item=>Number(item.id)===Number(form.elements.resumeId.value));
    try {
      const analysis = await request('/projects/analyze-clues',{method:'POST',signal,data:{
        projectName:project.name || '', role:project.role || '', techStack:project.techStack || '',
        description:project.description || '', challenge:project.challenge || '',
        highlight:project.highlight || '', targetRole:resume?.targetRole || ''
      }});
      if (signal.aborted || revision !== clueRevision) return;
      const items = (analysis.workstreams || []).map(item=>[item,item,false]);
      boundaryOptions.innerHTML = items.length
        ? guideChips('guideBoundary',items)
        : '<span class="muted">\u6ca1\u6709\u8bc6\u522b\u5230\u660e\u786e\u5de5\u4f5c\u65b9\u9762\uff0c\u53ef\u4ee5\u8865\u5145\u9879\u76ee\u63cf\u8ff0\u540e\u91cd\u8bd5\u3002</span>';
      clueSummary.textContent = analysis.summary || '\u8fd9\u4e9b\u662f\u5019\u9009\u5de5\u4f5c\u65b9\u9762\uff0c\u8bf7\u9009\u62e9\u660e\u786e\u4e0d\u662f\u4f60\u8d1f\u8d23\u7684\u5185\u5bb9\u3002';
    } catch (cause) {
      if (signal.aborted || revision !== clueRevision) return;
      boundaryOptions.innerHTML = '<span class="muted">\u6682\u65f6\u65e0\u6cd5\u5206\u6790\u9879\u76ee\uff0c\u53ef\u4ee5\u5237\u65b0\u91cd\u8bd5\u3002</span>';
      clueSummary.textContent = cause.message;
    }
  }

  function syncGuideProjects() {
    const projects = selectedResumeProjects();
    projectSelect.innerHTML = projects.length
      ? projects.map((project,index)=>`<option value="${index}">${esc(project.name || `项目 ${index+1}`)}</option>`).join('')
      : '<option value="">简历暂无项目</option>';
    fillGuideProject();
  }
  form.elements.resumeId.addEventListener('change',syncGuideProjects,{signal});
  projectSelect.addEventListener('change',fillGuideProject,{signal});
  syncGuideProjects();

  function updateHistory(activeId) {
    historyPanel.hidden = !sessions.length;
    $('.stack',historyPanel).innerHTML = sessions.map(item =>
      `<div class="history-item">
        <button type="button" class="row" data-session="${esc(item.id)}" aria-pressed="${item.id === activeId}">
          <strong>${esc(item.jobTitle)}</strong><small>${esc(dataKindLabel(item))} · ${esc(item.interviewMode || '综合面')} · ${item.status === 'COMPLETED' ? esc(scoreVersionLabel(item) || '已完成') : '继续练习'} · ${date(item.updatedAt)}</small>
        </button>
        <button type="button" class="history-delete" data-delete-session="${esc(item.id)}" aria-label="删除 ${esc(item.jobTitle)} 的历史对话" title="删除历史对话">删除</button>
      </div>`).join('');
  }

  function showSession(session, moveFocus, presentation) {
    if (signal.aborted) return;
    const index = sessions.findIndex(item => item.id === session.id);
    const changedStatus = index < 0 || sessions[index].status !== session.status;
    if (index >= 0) sessions.splice(index,1);
    sessions.unshift(session);
    const sameSession = chat.dataset.session === String(session.id);
    const hasFocus = chat.contains(document.activeElement);
    if (!sameSession) setup.open = false;
    $('summary',setup).textContent = (session.interviewMode || '综合面')+' · '+session.difficulty;
    if (!sameSession || changedStatus) {
      loadStories(session.resumeId);
      loadTrash();
    }

    if (moveFocus) {
      const path = new URLSearchParams(location.hash.split('?')[1]);
      path.set('session',session.id);
      path.set('work','1');
      history.replaceState(history.state,'','#interview?'+path);
    }
    status.hidden = true;
    const active = session.status !== 'COMPLETED';
    placeChat(active ? 'active' : 'summary');
    if (active) {
      if (!sameSession || !seat) {
        seat?.dispose();
        const level = session.difficulty || '';
        const isPressure = level.includes('压力') || (query.get('room') === 'meeting' && !level.includes('标准'));
        const room = isPressure ? 'meeting' : 'window';
        showRoom(room);
        seat = mountCafeSession(chat,{
          signal,room,settings,onUpdate:(updated,presentation)=>showSession(updated,true,presentation),formatFeedback:advisoryFeedback,
          send:(item,answer)=>request('/interviews/'+item.id+'/answers',{method:'POST',data:{
            answer,questionAt:item.messages?.findLast(message=>message.role==='assistant')?.timestamp
          },signal}),
          undo:item=>undoInterview(item,signal),drafts:answerDrafts
        });
      }
      chat.dataset.session = session.id;
      seat.update(session,presentation);
      if (!sameSession && moveFocus) {
        chat.scrollIntoView({block:'nearest'});
        seat.focus();
      }
    } else {
      const hadSeat = Boolean(seat);
      seat?.dispose();
      seat = null;
      renderInterviewSummary(chat,session,signal,showSession,moveFocus && (!hadSeat || hasFocus));
    }
    updateHistory(session.id);
  }

  updateHistory();
  form.addEventListener('submit',task($('[type="submit"]',form),async () => {
    if (prepStep !== pages.length-1) return;
    startNotice.textContent = '';
    const revision = ++viewRevision;
    const values = new FormData(form);
    const projects = selectedResumeProjects();
    const project = projects[Number(values.get('projectIndex') || 0)] || null;
    const roleChoice = String(values.get('guideRole') || '参与部分模块');
    const boundaries = values.getAll('guideBoundary').map(String);
    const focus = values.getAll('guideFocus').map(String);
    const proofs = values.getAll('guideProof').map(String);
    const claim = String(values.get('guideClaim') || projectClaim(project)).trim();
    const projectEvidence = project ? {
      projectName: project.name || '',
      role: project.role || roleChoice,
      teamSize: '',
      techStack: project.techStack || '',
      confidentiality: '未声明',
      businessFlow: claim || project.description || '',
      implementation: roleChoice,
      challenge: '',
      resultEvidence: proofs.join('、'),
      notes: '',
      evidenceDetails: {
        projectSummary: claim || project.description || '',
        ownedModules: roleChoice,
        notOwnedModules: boundaries.join('、'),
        evidenceAvailable: proofs.join('、'),
        focusAreas: focus.join('、')
      }
    } : null;
    const targetLevel = String(values.get('targetLevel') || '中级');
    const session = await request('/interviews',{method:'POST',signal,data:{
      resumeId:Number(values.get('resumeId')),jobId:Number(values.get('jobId')),
      difficulty:`${targetLevel} · ${difficulty}`,interviewMode:String(values.get('interviewMode') || '综合面'),projectEvidence
    }});
    if (revision === viewRevision) showSession(session,true);
  },cause=>{
    startNotice.textContent = cause.status === 400
      ? cause.message : '暂时无法开始练习。已保留你的选择，可以重试。';
  }));
  historyPanel.addEventListener('click',async event => {
    const remove = event.target.closest('[data-delete-session]');
    if (remove) {
      const id = String(remove.dataset.deleteSession);
      const item = sessions.find(session => String(session.id) === id);
      if (!item || !await confirmAction(`删除「${item.jobTitle}」的这条历史对话？`)) return;
      if (signal.aborted) return;
      task(remove,async () => {
        await request('/interviews/'+encodeURIComponent(id),{method:'DELETE',signal});
        const index = sessions.findIndex(session => String(session.id) === id);
        if (index >= 0) sessions.splice(index,1);
        if (chat.dataset.session === id) {
          seat?.dispose();
          seat = null;
          chat.dataset.session = '';
          placeChat('setup');
          chat.replaceChildren();
          setup.open = true;
          $('summary',setup).textContent = '安排本场练习';
          const path = new URLSearchParams(location.hash.split('?')[1] || '');
          path.delete('session');
          path.set('work','1');
          history.replaceState(history.state,'','#interview?'+path);
        }
        updateHistory(chat.dataset.session || '');
        await loadTrash();
        notify('历史对话已删除。');
      })();
      return;
    }
    const button = event.target.closest('[data-session]');
    if (!button) return;
    task(button,async () => {
      const revision = ++viewRevision;
      const session = await request('/interviews/'+button.dataset.session,{signal});
      if (revision === viewRevision) showSession(session,true);
    })();
  });

  jobRequest.then(async({items,failed})=>{
    if (signal.aborted) return;
    if (selectedJob && !items.some(job=>String(job.id) === selectedJob)) {
      const selected = await request('/jobs/'+encodeURIComponent(selectedJob),{signal}).catch(()=>null);
      if (selected) items.unshift(selected);
    }
    if (signal.aborted) return;
    jobs.push(...items);
    const jobSelect = form.elements.jobId;
    const jobStatus = $('[data-job-status]',form);
    jobSelect.innerHTML = '<option value="">选择岗位</option>' + options(jobs,selectedJob,item=>item.title+' · '+item.company);
    jobSelect.disabled = !jobs.length;
    if (failed || !jobs.length || (selectedJob && !jobSelect.value)) {
      jobStatus.textContent = failed ? '岗位列表暂时无法读取，可以刷新后重试。'
        : jobs.length ? '原来选择的岗位不可用，请重新选择。' : '目前没有可选岗位。';
      jobStatus.hidden = false;
    }
    if (jobSelect.value) jobSelect.dispatchEvent(new Event('change'));
  });

  const explicit = query.get('session');
  if (explicit) {
    try {
      const revision = ++viewRevision;
      const session = sessions.find(item => String(item.id) === explicit)
        || await request('/interviews/'+encodeURIComponent(explicit),{signal});
      if (revision === viewRevision) showSession(session,false);
    } catch {
      if (signal.aborted || chat.dataset.session) return;
      status.textContent = '暂时无法打开这场面试。可以从练习记录重新选择。';
      status.hidden = false;
    }
  } else if (!selectedJob && !query.has('room')) {
    const recent = sessions.find(item => item.status === 'IN_PROGRESS');
    if (recent) showSession(recent,false);
    else if (chosenResume) loadStories(chosenResume).then(loadTrash);
  } else if (chosenResume) {
    loadStories(chosenResume).then(loadTrash);
  }
}

function interviewFeedback(session) {
  return advisoryFeedback((session.messages || []).findLast(message => message.role === 'user' && message.feedback)?.feedback);
}

function previousQuestions(session) {
  const messages = session.messages || [];
  return messages.filter((message,index) => message.role !== 'assistant'
    || (index !== messages.length - 1 && messages[index-1]?.feedback !== message.content));
}

async function undoInterview(session, signal) {
  const updated = await request('/interviews/'+session.id+'/undo',{method:'POST',data:{},signal});
  for (const key of answerDrafts.keys()) {
    if (key.startsWith(session.id+':')) answerDrafts.delete(key);
  }
  return updated;
}

function renderInterviewSummary(chat, session, signal, onUpdate, moveFocus) {
  chat.dataset.session = session.id;
  const mode = session.interviewMode || '综合面';
  const messages = session.messages || [];
  const latestFeedback = interviewFeedback(session);
  const latestPrompt = messages.at(-1)?.role === 'assistant' ? messages.at(-1).content : '';
  const savedAnswers = messages.filter(message=>message.role==='user');
  const verified = (session.skillEvidence || []).find(skill=>skill.verified && skill.evidence?.length);
  const usedStoryCount = (session.usedStoryIds || []).length;
  const earlier = previousQuestions(session);
  chat.innerHTML = `<header class="interview-round">
      <div><p class="session-mode">${esc(mode)} · ${esc(session.difficulty)}</p><h2>${esc(session.jobTitle)}</h2></div>
      <div class="interview-round-tools">
        <span class="chip">${esc(scoreVersionLabel(session) || '已完成')}</span>
        ${savedAnswers.length ? '<button class="quiet undo-answer" type="button">← 撤回上一题</button>' : ''}
      </div>
    </header>
    <div class="interview-current" aria-live="polite">
      <h3>练习总结</h3><p class="pre-line">${esc(latestPrompt)}</p>
    </div>
    ${link('growth?work=1&session='+encodeURIComponent(session.id)+'&resume='+encodeURIComponent(session.resumeId)+'&job='+encodeURIComponent(session.jobId),'去成长花园复盘 ↗','button primary')}
    ${latestFeedback ? `<details class="interview-feedback" open>
      <summary>最后一轮反馈</summary><p class="pre-line">${esc(latestFeedback)}</p>
    </details>` : ''}
    <section class="interview-finish-sheet"><h3>这次留下的成果</h3><p>${verified ? esc(verified.skill+' · '+verified.evidence[0]) : '已保存 '+savedAnswers.length+' 次回答，可在成长记录中继续回看。'}</p>${usedStoryCount ? '<p>本场实际引用了 '+usedStoryCount+' 条跨场次故事记忆。</p>' : ''}<h3>下一次可以练什么</h3><p>${esc(latestFeedback || '回看本场回答，选一个需要补充具体过程或结果的问题再练一次。')}</p></section>
    <section class="interview-diagnosis"><button class="quiet" id="diagnose-session" type="button">查看本场简历诊断</button><div class="diagnosis-inline" aria-live="polite"></div></section>
    ${earlier.length ? `<details class="interview-past">
      <summary>查看之前的问答</summary>
      <div class="chat-scroll">${earlier.map(message=>`<article class="bubble ${message.role==='user'?'own':''}">
        <strong>${message.role==='user'?'我的回答':'陪练'}</strong><p>${esc(message.content)}</p>
        ${message.feedback?`<small>${esc(message.feedback)}</small>`:''}
      </article>`).join('')}</div>
    </details>` : ''}`;
  const diagnose = $('#diagnose-session',chat);
  diagnose?.addEventListener('click',task(diagnose,async()=>{
    const output = $('.diagnosis-inline',chat);
    output.textContent = '正在整理本场面试证据…';
    try {
      const report = await request('/diagnoses',{method:'POST',signal,data:{resumeId:session.resumeId,jobId:session.jobId}});
      if (output.isConnected) renderReport(output,report);
    } catch (cause) {
      if (output.isConnected) output.textContent = cause.message;
    }
  }));
  const undo = $('.undo-answer',chat);
  undo?.addEventListener('click',task(undo,async()=>{
    if (!await confirmAction('撤回最后一次回答会重新打开本场面试，并移除本场生成的成长故事。继续吗？')) return;
    const updated = await undoInterview(session,signal);
    if (chat.dataset.session === String(session.id)) onUpdate(updated,true);
  }));
  if (moveFocus) $('.button.primary',chat)?.focus({preventScroll:true});
}

export async function growth(root, signal, query) {
  root.innerHTML = `<div class="growth-greenhouse">
    <section class="growth-hero" aria-labelledby="growth-title">
      <img class="growth-landscape" src="/atelier/visuals/growth-field-station.webp" alt="" fetchpriority="high">
      <div class="growth-hero-inner">
        <div class="growth-hero-copy">
          ${link('growth','← 返回成长花园','growth-return')}
          <h1 id="growth-title">成长记录</h1>
          <p>回看练习、简历诊断与能力证据。</p>
        </div>
        <section class="growth-glass" aria-label="所选日期的累计记录">
          <div class="growth-glass-head"><span>截至所选记录</span><time data-growth-date>—</time></div>
          <dl><div><dt>完成练习</dt><dd data-growth-sessions>—</dd></div><div><dt>简历诊断</dt><dd data-growth-reports>—</dd></div><div><dt>已有证据的技能</dt><dd data-growth-skills>—</dd></div></dl>
          <div class="growth-plot" hidden aria-hidden="true">
            <span>完成练习累计</span>
            <svg viewBox="0 0 280 42" preserveAspectRatio="none" focusable="false">
              <path class="growth-plot-grid" d="M4 10H276 M4 24H276 M4 38H276"/>
              <polyline class="growth-plot-all" points=""/><polyline class="growth-plot-past" points=""/><circle r="3"/>
            </svg>
          </div>
        </section>
        <section id="growth-options"><h2>时间轴</h2><p class="growth-loading" role="status">正在读取练习与诊断记录…</p></section>
        <div class="workspace columns growth-layout">
          <section class="panel" id="growth-report" aria-label="记录详情" aria-live="polite" tabindex="0" hidden></section>
        </div>
      </div>
    </section>
  </div>`;
  const choices = $('#growth-options',root), target = $('#growth-report',root);
  const glass = $('.growth-glass',root);
  playHarborSequence($('.growth-hero',root),motion => motion
    .from($('.growth-landscape',root),{scale:1.025,duration:.75},0)
    .from(glass,{y:10,opacity:.7,duration:.38},.05),signal);
  let reportRows, sessionRows;
  try {
    [reportRows,sessionRows] = await Promise.all([request('/diagnoses',{signal}),request('/interviews',{signal})]);
  } catch (cause) {
    if (signal.aborted) return;
    choices.innerHTML = `<h2>时间轴</h2><p role="status">暂时无法读取成长记录。${esc(cause.message)}</p><button type="button" class="quiet" data-growth-retry>重试</button>`;
    $('[data-growth-retry]',choices).onclick = () => growth(root,signal,query);
    return;
  }
  const reports = filterDemo(reportRows);
  const sessions = filterDemo(sessionRows);
  if (signal.aborted) return;
  const completed = sessions.filter(item=>item.status==='COMPLETED');
  const events = [
    ...completed.map(item=>({type:'session', item, time:item.updatedAt, title:item.jobTitle, label:`${dataKindLabel(item)}面试${item.scoreComparable ? '' : ' · 旧评分规则'}`})),
    ...reports.map(item=>({type:'report', item, time:item.createdAt, title:item.targetRole, label:`${dataKindLabel(item)}简历诊断`}))
  ].sort(byRecent);
  const session = completed.find(item=>String(item.id)===query.get('session'))
    || completed.find(item=>String(item.resumeId)===query.get('resume') && String(item.jobId)===query.get('job'));
  const requested = session
    ? events.find(entry=>entry.type==='session' && entry.item===session)
    : events.find(entry=>entry.type==='report' && String(entry.item.id)===query.get('report'));
  if (!events.length) {
    choices.innerHTML = `<h2>时间轴</h2><p>完成第一场面试后，就能在这里回看当时的回答与反馈。</p>${link('interview?work=1&room=window','去面试咖啡馆','button primary')}`;
    $('.growth-glass-head span',glass).textContent = '累计记录';
    $$('dd',glass).forEach(value => { value.textContent = '0'; });
    return;
  }

  target.hidden = false;
  choices.innerHTML = `<header class="growth-index-head"><h2>时间轴</h2><span>${events.length} 条记录</span></header>
    <ol class="growth-timeline" aria-label="面试和诊断，最近记录在前"></ol>`;
  const timeline = $('.growth-timeline',choices);
  timeline.insertAdjacentHTML('afterend',`<label class="growth-ruler">翻阅日期 <output></output>
    <input type="range" min="0" max="${events.length-1}" aria-label="按日期翻阅档案">
    <span><small>最早</small><small>最近</small></span></label>`);
  const ruler = $('input',choices), rulerDate = $('output',choices);
  ruler.oninput = ()=>{
    const entry = events[events.length-1-Number(ruler.value)];
    updateRuler(entry);
  };
  ruler.onchange = ()=>show(events[events.length-1-Number(ruler.value)],true);
  if (completed.length > 1) {
    $('.growth-index-head',choices).insertAdjacentHTML('beforeend','<button type="button" class="quiet compare-answers">并排回看两次回答</button>');
    $('.compare-answers',choices).onclick = ()=>{
      const first = active?.type==='session' ? active.item : completed[0];
      const previous = active;
      comparePractice(target,completed,first,()=>{
        show(previous || {type:'session',item:first,time:first.updatedAt,title:first.jobTitle,label:`${dataKindLabel(first)}面试${first.scoreComparable ? '' : ' · 旧评分规则'}`},true);
      });
    };
  }
  let active;

  function byRecent(a,b) {
    return String(b.time || '').localeCompare(String(a.time || ''));
  }

  function renderTimeline() {
    $('.growth-index-head > span',choices).textContent = `${events.length} 条记录`;
    timeline.innerHTML = events.map((entry,i)=>`
      <li data-kind="${entry.type}"><button class="row" type="button" data-record="${i}" aria-pressed="${entry===active}">
        <small><time>${date(entry.time)}</time></small><strong>${esc(entry.title)}</strong><span>${entry.label}</span>
      </button></li>`).join('');
  }

  function updateRuler(entry) {
    rulerDate.textContent = date(entry.time);
    ruler.setAttribute('aria-valuetext',date(entry.time)+' · '+entry.title);
    ruler.style.setProperty('--growth-progress',`${100 * Number(ruler.value) / Math.max(1,events.length-1)}%`);
  }

  function updateGlass(entry) {
    // Include all records with the selected timestamp.
    const through = events.filter(record => byRecent(entry,record) <= 0);
    const practice = through.filter(record => record.type === 'session');
    const verified = new Set(practice.flatMap(record => (record.item.skillEvidence || [])
      .filter(skill => skill.verified && skill.skill).map(skill => skill.skill.trim()).filter(Boolean)));
    $('[data-growth-date]',glass).textContent = date(entry.time);
    $('[data-growth-sessions]',glass).textContent = practice.length;
    $('[data-growth-reports]',glass).textContent = through.length-practice.length;
    $('[data-growth-skills]',glass).textContent = verified.size;
    const plot = $('.growth-plot',glass);
    let count = 0;
    const chronological = [...events].reverse();
    const points = chronological.map((record,index) => {
      if (record.type === 'session') count++;
      return [4 + 272 * index / Math.max(1,events.length-1),38 - 32 * count / Math.max(1,completed.length)];
    });
    const selected = chronological.indexOf(entry);
    const [x,y] = points[selected];
    $('.growth-plot-all',plot).setAttribute('points',points.join(' '));
    $('.growth-plot-past',plot).setAttribute('points',points.slice(0,selected+1).join(' '));
    $('circle',plot).setAttribute('cx',x);
    $('circle',plot).setAttribute('cy',y);
    plot.hidden = !completed.length;
  }

  function show(entry, remember = false) {
    const direction = Math.sign(events.indexOf(entry)-events.indexOf(active));
    active = entry;
    ruler.max = events.length-1;
    ruler.value = events.length-1-events.indexOf(entry);
    ruler.disabled = events.length<2;
    updateRuler(entry);
    updateGlass(entry);
    if (direction && remember) playHarborSequence(glass,motion => motion.from($$('dd',glass),{y:3,opacity:.68,duration:.23}),signal);
    for (const button of $$('[data-record]',timeline)) {
      button.setAttribute('aria-pressed',String(events[Number(button.dataset.record)] === entry));
    }
    if (remember) {
      window.history.replaceState(window.history.state,'','#growth?work=1&'+entry.type+'='+encodeURIComponent(entry.item.id));
    }
    target.dataset.recordKind = entry.type;
    target.scrollTop = 0;
    if (entry.type === 'report') {
      renderReport(target,entry.item);
      const score = $('.diagnosis-score',target);
      const progress = `${Math.min(100,Math.max(0,Number(entry.item.overallScore)||0))}%`;
      score?.style.setProperty('--score-progress',progress);
      if (score) playHarborSequence(score,motion => motion.from(score,{opacity:.6,scale:.96,duration:.4}),signal);
    }
    else renderPractice(entry.item);
    if (remember) playHarborSequence(target,motion => motion.from(target.children,{opacity:.65,y:5,duration:.25,stagger:.025}),signal);
    const chosen = $('[data-record][aria-pressed="true"]',timeline);
    if (chosen) {
      const listBounds = timeline.getBoundingClientRect();
      const rowBounds = chosen.getBoundingClientRect();
      if (rowBounds.top < listBounds.top) timeline.scrollTop += rowBounds.top - listBounds.top;
      else if (rowBounds.bottom > listBounds.bottom) timeline.scrollTop += rowBounds.bottom - listBounds.bottom;
    }
    unfoldRecord(target,direction,signal);
  }

  function renderPractice(item) {
    const turns = growthTurns(item);
    const latestFeedback = turns.at(-1)?.feedback || '';
    const versionLabel = scoreVersionLabel(item);
    const normalizeQuestion = question => (question || '').replace(/[\s？?。]+/g,'');
    const sameContext = previous => (item.jobId != null ? String(previous.jobId) === String(item.jobId) : previous.jobTitle === item.jobTitle)
      && previous.interviewMode === item.interviewMode && previous.dataKind === item.dataKind;
    let comparison;
    for (const { item:previous } of events.filter(record => record.type === 'session')) {
      if (String(previous.updatedAt) >= String(item.updatedAt) || !sameContext(previous)) continue;
      const earlier = growthTurns(previous);
      const current = turns.findLast(turn => normalizeQuestion(turn.question)
        && earlier.some(old => normalizeQuestion(old.question) === normalizeQuestion(turn.question)));
      if (!current) continue;
      comparison = { previous, current, earlier:earlier.findLast(old => normalizeQuestion(old.question) === normalizeQuestion(current.question)) };
      break;
    }
    target.innerHTML = `<p class="record-type">${esc(item.interviewMode || '综合面')}复盘 · ${esc(dataKindLabel(item))}${versionLabel ? ` · ${esc(versionLabel)}` : ''}</p><h2 tabindex="-1">${esc(item.jobTitle)}</h2>
      ${comparison ? `<details class="growth-comparison disclosure"><summary>前后变化 · 查看同一道题的两次回答</summary>
        <p class="journal-question">${esc(comparison.current.question)}</p><div class="answer-spread">
          <section><h3>上一次</h3><time>${date(comparison.previous.updatedAt)}</time><p class="pre-line">${esc(comparison.earlier.answer)}</p></section>
          <section><h3>这一次</h3><time>${date(item.updatedAt)}</time><p class="pre-line">${markGrowthChange(comparison.earlier.answer,comparison.current.answer)}</p></section>
        </div></details>` : ''}
      <div class="journal-spread"><section><h3>当时的回答</h3>
        ${turns.length ? `<p class="journal-question">${esc(turns.at(-1).question)}</p><p class="pre-line">${esc(turns.at(-1).answer)}</p>` : '<p>这次记录还没有保存回答。</p>'}
      </section><section><div class="journal-action"><h3>下一次怎么改</h3><p class="pre-line">${esc(latestFeedback || '完成一轮回答后，这里会显示对应反馈。')}</p></div>
      ${link('interview?work=1&job='+encodeURIComponent(item.jobId)+'&resume='+encodeURIComponent(item.resumeId),'带着这个岗位再练一次','button primary')}</section></div>
      <section class="growth-evidence" aria-label="本次练习的技能证据"><h3>能力证据</h3>
        ${item.skillEvidence?.length ? `<div class="growth-evidence-grid">${item.skillEvidence.map(skill=>`<details><summary><strong>${esc(skill.skill)}</strong><span>${skill.verified?'已有回答证据':'待补充证据'}</span></summary>
          ${skill.evidence?.length ? `<ul>${skill.evidence.map(proof=>`<li>${esc(proof)}</li>`).join('')}</ul>` : '<p>这项技能暂无可展开的回答证据。</p>'}</details>`).join('')}</div>` : '<p>这次练习还没有保存技能证据，可以先从上面的原回答开始复盘。</p>'}
      </section>
      <form class="growth-action">
        <input type="hidden" name="session" value="${esc(item.id)}">
        <button class="button primary" type="submit">生成简历诊断</button>
        <p class="muted">结合这份简历、目标岗位和已有的面试记录，整理接下来可以改的地方。</p>
      </form>
      ${turns.length ? `<details class="disclosure"><summary>查看这场练习的问题、回答与反馈</summary>
        ${turns.map((turn,index)=>`<article class="note round-record"><strong>第 ${index+1} 轮</strong>
          <h4>问题</h4><p class="pre-line">${esc(turn.question || '这轮未保存问题')}</p>
          <h4>你的回答</h4><p class="pre-line">${esc(turn.answer)}</p>
          <h4>建议反馈</h4><p class="pre-line">${esc(turn.feedback || '这轮暂无建议反馈')}</p>
        </article>`).join('')}
      </details>` : ''}`;
    const pair = $('.growth-comparison',target);
    pair?.addEventListener('toggle',() => {
      if (pair.open) playHarborSequence(pair,motion => motion.from($('.answer-spread',pair),{opacity:.56,y:5,duration:.24}),signal);
    });
    $('form',target).addEventListener('submit',task($('button',target),async()=>{
      const report = await request('/diagnoses',{method:'POST',signal,data:{resumeId:item.resumeId,jobId:item.jobId}});
      if (signal.aborted) return;
      const index = events.findIndex(entry=>entry.type==='report' && entry.item.id===report.id);
      if (index >= 0) events.splice(index,1);
      const record = {type:'report',item:report,time:report.createdAt,title:report.targetRole,label:`${dataKindLabel(report)}简历诊断`};
      events.push(record);
      events.sort(byRecent);
      const stillReviewing = active.item === item;
      renderTimeline();
      if (stillReviewing) {
        show(record,true);
        $('h2',target).focus({preventScroll:true});
      }
    }));
  }

  timeline.addEventListener('click',event=>{
    const button = event.target.closest('[data-record]');
    if (button) show(events[Number(button.dataset.record)],true);
  });
  renderTimeline();
  show(requested || events[0]);
  playHarborSequence(choices,motion => motion.from(choices,{y:8,opacity:.7,duration:.38}),signal);
}

function growthTurns(session) {
  const messages = session.messages || [];
  return messages.flatMap((message,index) => message.role === 'user' ? [{
    question:messages[index-1]?.role === 'assistant' ? messages[index-1].content : '',
    answer:message.content,
    feedback:advisoryFeedback(message.feedback)
  }] : []);
}

function markGrowthChange(before, after) {
  const prior = Array.from(before || ''), current = Array.from(after || '');
  let start = 0, end = 0;
  const shared = Math.min(prior.length,current.length);
  while (start < shared && prior[start] === current[start]) start++;
  while (end < shared-start && prior[prior.length-1-end] === current[current.length-1-end]) end++;
  const tail = current.length-end;
  if (!prior.length || start === tail) return esc(after);
  return `${esc(current.slice(0,start).join(''))}<mark>${esc(current.slice(start,tail).join(''))}</mark>${esc(current.slice(tail).join(''))}`;
}

function comparePractice(target, sessions, first, onBack) {
  target.innerHTML = `<div class="compare-toolbar"><button type="button" class="quiet compare-back">← 返回上一步</button><h2 tabindex="-1">并排回看回答</h2></div><div class="answer-spread"></div>`;
  $('.compare-back',target).addEventListener('click',()=>onBack?.());
  const spread = $('.answer-spread',target);
  for (const [index,initial] of [first,sessions.find(item=>item!==first)].entries()) {
    spread.insertAdjacentHTML('beforeend',`<section class="answer-leaf">
      <label>${index?'右侧练习':'左侧练习'}<select data-session-choice>${options(sessions,initial.id,item=>item.jobTitle+' · '+date(item.updatedAt))}</select></label>
      <label>问题<select data-round-choice></select></label><div class="answer-entry"></div></section>`);
    const column = spread.lastElementChild, session = $('[data-session-choice]',column);
    const round = $('[data-round-choice]',column), entry = $('.answer-entry',column);
    let turns;
    function answer() {
      const item = turns[Number(round.value)];
      entry.innerHTML = item ? `<h3>当时的问题</h3><p>${esc(item.question || '这轮未保存问题')}</p>
        <h3>你的回答</h3><p class="pre-line">${esc(item.answer)}</p>
        <h3>建议反馈</h3><p class="pre-line">${esc(item.feedback || '这轮未保存反馈')}</p>` : empty('这次练习没有保存回答');
    }
    function load() {
      turns = growthTurns(sessions.find(item=>String(item.id)===session.value));
      round.closest('label').hidden = !turns.length;
      round.innerHTML = turns.map((item,i)=>`<option value="${i}">${i+1}. ${esc(item.question?.slice(0,60) || '回答')}</option>`).join('');
      answer();
    }
    session.onchange = load;
    round.onchange = answer;
    load();
  }
  $('.compare-toolbar h2',target).focus({preventScroll:true});
  $('.compare-toolbar h2',target).scrollIntoView({block:'nearest'});
}

export function renderReport(target, report){
  const evidence = report.evidence || [];
  const evidenceLabel = status => status === 'VERIFIED' ? '有证据' : status === 'PARTIAL' ? '证据不完整' : '待确认';
  const delta = report.scoreDelta == null ? '' : report.scoreDelta > 0 ? `较上次 +${report.scoreDelta}` : report.scoreDelta < 0 ? `较上次 ${report.scoreDelta}` : '与上次持平';
  target.innerHTML = `<header class="diagnosis-heading">
    <div><p class="record-type">简历诊断</p><h2 tabindex="-1">${esc(report.targetRole)}</h2>
      ${report.rubricLabel ? `<p class="diagnosis-rubric">${esc(report.rubricLabel)}</p>` : ''}
      ${report.confidence ? `<p class="diagnosis-confidence">证据可信度：${esc(report.confidence)}</p>` : ''}
    </div>
    ${report.overallScore==null?'':`<div class="diagnosis-score-wrap"><p class="diagnosis-score" style="--score-progress:${Math.min(100,Math.max(0,Number(report.overallScore)||0))}%" aria-label="综合评分 ${esc(report.overallScore)}，满分 100"><strong>${esc(report.overallScore)}</strong><span>/ 100</span></p>${delta?`<small class="diagnosis-delta">${esc(delta)}</small>`:''}</div>`}
    </header>
    <div class="diagnosis-layout"><div class="diagnosis-advice">
    ${report.suggestions?.length ? `<section class="report-actions"><h3>下一步怎么改</h3>
      ${report.suggestions.map((item,i)=>`<article class="note" style="--reveal-delay:${Math.min(i,5)*65}ms">
        ${i===0?'<small class="record-type">可以先改这一处</small>':''}
        <p class="suggestion-action">${esc(item.action || item.issue)}</p>
        ${item.example?`<blockquote><small>参考写法</small><p>${esc(item.example)}</p></blockquote>`:''}
        ${item.action && item.issue ? `<details class="suggestion-evidence"><summary>查看这条建议的依据</summary><p>${esc(item.issue)}</p></details>` : ''}
        ${i===0 && report.resumeId ? link('studio?work=1&resume='+encodeURIComponent(report.resumeId),'打开这份简历修改','quiet report-next') : ''}
      </article>`).join('')}
    </section>` : ''}
    ${report.strengths?.length ? `<details class="disclosure"><summary>这次已经做好的地方</summary><ul class="report-strengths">${report.strengths.map(item=>`<li>${esc(item)}</li>`).join('')}</ul></details>` : ''}
    </div><aside class="diagnosis-evidence" aria-label="诊断依据与学习路线">
    ${evidence.length ? `<section class="diagnosis-proof"><div class="diagnosis-proof-heading"><h3>证据与待确认</h3><span>共 ${evidence.length} 个维度</span></div>
      <div class="diagnosis-proof-list">${evidence.map(item=>`<article class="diagnosis-proof-item" data-status="${esc(item.status)}">
        <div><strong>${esc(item.dimension)}</strong><span>${esc(evidenceLabel(item.status))}</span></div>
        <p>${esc(item.excerpt || '当前简历没有找到可引用原文')}</p>
        <small>${esc(item.source || '简历')} · ${esc(item.detail || '')}</small>
      </article>`).join('')}</div>
    </section>` : ''}
    <details class="disclosure report-details"${target.id==='growth-report' && report.dimensions?.length?' open':''}><summary>诊断依据与评分</summary>
      <p>${report.summary ? esc(report.summary) : `本次简历诊断 · ${esc(report.overallScore)} 分`}</p>
      ${(report.dimensions || []).map(item=>`<div class="metric"><span>${esc(item.name)}</span><meter aria-label="${esc(item.name)}" min="0" max="100" value="${Number(item.score)||0}"></meter><strong>${esc(item.score)}</strong><small>${esc(item.comment)}</small></div>`).join('')}
    </details>
    ${report.jobMatchBreakdown?.length ? `<details class="disclosure"><summary>岗位匹配依据</summary>
      <ul>${report.jobMatchBreakdown.map(item=>`<li>${esc(item.label || item.key)} · ${esc(item.detail || item.contribution)}</li>`).join('')}</ul></details>`:''}
    ${report.agentTrace?.length ? `<details class="disclosure"><summary>查看分析记录</summary><ol>${report.agentTrace.map(item=>`<li>${esc(item)}</li>`).join('')}</ol></details>`:''}
    ${report.learningPlan ? `<details class="disclosure"><summary>查看学习路线</summary>${learning(report.learningPlan)}</details>` : ''}
    </aside></div>`;
  revealHarborPanel(target,'.diagnosis-heading,.diagnosis-evidence');
}

export function learning(plan) {
  return `<p>${esc(plan?.summary)}</p><div class="stack">${(plan?.modules || []).map(item=>`<div class="note"><strong>${esc(item.title)} · ${esc(item.duration)}</strong><p>${esc(item.objective)}</p><p>${esc(item.deliverable)}</p></div>`).join('')}</div>`;
}
