import { request, params } from './api.js';
import { $, $$, esc, chips, options, link, empty, error, showDialog, external, task } from './ui.js';
import { getJobSector } from './job-sectors.js';
import { postingPath, starTexture } from './job-sky-layout.js';
import { careerMap } from './career-map.js';
import { jobDeck, isSample } from './job-deck.js?v=page-deal-1';
import { holoSelect } from './holo-select.js?v=2';
import { filterDemo } from './auth.js';
import { playHarborSequence } from './harbor-motion.js';
import { scanJob } from './interior-motion.js?v=task-interiors-3';
import { activeResumeId, bindResumeChoice } from './resume-choice.js';

const PAGE_SIZE=24;

export function jobs(root, signal, query){
  if (query.has('posting')) return jobPosting(root,signal,query);
  const sectorId = query.get('sector');
  const sector = getJobSector(sectorId);
  const roleId = query.get('role');
  const role = sector && (Object.hasOwn(sector.roles,roleId) ? sector.roles[roleId] : Object.values(sector.roles)[0]);
  root.classList.toggle('sector-work',Boolean(sector));
  root.innerHTML = `
  <section class="job-observatory" data-presentation="idle" aria-label="职业机会观测台">
    <div class="observatory-space" aria-hidden="true"><img src="/atelier/visuals/observatory-blue-gold-stars-v2.webp" alt=""><div class="space-dust"></div><div class="space-vignette"></div></div><div class="observatory-hud" aria-hidden="true"><i></i><i></i><i></i><i></i><svg viewBox="0 0 1440 86" preserveAspectRatio="none"><path d="M35 46h310l18-12h42l18 12h127m340 0h127l18-12h42l18 12h310"/><path d="M603 77V53l24-24h186l24 24v24M46 65h43m1262 0h43"/></svg></div>
    <header class="observatory-top"><a class="back-link" href="#jobs?lobby=1">← 回到天文馆</a><span>启程 <i>/</i> 机会星域</span><nav><button type="button" data-open-career>职业星图 ↗</button><button type="button" data-open-console>观测设置</button><button type="button" data-observatory-motion aria-pressed="true">动效开</button><a href="#home">城市地图 ↗</a></nav></header>
    <div class="observatory-workspace workspace jobs-workspace"><div class="job-reading-desk"><section id="job-agent-result" aria-live="polite" hidden></section><p id="job-search-status" class="muted" role="status" hidden></p><div id="job-results"></div></div></div>
    <nav class="orbit-launcher" aria-label="开始岗位观测"><span>以你的经历，校准下一站</span><div><button type="button" data-launch-mode="match"><i>01</i> 简历匹配 <b>↗</b></button><button type="button" data-launch-mode="browse"><i>02</i> 自由搜索 <b>↗</b></button></div></nav>
    <button class="deck-stop" type="button" hidden>取消本次观测 ×</button>
    <dialog class="job-search-console" aria-label="岗位观测设置"><header><div><small>OBSERVATION SETTINGS</small><h2>选择你的观测坐标</h2></div><button type="button" data-close-console aria-label="关闭观测设置">×</button></header><aside class="job-filter-desk" aria-label="岗位筛选和分析工具">${sector?`<details class="observatory-sector"><summary>${esc(sector.name)} · ${esc(role.name)}</summary><nav>${Object.entries(sector.roles).map(([key,item])=>`<a href="#jobs?work=1&sector=${esc(sectorId)}&role=${esc(key)}"${item===role?' aria-current="page"':''}>${esc(item.name)}</a>`).join('')}</nav><p>${esc(role.duties)}</p><div class="chips">${chips(role.skills)}</div></details>`:''}
    <form class="panel search" id="job-search" data-mode="match" aria-label="筛选招聘岗位">
      <div class="search-mode-switch" role="group" aria-label="选择岗位筛选方式">
        <button type="button" class="search-mode-option" data-search-mode="match"><span>简历匹配</span></button>
        <button type="button" class="search-mode-option" data-search-mode="browse"><span>自由搜索</span></button>
      </div>
      <p class="search-mode-help" id="search-mode-help"><strong>先选择一份简历</strong>，系统会计算岗位适配度并优先显示更匹配的机会。</p>
      <label class="browse-only">搜索岗位<input type="search" name="keyword" placeholder="岗位、公司或技能"></label>
      <label>城市<select name="city"><option value="">所有城市</option></select></label>
      <label class="match-only search-resume-strong">匹配简历<select name="resumeId"><option value="">选择简历</option></select></label>
      <div class="job-search-actions"><button class="button primary" id="job-search-submit" type="submit">开始智能匹配</button><button class="quiet" type="button" id="refresh-jobs">同步岗位源</button></div>
      <details class="disclosure search-more"><summary>更多筛选</summary><div class="fields">
        <label>学历<select name="education"><option value="">不限</option><option>大专</option><option>本科</option><option>硕士</option><option>博士</option></select></label>
        <label>经验<select name="experience"><option value="">不限</option><option>经验不限</option><option>1-3年</option><option>3-5年</option><option>5-10年</option></select></label>
        <div class="salary-control">
          <label>最低月薪（K）<input name="salaryMin" type="number" min="0" max="999" placeholder="不限"></label>
          <input id="salary-range" type="range" min="0" max="100" value="0" aria-label="最低月薪，0 到 100 K">
        </div>
        <label>岗位分类<input name="category"></label>
        <label>行业<input name="industry"></label>
        <label data-match-sort>匹配结果排序<select name="sort"><option value="match">匹配优先</option><option value="latest">最新发布</option></select></label>
        <label data-browse-mode>检索方式<select name="mode"><option value="">关键词</option><option value="hybrid">混合检索</option></select></label>
        <label data-browse-mode>数据年份（混合检索）<input name="year" type="number" min="2000" max="2100"></label>
        <label>排除城市（简历匹配）<input name="excludedCities" placeholder="使用逗号分隔"></label>
      </div></details>
    </form>
    <p class="console-status" role="status"></p>
    <div class="job-tools"><button type="button" class="quiet match-only" id="job-agent">Agent 深度推荐</button>
      <details class="job-weights"><summary>查看岗位匹配权重</summary><div></div></details></div>

    </aside></dialog>
  </section><dialog class="career-explore-dialog" aria-label="职业星图"><button type="button" data-close-career aria-label="关闭职业星图">×</button><div id="career-map-content"></div></dialog>`;
  const form=$('#job-search',root), output=$('#job-results',root);
  const searchButton=$('button[type="submit"]',form);
  const refresh=$('#refresh-jobs',form);
  const salaryRange = $('#salary-range',form);
  const salaryInput = form.elements.salaryMin;
  const syncSalaryRange = () => { salaryRange.value = salaryInput.value || 0; };
  salaryInput.addEventListener('input',syncSalaryRange,{signal});
  salaryRange.addEventListener('input',() => { salaryInput.value = salaryRange.value === '0' ? '' : salaryRange.value; },{signal});
  const modeHelp=$('#search-mode-help',root);
  let searchMode = query.get('resumeId') ? 'match' : (query.get('search')==='browse' || query.get('q') || query.get('careerRole') ? 'browse' : 'match');
  let careerRole = query.get('careerRole') || '';
  let careerRoleName = '';
  function setSearchMode(mode, execute=false){
    searchMode = mode === 'browse' ? 'browse' : 'match';
    form.dataset.mode = searchMode;
    $$('[data-search-mode]',form).forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.searchMode===searchMode)));
    form.elements.keyword.disabled = searchMode !== 'browse';
    form.elements.resumeId.disabled = searchMode !== 'match';
    $('[data-match-sort]',form).hidden = searchMode !== 'match';
    form.elements.mode.disabled = searchMode === 'match';
    form.elements.year.disabled = searchMode === 'match';
    $$('[data-browse-mode]',form).forEach(label=>label.hidden=searchMode==='match');
    searchButton.textContent = searchMode === 'match' ? '开始智能匹配' : '搜索岗位';
    const agentAction = $('#job-agent',root);
    if(agentAction) agentAction.hidden = searchMode !== 'match';
    $('#job-agent-result',root).hidden=true;
    modeHelp.innerHTML = searchMode === 'match'
      ? '按简历匹配，查看你已有的优势和可补充的技能。'
      : '<strong>按岗位条件自由查找</strong>，不会叠加简历匹配排序。';
    if(searchMode === 'match') form.elements.keyword.value = '';
    if(execute) run(0,true);
  }
  $$('[data-search-mode]',form).forEach(button=>button.addEventListener('click',()=>{if(searchMode===button.dataset.searchMode)return;current?.abort();deck.idle();resultTools.innerHTML='';careerRole='';careerRoleName='';setSearchMode(button.dataset.searchMode);
    playHarborSequence(form,timeline=>timeline.from(modeHelp,{opacity:.64,y:3,duration:.23}),signal);
  },{signal}));
  const filterNames=['city','resumeId','education','experience','salaryMin','excludedCities','category','industry','sort','mode','year'];
  let current;
  let resultList=[];
  let lastQuery,pageRequest;
  form.elements.keyword.value = query.get('q') ?? (careerRole ? '' : role?.keyword ?? '');
  searchButton.disabled = refresh.disabled = true;
  output.innerHTML = '<div class="job-result-tools"></div><div class="job-deck-mount"></div>';
  const resultTools=$('.job-result-tools',output);
  const deck=jobDeck($('.job-deck-mount',output),signal,(item,detailSignal,target,similar)=>jobDetail({...item,resumeId:lastQuery?.resumeId},detailSignal,target,similar));
  const consoleDialog=$('.job-search-console',root),scene=$('.job-observatory',root),stopButton=$('.deck-stop',root);
  document.addEventListener('pointerdown',event=>{
    const choice=$('.job-page-choice[open]',resultTools);
    if(choice&&!choice.contains(event.target))choice.open=false;
  },{signal});
  function openConsole(mode){
    if(mode&&mode!==searchMode){current?.abort();deck.idle();resultTools.innerHTML='';careerRole='';careerRoleName='';setSearchMode(mode);}
    $('.console-status',root).textContent='';consoleDialog.showModal();
  }
  $$('[data-launch-mode]',root).forEach(button=>button.addEventListener('click',()=>openConsole(button.dataset.launchMode)));
  $$('[data-open-console]',root).forEach(button=>button.addEventListener('click',()=>openConsole()));
  $('[data-close-console]',root).addEventListener('click',()=>consoleDialog.close());
  const cancelSearch=()=>{current?.abort();deck.idle();resultTools.innerHTML='';$('.deck-counter',root).textContent='本次观测已取消';};
  stopButton.addEventListener('click',cancelSearch);
  root.addEventListener('job-deck-state',event=>{
    const phase=event.detail;scene.dataset.presentation=phase;
    const busy=['gathering','receiving','entering'].includes(phase);
    stopButton.hidden=!busy;
    $('.observatory-top',root).inert=busy;$('.orbit-launcher',root).inert=busy;
    document.querySelector('.bar').inert=busy;
  },{signal});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!stopButton.hidden&&!consoleDialog.open){event.preventDefault();cancelSearch();}},{signal});
  const careerDialog=$('.career-explore-dialog',root);
  $('[data-open-career]',root).addEventListener('click',()=>careerDialog.showModal());
  $('[data-close-career]',root).addEventListener('click',()=>careerDialog.close());
  const motionButton=$('[data-observatory-motion]',root);
  const syncMotion=()=>{const on=!document.body.classList.contains('no-motion');motionButton.textContent=on?'动效开':'动效关';motionButton.setAttribute('aria-pressed',String(on));};
  motionButton.addEventListener('click',()=>document.querySelector('#motion').click());
  document.addEventListener('atelier-motion-change',syncMotion,{signal});syncMotion();
  signal.addEventListener('abort',()=>{document.querySelector('.bar').inert=false;if(careerDialog.open)careerDialog.close();if(consoleDialog.open)consoleDialog.close();},{once:true});
  signal.addEventListener('abort',()=>current?.abort(),{once:true});

  function keepSearchPage(search,page){
    const active = new URLSearchParams(location.hash.split('?')[1]);
    active.set('work','1');
    if (search.searchMode === 'browse') active.set('search','browse');
    else active.delete('search');
    if (search.careerRole) {
      active.set('careerRole',search.careerRole);
      active.delete('q');
    } else {
      active.delete('careerRole');
      active.set('q',search.keyword??'');
    }
    for (const name of filterNames) {
      if (search[name]) active.set(name,search[name]);
      else active.delete(name);
    }
    if (page) active.set('page',String(page));
    else active.delete('page');
    history.replaceState(history.state,'','#jobs?'+active);
  }

  async function run(page=0, keepQuery=false, {pageTurn=0, playEntrance=!pageTurn}={}){
    const paginate=pageTurn!==0;
    const search=paginate?{...lastQuery}:{...Object.fromEntries(new FormData(form)),searchMode,careerRole,careerRoleName};
    const {keyword='',city='',resumeId='',mode,year,searchMode:modeForSearch,careerRole:roleForSearch,
      careerRoleName:roleName,...filters}=search;
    if(modeForSearch==='match'&&!resumeId){$('.console-status',root).textContent='先保存或选择一份简历，再开始匹配。';if(!consoleDialog.open)consoleDialog.showModal();form.elements.resumeId.focus();return;}
    current?.abort();
    const controller = new AbortController();
    current = controller;
    if(consoleDialog.open)consoleDialog.close();
    if (keepQuery&&!paginate) {
      try { localStorage.setItem('careernav-excluded-cities',JSON.stringify(filters.excludedCities.split(/[,，]/).map(city=>city.trim()).filter(Boolean))); } catch {}
      keepSearchPage(search,page);
    }
    const status = $('#job-search-status',root);
    const pageStatus=$('.job-page-status',resultTools);
    status.hidden = true;
    if(paginate){
      pageRequest=controller;
      pageStatus.textContent=`正在读取第 ${page+1} 页…`;
    }else{
      pageRequest=null;
      resultTools.innerHTML='';
      if(playEntrance)deck.loading(modeForSearch);
      else{status.textContent=`正在读取第 ${page+1} 页…`;status.hidden=false;}
    }
    try {
      let matches;
      let total;
      if(roleForSearch) {
        const data=await request('/career-map/roles/'+encodeURIComponent(roleForSearch)+'/jobs?'+params({city,page,size:PAGE_SIZE}),{signal:controller.signal});
        matches=(data.items || []).map(job=>({job}));
        total=data.total;
        search.careerRoleName=data.roleName || roleName;
      } else if(resumeId) {
        const data=await request('/jobs/recommend/page?'+params({keyword,city,resumeId,...filters,page,size:PAGE_SIZE}),{signal:controller.signal});
        matches=data.items || [];
        total=data.total;
      } else if (mode !== 'hybrid') {
        const data=await request('/jobs/page?'+params({
          keyword,city,sort:filters.sort,page,size:PAGE_SIZE,category:filters.category,
          industry:filters.industry,education:filters.education,
          experience:filters.experience,salaryMin:filters.salaryMin
        }),{signal:controller.signal});
        matches=(data.items || []).map(job=>({job}));
        total=data.total;
      } else {
        const keywordSearch = () => request('/jobs/page?'+params({
          keyword,city,sort:filters.sort,page,size:PAGE_SIZE,category:filters.category,
          industry:filters.industry,education:filters.education,
          experience:filters.experience,salaryMin:filters.salaryMin
        }),{signal:controller.signal});
        try {
          const rows=await request('/jobs/hybrid?'+params({query:keyword,city,year,limit:100}),{signal:controller.signal});
          matches=rows.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE).map(job=>({job}));
          total=rows.length;
        } catch (cause) {
          if (controller.signal.aborted) throw cause;
          status.textContent = year ? '混合检索暂时不可用，无法按该年份筛选。' : '混合检索暂时不可用，已切换为全量关键词分页。';
          status.hidden = false;
          if (year) throw new Error('暂时无法按年份检索，请清除年份后再试。');
          const data=await keywordSearch();
          matches=(data.items || []).map(job=>({job}));
          total=data.total;
        }
      }
      if(controller.signal.aborted) return;
      if(!playEntrance&&!paginate&&status.textContent.startsWith('正在读取第'))status.hidden=true;
      if ((keepQuery&&paginate)||(!keepQuery&&modeForSearch==='match'&&query.get('q')==='undefined')) keepSearchPage(search,page);
      const moveFocus=paginate&&resultTools.contains(document.activeElement);
      lastQuery=search;
      resultList=matches;
      render(total,page,{playEntrance,pageTurn});
      if(moveFocus) $('.job-page-choice summary',resultTools)?.focus({preventScroll:true});
    } catch(cause){
      if(controller.signal.aborted||signal.aborted)return;
      if(paginate)pageStatus.textContent=`第 ${page+1} 页读取失败，请重试。`;
      else{if(!playEntrance&&status.textContent.startsWith('正在读取第'))status.hidden=true;deck.fail(cause);}
    } finally {
      if(pageRequest===controller)pageRequest=null;
    }
  }

  function render(total,page,{playEntrance=false,pageTurn=0}={}){
    const matched=resultList.some(item=>jobScore(item)!=null);
    const pages=Math.ceil(total/PAGE_SIZE);
    $('.deck-heading h2',output).textContent=lastQuery.careerRole?(lastQuery.careerRoleName||'这个方向')+'的岗位':'接收你的下一种可能';
    resultTools.innerHTML=`${lastQuery.careerRole?'<button class="quiet" type="button" data-clear-career>清除职业方向 ×</button>':''}${matched?'<button class="quiet" type="button" id="rerank">Agent 细化分析 ↗</button>':''}${pages>1?pageControls(page,pages):''}`;
    deck.show(resultList,{total,mode:lastQuery.searchMode,playEntrance,pageTurn});
    $('[data-clear-career]',resultTools)?.addEventListener('click',()=>{careerRole='';careerRoleName='';run(0,true);});
    if(pages>1)bindPageControls(page,pages);
    const rerank=$('#rerank',resultTools);
    rerank?.addEventListener('click',task(rerank,async()=>{
      if(pageRequest)return;
      const list=resultList;
      const response=await request('/jobs/recommend/agent',{method:'POST',data:{resumeId:Number(lastQuery.resumeId),jobIds:list.slice(0,12).map(item=>item.job.id)},signal});
      if(pageRequest||resultList!==list||!rerank.isConnected)return;
      if(!response.available)throw new Error('Agent 当前不可用，仍可查看已有匹配分析。');
      const byId=new Map(response.items.map(item=>[item.jobId,item]));
      resultList=list.map(item=>({...item,agent:byId.get(item.job.id)}));
      if(lastQuery.sort!=='latest') resultList.sort((a,b)=>jobScore(b)-jobScore(a));
      render(total,page);
    }));
  }

  function bindPageControls(page,pages){
    const choice=$('.job-page-choice',resultTools),trigger=$('summary',choice);
    const jump=$('form',choice),number=jump.elements.pageNumber;
    const leaveChoice=()=>{choice.open=false;trigger.focus({preventScroll:true});};
    const switchPage=value=>{
      if(!Number.isSafeInteger(value)||value<0||value>=pages)return;
      if(choice.open)leaveChoice();
      if(value===page){
        pageRequest?.abort();pageRequest=null;
        $('.job-page-status',resultTools).textContent='';
        return;
      }
      run(value,true,{pageTurn:Math.sign(value-page)});
    };
    choice.addEventListener('toggle',()=>{if(choice.open){number.value=page+1;number.focus({preventScroll:true});number.select();}});
    choice.addEventListener('keydown',event=>{if(choice.open&&event.key==='Escape'){event.preventDefault();leaveChoice();}});
    jump.addEventListener('submit',event=>{event.preventDefault();switchPage(number.valueAsNumber-1);});
    $$('[data-page]',resultTools).forEach(button=>button.addEventListener('click',()=>switchPage(Number(button.dataset.page))));
  }
  const agentButton = $('#job-agent',root), agentResult = $('#job-agent-result',root);
  agentButton.addEventListener('click',task(agentButton,async()=>{
    const {resumeId,city,excludedCities} = Object.fromEntries(new FormData(form));
    if (!resumeId) { form.elements.resumeId.focus(); throw new Error('先选择用于匹配的简历。'); }
    if(consoleDialog.open)consoleDialog.close();
    agentResult.hidden = false;
    agentResult.innerHTML = '<button type="button" class="job-agent-close">收起推荐 ×</button><p class="panel" role="status">正在检索岗位并核对技能要求…</p>';
    try {
      const report = await request('/diagnoses/agent?'+params({resumeId,city,excludedCities,limit:8}),{method:'POST',data:{},signal});
      if (signal.aborted) return;
      agentResult.innerHTML = `<button type="button" class="job-agent-close">收起推荐 ×</button><section class="panel result-reveal"><h2>Agent 岗位推荐</h2><p>${esc(report.summary)}</p>
        ${report.queries?.length ? `<div class="chips">${chips(report.queries)}</div>`:''}
        ${(report.recommendations || []).map(item=>`<article class="note"><h3>${esc(item.title)}</h3>
          <p>${[item.company,item.city,item.salary,item.contentOrigin==='AI_GENERATED'?'岗位描述含 AI 补全':''].filter(Boolean).map(esc).join(' · ')}</p>
          <div class="chips">${chips(item.matchedSkills)}</div>
          ${item.missingSkills?.length ? `<p>可补充 · ${item.missingSkills.map(esc).join('、')}</p>`:''}
          ${item.jobId ? link(postingPath(item.jobId),'打开岗位 →','quiet'):''}
          ${item.scoreBreakdown?.length ? `<details><summary>匹配依据</summary><ul>${item.scoreBreakdown.map(part=>`<li>${esc(part.label)} · ${esc(part.detail || part.contribution)}</li>`).join('')}</ul></details>`:''}
        </article>`).join('') || empty('本次未召回岗位')}
        ${report.skillGaps?.length ? `<p>常见技能差距 · ${report.skillGaps.map(item=>esc(item.skill)).join('、')}</p>`:''}
        ${report.trace?.length ? `<details><summary>查看检索记录</summary><ol>${report.trace.map(item=>`<li>${esc(item)}</li>`).join('')}</ol></details>`:''}
        </section>`;
    } catch (cause) {
      if (!signal.aborted) agentResult.innerHTML = `<button type="button" class="job-agent-close">收起推荐 ×</button><div class="panel">${error(cause)}<p>可以继续使用岗位列表与简历规则匹配。</p></div>`;
    }
  }));
  agentResult.addEventListener('click',event=>{if(event.target.closest('.job-agent-close'))agentResult.hidden=true;});
  bindWeights($('.job-weights',root),'/jobs/weights/ahp',signal);
  const careerRoot = $('#career-map-content',root);
  if (careerRoot) careerMap(careerRoot,signal,role=>{
    setSearchMode('browse');
    careerRole = role.id;
    careerRoleName = role.name;
    form.elements.keyword.value = '';
    form.elements.category.value = '';
    run(0,true);
    careerDialog.close();
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if (careerRole && form.elements.keyword.value.trim()) { careerRole=''; careerRoleName=''; }
    if (!searchButton.disabled) run(0,true);
  });
  refresh.addEventListener('click',task(refresh,async()=>{
    const imported = await request('/jobs/refresh?'+params({keyword:form.elements.keyword.value,city:form.elements.city.value}),{method:'POST',signal});
    if(signal.aborted) return;
    if (!imported.length) {
      $('.console-status',root).textContent = '本次同步没有返回新岗位。';
      return;
    }
    await run(0,true);
  },cause => {
    if (!signal.aborted) $('.console-status',root).textContent = cause.message;
  }));
  Promise.allSettled([request('/jobs/cities',{signal}),request('/resumes',{signal})]).then(([cities,resumes])=>{
    if(signal.aborted)return;
    if(cities.status==='fulfilled') form.elements.city.insertAdjacentHTML('beforeend',cities.value.map(item=>`<option value="${esc(item.city)}">${esc(item.city)} · ${esc(item.count)}</option>`).join(''));
    const resumeItems = resumes.status==='fulfilled' ? filterDemo(resumes.value) : [];
    if(resumes.status==='fulfilled') form.elements.resumeId.insertAdjacentHTML('beforeend',options(resumeItems,'',item=>item.ownerName+' · '+item.targetRole));
    setSearchMode(searchMode);
    const initial = resumeItems.find(item=>String(item.id)===activeResumeId()) || resumeItems[0];
    if (initial) form.elements.resumeId.value = String(initial.id);
    for (const name of filterNames) {
      let value = query.get(name);
      if (name==='excludedCities' && value===null) {
        try { value = JSON.parse(localStorage.getItem('careernav-excluded-cities') || '[]').join('，'); } catch {}
      }
      if (value && (name!=='resumeId' || resumeItems.some(item=>String(item.id)===value))) form.elements[name].value = value;
      if (form.elements[name].selectedIndex < 0) form.elements[name].selectedIndex = 0;
    }
    syncSalaryRange();
    $$('select',form).forEach(select=>holoSelect(select,signal));
    bindResumeChoice(form.elements.resumeId,resumeItems,signal,{onChange:()=>{if(deck.element.dataset.state!=='idle')run(0,true);}});
    const page = Number(query.get('page'));
    searchButton.disabled = refresh.disabled = false;
    if(query.has('q')||query.has('resumeId')||query.has('careerRole')||sector){
      const initialPage=Number.isSafeInteger(page)&&page>0&&page<=2147483647?page:0;
      run(initialPage,false,{playEntrance:initialPage===0});
    }
  });
}

