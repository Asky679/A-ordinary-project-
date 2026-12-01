
import { request } from './api.js';
import { $, $$, esc, options, empty, error, link, task, chips } from './ui.js';
import { learning, renderReport } from './practice.js?v=growth-archive-1';
import { postingPath } from './job-sky-layout.js';
import { filterDemo } from './auth.js';
import { traceRun } from './interior-motion.js?v=task-interiors-3';
import { activeResumeId, bindResumeChoice } from './resume-choice.js';

const stages = ['读取简历','匹配岗位','创建练习','整理建议','生成学习路线'];
const plannedStages = stages.map(label=>`<li>${label}</li>`).join('');

export async function workflow(root,signal) {
  root.innerHTML = `<section class="workspace workflow-desk">
    <form class="panel flow workflow-form">
      <h2>安排求职准备</h2>
      <p class="muted">用一份简历生成岗位建议、面试练习和学习路线。</p>
      <label>选择简历<select name="resumeId" required></select></label>
      <label>目标岗位<select name="jobId"><option value="">由系统推荐</option></select></label>
      <button type="submit" class="button primary" disabled>运行准备流程</button>
      <p class="workflow-status muted" role="status">正在读取服务状态…</p>
      <button class="quiet" type="button" data-jump-skills>查看技能图谱与学习路线 ↓</button>
    </form>
    <section class="panel workflow-journal" aria-label="准备流程记录">
      <h2>准备流程</h2>
      <ol class="workflow-stages">${plannedStages}</ol>
      <div id="workflow-result" aria-live="polite">${empty('准备好后，可以开始运行')}</div>
    </section>
    <section class="panel workflow-skills">
      <h2 tabindex="-1">技能图谱与学习路线</h2>
      <form class="fields">
        <label>目标方向<select name="role"><option>Java 后端开发</option><option>前端开发</option><option>AI 大模型应用开发</option><option>数据分析</option></select></label>
        <label>对照简历<select name="resumeId"><option value="">查看通用图谱</option></select></label>
        <button type="submit" class="button">查看技能图谱</button><button type="button" class="quiet" data-learn>生成学习路线</button>
      </form>
      <div class="skill-graph-output" aria-live="polite"></div>
    </section>
  </section>`;
  const form = $('form',root), button = $('button',form), output = $('#workflow-result',root);
  const [resumes,jobs,status] = await Promise.allSettled([
    request('/resumes',{signal}),request('/jobs?limit=200',{signal}),request('/agent/status',{signal})
  ]);
  if (signal.aborted) return;
  const items = resumes.status==='fulfilled' ? filterDemo(resumes.value) : [];
  form.elements.resumeId.innerHTML = options(items,activeResumeId(),item=>item.ownerName+' · '+item.targetRole);
  if (jobs.status==='fulfilled') form.elements.jobId.insertAdjacentHTML('beforeend',options(jobs.value,'',item=>item.title+' · '+item.company));
  $('.workflow-status',form).textContent = status.status==='fulfilled' ?
    (status.value.mode==='LANGCHAIN4J_ONLINE' ? '在线模型' : '本地推理')+' · '+(status.value.mcpEnabled?'已配置 MCP 岗位源':'使用项目岗位源')
    : '服务状态暂时不可读取';
  const skills = $('.workflow-skills',root);
  bindResumeChoice(form.elements.resumeId,items,signal,{onChange:()=>{
    const resume = $('select[name="resumeId"]',skills);
    resume.value = form.elements.resumeId.value;
    resume.dispatchEvent(new Event('change'));
  }});
  bindSkills(skills,items,signal,id=>{
    form.elements.resumeId.value = id;
    form.elements.resumeId.dispatchEvent(new Event('change'));
  });
  $('[data-jump-skills]',form).onclick = ()=>{
    $('h2',skills).focus({preventScroll:true});
    skills.scrollIntoView({block:'start'});
  };
  if (!items.length) {
    output.innerHTML = resumes.status==='rejected' ? error(resumes.reason) : empty('先保存一份简历')+link('studio?work=1','打开简历编辑台 →');
    return;
  }
  button.disabled = false;

  let run;
  form.addEventListener('submit',task(button,async()=>{
    const payload = {resumeId:Number(form.elements.resumeId.value),jobId:Number(form.elements.jobId.value)||null};
    const signature = JSON.stringify(payload);
    const journal = $('.workflow-journal',root);
    const runStages = $('.workflow-stages',journal);
    if (!run || run.signature !== signature || run.next === stages.length) {
      run = {signature,next:0,resume:null,recommendations:[],jobId:payload.jobId};
      runStages.innerHTML = stages.map((label,index)=>`<li data-run-state="waiting"><button type="button" data-run-index="${index}" disabled><span>${index+1}</span>${label}</button><small>等待执行</small></li>`).join('');
      output.innerHTML = '';
    }
    const selects = [...form.querySelectorAll('select, .resume-context button')];
    selects.forEach(control=>control.disabled=true);
    $('.run-error',output)?.remove();
    journal.dataset.phase = 'running';
    button.textContent = '正在准备…';
    let step;
    try {
      while (run.next < stages.length) {
        step = runStages.children[run.next];
        step.dataset.runState = 'running';
        $('small',step).textContent = '正在执行';
        let body;
        if (run.next === 0) {
          run.resume = await request('/resumes/'+payload.resumeId,{signal});
          body = `<h3>${esc(run.resume.ownerName)}</h3><p>${esc(run.resume.targetRole)}</p><div class="chips">${chips(run.resume.skills || [])}</div>`;
        } else if (run.next === 1) {
          run.recommendations = await request('/jobs/recommend?'+new URLSearchParams({resumeId:payload.resumeId,limit:5}),{signal});
          run.jobId ||= run.recommendations[0]?.job?.id;
          body = run.recommendations.length ? run.recommendations.map(({job})=>link(postingPath(job.id),job.title+' · '+job.company,'row')).join('') : '<p>暂时没有匹配岗位。可以在左侧指定目标岗位后重新开始。</p>';
        } else if (run.next === 2) {
          if (!run.jobId) throw new Error('还没有目标岗位，请先选择一个岗位。');
          const session = await request('/interviews',{method:'POST',signal,data:{resumeId:payload.resumeId,jobId:run.jobId,difficulty:'标准',interviewMode:'综合面'}});
          body = link('interview?work=1&session='+encodeURIComponent(session.id),'继续这场面试','button primary');
        } else if (run.next === 3) {
          const diagnosis = await request('/diagnoses',{method:'POST',signal,data:{resumeId:payload.resumeId,jobId:run.jobId}});
          const panel = document.createElement('div');
          renderReport(panel,diagnosis);
          body = panel.innerHTML;
        } else {
          const path = await request('/learning-paths',{method:'POST',signal,data:{resumeId:payload.resumeId,targetRole:run.resume.targetRole}});
          body = learning(path);
        }
        if (signal.aborted) return;
        output.insertAdjacentHTML('beforeend',`<article class="run-deliverable" data-run-result="${run.next}"><h2>${stages[run.next]}</h2>${body}</article>`);
        step.dataset.runState = 'done';
        $('small',step).textContent = '已完成';
        $('button',step).disabled = false;
        run.next++;
        traceRun(journal,signal);
      }
      journal.dataset.phase = 'ready';
      button.textContent = '重新准备';
    } catch(cause) {
      if (signal.aborted) return;
      journal.dataset.phase = 'error';
      step.dataset.runState = 'error';
      $('small',step).textContent = '执行未完成';
      output.insertAdjacentHTML('beforeend',`<div class="run-error" role="alert">${error(cause)}<p>已完成的成果保留，点击“重试当前步骤”继续。</p></div>`);
      button.textContent = '重试当前步骤';
    } finally {
      $('.run-error',output)?.removeAttribute('hidden');
      selects.forEach(control=>control.disabled=false);
    }
  }));
  $('.workflow-stages',root).addEventListener('click',event=>{
    const step = event.target.closest('[data-run-index]');
    if (!step || step.disabled) return;
    const result = $('[data-run-result="'+step.dataset.runIndex+'"]',output);
    result?.scrollIntoView({block:'nearest',behavior:'smooth'});
  });

}