function pageControls(page,pages){
  const nearbyStart=Math.max(1,Math.min(page-1,pages-4));
  const nearby=Array.from({length:Math.min(5,pages)},(_,index)=>nearbyStart+index);
  return `<nav class="pager job-pager" aria-label="岗位翻页">
    <button type="button" data-page="${page-1}" ${page===0?'disabled':''}>上一页</button>
    <details class="job-page-choice">
      <summary aria-label="选择页码，当前第 ${page+1} 页，共 ${pages} 页">第 ${page+1} / ${pages} 页</summary>
      <div class="job-page-panel">
        <form aria-label="跳到指定页">
          <label for="job-page-number">跳到第几页</label>
          <input id="job-page-number" name="pageNumber" type="number" inputmode="numeric" min="1" max="${pages}" required value="${page+1}">
          <button type="submit">跳转</button>
        </form>
        <div class="job-page-nearby">${nearby.map(n=>`<button type="button" data-page="${n-1}" aria-label="第 ${n} 页" ${n===page+1?'aria-current="page"':''}>${n}</button>`).join('')}</div>
        <div class="job-page-ends"><button type="button" data-page="0" ${page===0?'disabled':''}>首页</button><button type="button" data-page="${pages-1}" ${page===pages-1?'disabled':''}>末页</button></div>
      </div>
    </details>
    <button type="button" data-page="${page+1}" ${page+1>=pages?'disabled':''}>下一页</button>
    <span class="job-page-status" role="status"></span>
  </nav>`;
}

function jobScore(item) {
  return item.agent?.finalScore ?? item.matchScore;
}

function jobInspectorHeading(job,item,includeActions = false) {
  const score=jobScore(item);
  const meta=[job.company,job.city,job.education,job.experience,isSample(job)&&'示例岗位'].filter(Boolean).map(esc).join(' · ');
  return `<header class="job-inspector-heading">
    <h3>${esc(job.title)}</h3>
    <p class="job-inspector-meta">${meta}</p>
    <div class="job-inspector-footer">
      <div class="job-inspector-facts"><span>${esc(job.salary || '薪资未公开')}</span>${score==null?'':`<span>匹配 ${esc(score)} / 100</span>`}</div>
      ${includeActions?jobActions(job,item.resumeId):''}
    </div>
  </header>`;
}



function bindWeights(detail, path, signal) {
  const output = $('div',detail);
  let loaded = false;
  detail.addEventListener('toggle',async()=>{
    if (!detail.open || loaded) return;
    loaded = true;
    output.textContent = '正在读取匹配权重…';
    try {
      const result = await request(path,{signal});
      if (signal.aborted) return;
      output.innerHTML = `<p class="muted">${esc(result.note)} · 一致性比率 ${(Number(result.consistencyRatio || 0)*100).toFixed(1)}%</p>
        <dl class="weights-sheet">${(result.criteria || []).map(item=>`<div><dt>${esc(item.label)}</dt><dd><meter min="0" max="1" value="${Number(item.weight)||0}"></meter> ${(Number(item.weight)*100).toFixed(1)}%</dd></div>`).join('')}</dl>
        ${result.adjustmentReasons?.length ? `<ul>${result.adjustmentReasons.map(reason=>`<li>${esc(reason)}</li>`).join('')}</ul>`:''}`;
    } catch (cause) {
      if (!signal.aborted) { output.textContent = cause.message; loaded = false; }
    }
  });
}