function bindSkills(panel,resumes,signal,onResumeChange) {
  const form = $('form',panel), target = $('.skill-graph-output',panel);
  const resume = form.elements.resumeId;
  resume.insertAdjacentHTML('beforeend',options(resumes,activeResumeId(),item=>item.ownerName+' · '+item.targetRole));
  bindResumeChoice(resume,resumes,signal,{showGeneric:true,onChange:()=>onResumeChange(resume.value)});
  let revision = 0;
  form.onsubmit = task($('[type="submit"]',form),async()=>{
    const stamp = ++revision;
    const query = new URLSearchParams({role:form.elements.role.value});
    if (resume.value) query.set('resumeId',resume.value);
    target.textContent = '正在读取技能关系…';
    try {
      const graph = await request('/skills/graph?'+query,{signal});
      if (signal.aborted || stamp!==revision) return;
      const nodes = graph.nodes || [];
      const categories = [...new Set(nodes.map(item=>item.category))];
      target.innerHTML = `<div class="graph-map">${categories.map(category=>`<section><h3>${esc(category)}</h3>
        ${nodes.filter(node=>node.category===category).map(node=>`<button class="quiet" type="button" data-node="${esc(node.id)}">${esc(node.label)}${node.owned?' · 已在简历':''}</button>`).join('')}
      </section>`).join('')}</div><div class="graph-node"></div>`;
      const details = $('.graph-node',target);
      for (const button of $$('[data-node]',target)) button.onclick = ()=>{
        const item = nodes.find(node=>String(node.id)===button.dataset.node);
        const relations = graph.links || [];
        const connected = ids=>ids.map(id=>nodes.find(node=>node.id===id)?.label).filter(Boolean);
        for (const candidate of $$('[data-node]',target)) candidate.setAttribute('aria-pressed',String(candidate===button));
        details.innerHTML = `<h3>${esc(item.label)}</h3><p>${esc(item.level)} · 岗位需求 ${esc(item.demand)}</p>
          <p>前置技能</p><div class="chips">${chips(connected(relations.filter(link=>link.target===item.id).map(link=>link.source))) || '图谱暂无记录'}</div>
          <p>后续技能</p><div class="chips">${chips(connected(relations.filter(link=>link.source===item.id).map(link=>link.target))) || '图谱暂无记录'}</div>`;
      };
    } catch (cause) {
      if (!signal.aborted && stamp===revision) target.innerHTML = error(cause);
    }
  });
  const button = $('[data-learn]',form);
  button.disabled = !resumes.length;
  button.onclick = task(button,async()=>{
    if (!resume.value) { resume.focus(); throw new Error('选择一份简历后可以生成个性化路线。'); }
    const stamp = ++revision;
    target.textContent = '正在整理学习阶段…';
    try {
      const result = await request('/learning-paths',{method:'POST',signal,data:{resumeId:Number(resume.value),targetRole:form.elements.role.value}});
      if (!signal.aborted && stamp===revision) target.innerHTML = learning(result);
    } catch (cause) {
      if (!signal.aborted && stamp===revision) target.innerHTML = error(cause);
    }
  });
}