function jobDetails(job, includeMeta = true) {
  return `${includeMeta?`<p class="muted job-detail-meta">${[job.company,job.city,job.salary,job.education,job.experience,isSample(job)&&'示例岗位'].filter(Boolean).map(esc).join(' · ')}</p>`:''}
    <div class="chips">${chips(job.skills)}</div>
    <h3>岗位职责</h3><p class="pre-line">${esc(job.jobDescription || job.description || (job.responsibilities||[]).join('\n') || '暂无描述')}</p>
    <h3>任职要求</h3><p class="pre-line">${esc(job.jobRequirements || '暂无详情')}</p>
    <details class="disclosure job-weights"><summary>这条岗位的匹配权重</summary><div></div></details>`;
}

function jobActions(job, resumeId) {
  const query = new URLSearchParams({work:'1',job:String(job.id)});
  if (resumeId) query.set('resume',resumeId);
  return `<div class="actions">${link('interview?'+query,'用这个岗位练习','button primary')}${isSample(job)?'':external(job.sourceUrl,'查看原岗位')}</div>`;
}

async function jobPosting(root, signal, query) {
  const id = query.get('posting'), star = query.get('star');
  root.innerHTML = `<section class="job-posting" data-posting="${esc(id)}" aria-labelledby="job-posting-title">
    <header class="job-posting-header">
      <div class="job-posting-heading">
        <nav aria-label="岗位导航">
          ${link('jobs?work=1','← 返回岗位目录','sector-back')}
          ${link('jobs?work=1','全部岗位 ↗','sector-back')}
        </nav>
        <h1 id="job-posting-title">岗位详情</h1>
      </div>
      <img class="job-posting-orb planet-surface" src="${starTexture(star)}" alt="">
    </header>
    <div class="workspace job-posting-content" aria-live="polite">${empty('正在读取岗位详情')}</div>
  </section>`;
  const target = $('.job-posting-content',root);
  try {
    const job = await request('/jobs/'+encodeURIComponent(id),{signal});
    if (signal.aborted) return;
    $('#job-posting-title',root).textContent = job.title;
    document.title = job.title+' · 启程';
    target.innerHTML = `<article class="panel">${jobDetails(job)}${jobActions(job)}</article><section class="job-posting-similar"></section>`;
    bindWeights($('.job-weights',target),'/jobs/'+encodeURIComponent(id)+'/weights/ahp',signal);
    request('/jobs/'+encodeURIComponent(id)+'/similar?limit=4',{signal}).then(items=>{
      if (signal.aborted || !items.length) return;
      $('.job-posting-similar',target).innerHTML = `<h2>相似岗位</h2><div class="stack">${items.map(item=>
        `<a class="row" href="#${postingPath(item.id)}"><strong>${esc(item.title)}</strong><small>${[item.company,item.city].filter(Boolean).map(esc).join(' · ')}</small></a>`
      ).join('')}</div>`;
    }).catch(()=>{});
  } catch (cause) {
    if (!signal.aborted) target.innerHTML = error(cause);
  }
}

async function jobDetail(item, signal, inspector, selectSimilar){
  const id = encodeURIComponent(item.job.id);
  const job = await request('/jobs/'+id,{signal});
  if (signal.aborted) return;
  const score = jobScore(item);
  const hasMatch = item.reasons?.length || item.matchedSkills?.length;
  const evidence = hasMatch || item.missingSkills?.length ? `<div class="job-evidence">
    ${hasMatch?`<details class="job-match-reasons" open><summary>匹配依据</summary>
      ${item.matchedSkills?.length?`<p>简历中的匹配技能</p><div class="match-evidence-list">${item.matchedSkills.map(skill=>`<details data-skill-evidence="${esc(skill)}"><summary>${esc(skill)}<span>查看简历原文</span></summary><div class="resume-proof"></div></details>`).join('')}</div>`:''}
      ${item.reasons?.length?`<ul>${item.reasons.map(reason=>`<li>${esc(reason)}</li>`).join('')}</ul>`:''}
    </details>`:''}
    ${item.missingSkills?.length?`<section><h3>可补充的技能</h3><div class="chips">${chips(item.missingSkills)}</div></section>`:''}
    </div>` : '';
  const body = `${evidence}${jobDetails(job,!inspector)}
    ${score==null || inspector?'':`<details class="disclosure job-detail-match"><summary>查看匹配评分</summary><p>系统分析 ${esc(score)} 分，仅用于对照简历与这条岗位要求。</p></details>`}
    ${item.agent?.breakdown?.length?`<details class="disclosure job-detail-match"><summary>Agent 分析细项</summary>${item.agent.breakdown.map(row=>`<p>${esc(row.requirement)} · ${esc(row.status)}<br>${esc(row.evidence)}</p>`).join('')}</details>`:''}
    ${inspector?'':jobActions(job,item.resumeId)}<div class="job-similar"></div>`;
  let content;
  if (inspector) {
    inspector.innerHTML = jobInspectorHeading(job,item,true) + `<div class="job-inspector-scan" aria-hidden="true"></div><div class="job-inspector-content">${body}</div>`;
    content = inspector;
    scanJob(content,signal);
  } else {
    content = showDialog(job.title,body);
    $('a[href^="#"]',content)?.addEventListener('click',()=>$('#dialog').close());
  }
  let resumeRequest;
  for (const disclosure of $$('[data-skill-evidence]',content)) {
    disclosure.addEventListener('toggle',async()=>{
      if (!disclosure.open || disclosure.dataset.loaded === 'true') return;
      const proof = $('.resume-proof',disclosure);
      proof.textContent = '正在读取这份简历…';
      try {
        if (!item.resumeId) throw new Error('请先选择用于匹配的简历。');
        resumeRequest ||= request('/resumes/'+encodeURIComponent(item.resumeId),{signal}).catch(cause=>{resumeRequest=null;throw cause;});
        const resume = await resumeRequest;
        if (signal.aborted) return;
        const term = disclosure.dataset.skillEvidence.toLowerCase();
        const passages = [
          ...(resume.skills || []).map(skill=>['技能',skill]),
          ...(resume.projects || []).flatMap(project=>[project.techStack,project.description,project.highlight].filter(Boolean).map(text=>[project.name,text])),
          ...(resume.experiences || []).flatMap(experience=>[experience.description,experience.achievement].filter(Boolean).map(text=>[experience.company,text]))
        ].filter(([,text])=>String(text).toLowerCase().includes(term));
        proof.innerHTML = passages.length ? passages.slice(0,4).map(([label,text])=>`<blockquote><small>${esc(label)}</small><p>${esc(text)}</p></blockquote>`).join('') : '<p>简历结构化内容中没有找到对应原句，可回编辑台补充证据。</p>';
        disclosure.dataset.loaded = 'true';
      } catch(cause) {
        if (!signal.aborted) proof.textContent = cause.message+' 关闭后展开可重试。';
      }
    },{signal});
  }
  const similarTarget = $('.job-similar',content);
  bindWeights($('.job-weights',content),'/jobs/'+id+'/weights/ahp',signal);
  request('/jobs/'+id+'/similar?limit=4',{signal}).then(items=>{
    if (signal.aborted || !similarTarget.isConnected || !items.length) return;
    similarTarget.innerHTML=`<h3>相似岗位</h3><div class="stack">${items.map((entry,i)=>`<button type="button" class="row" data-similar="${i}"><strong>${esc(entry.title)}</strong><small>${esc(entry.company)} · ${esc(entry.city)}</small></button>`).join('')}</div>`;
    $$('[data-similar]',similarTarget).forEach(button=>button.addEventListener('click',task(button,()=>{
      const similar = {job:items[Number(button.dataset.similar)],resumeId:item.resumeId};
      return selectSimilar ? selectSimilar(similar) : jobDetail(similar,signal);
    })));
  }).catch(()=>{});
}
