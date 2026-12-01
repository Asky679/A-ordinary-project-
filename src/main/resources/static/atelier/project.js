import { request } from './api.js';
import { $, $$, esc, empty, task, external } from './ui.js';

const draft = { source:'github', repoUrl:'', description:'', file:null };
let review, sampleReview;


function createReview(set, description, sourceName) {
  return {set, description, sourceName, dimension:'', answers:new Map(), replies:new Map(), practiced:new Set()};
}
export function project(root, signal, query) {
  const sample = query.get('sample') === '1';
  const layout = document.createElement('div');
  layout.className = 'workspace project-layout';
  root.replaceChildren(layout);

  if (query.get('screen') === 'desk' && (sample ? sampleReview : review)) {
    layout.dataset.projectScreen = 'desk';
    layout.innerHTML = '<section class="panel" id="project-result" aria-label="项目分析结果"></section>';
    showReview($('#project-result',layout), sample ? sampleReview : review, signal);
    return;
  }

  layout.dataset.projectScreen = 'source';
  layout.innerHTML = '<section class="project-launch" aria-labelledby="project-launch-title">'
    + '<div class="project-intake"><a class="project-up" href="#project">← 项目观察室</a>'
    + '<h1 id="project-launch-title">导入项目源码</h1><p class="project-launch-intro">选好来源后，进入工作台查看代码证据并练习追问。</p>'
    + '<form class="flow" id="project-form"><fieldset class="project-mode"><legend>源码来源</legend>'
    + '<label><input name="source" type="radio" value="github"><span>GitHub 仓库</span></label>'
    + '<label><input name="source" type="radio" value="zip"><span>Java ZIP</span></label></fieldset>'
    + '<label class="project-source">公开 GitHub 仓库<input name="repoUrl" type="url" placeholder="https://github.com/owner/project" required></label>'
    + '<label class="project-source">上传 Java 项目 ZIP（最多 5 MB）<input name="file" type="file" accept=".zip,application/zip"></label>'
    + '<label>你负责了什么？<span class="project-optional">选填</span><textarea name="projectDescription" maxlength="2000" rows="3" placeholder="例如：我负责库存扣减和借阅记录。"></textarea></label>'
    + '<button class="button primary" type="submit">分析并进入工作台 <span aria-hidden="true">↗</span></button>'
    + '<p class="project-intake-error" role="alert" hidden></p></form>'
    + (review?'<a class="project-resume" href="#project?work=1&screen=desk">继续上次的项目 ↗</a>':'')
    + '</div><aside class="project-launch-preview" aria-label="本地图书借阅示例">'
    + '<div class="project-launch-example"><div class="project-preview-tab"><span>BorrowService.java</span><span>Java</span></div>'
    + '<pre aria-label="示例代码"><code>'+ highlightJava([
      'public synchronized boolean borrow(String bookId, String readerId) {',
      '    if (loans.containsKey(readerId) || !reserve(bookId)) {',
      '        return false;',
      '    }',
      '    loans.put(readerId, bookId);',
      '    return true;',
      '}'
    ]).map((line,index)=>'<span class="project-preview-line"><span aria-hidden="true">'+(8+index)+'</span>'+line+'</span>').join('\n')+'</code></pre>'
    + '<div class="project-sample-meta"><div><h2>图书借阅示例</h2><p>把示例源码交给后端分析，再用生成的问题练习。</p></div>'
    + '<button type="button" class="project-sample-link">分析示例 <span aria-hidden="true">↗</span></button></div></div></aside></section>';

  const form = $('#project-form',layout);
  const submit = $('button[type="submit"]',form);
  const failure = $('.project-intake-error',form);
  const {source, repoUrl, file, projectDescription} = form.elements;
  const sampleButton = $('.project-sample-link',layout);
  const openSample = task(sampleButton,async () => {
    failure.hidden = true;
    sampleButton.textContent = '正在分析示例…';
    try {
      const response = await fetch('/atelier/library-sample.zip',{signal});
      if (!response.ok) throw new Error('示例源码暂时无法读取。');
      const data = new FormData();
      data.append('file',await response.blob(),'library-sample.zip');
      const set = await request('/project-questions/upload',{method:'POST',data,signal});
      if (signal.aborted) return;
      sampleReview = createReview(set,'','图书借阅示例');
      sampleReview.sample = true;
      if (sample) {
        project(root,signal,query);
      } else {
        location.hash = '#project?work=1&screen=desk&sample=1';
      }
    } finally {
      sampleButton.textContent = '分析示例 ↗';
    }
  },cause => {
    if (signal.aborted) return;
    failure.textContent = cause.message;
    failure.hidden = false;
  });
  sampleButton.addEventListener('click',openSample);
  if (sample) sampleButton.click();

  source.value = draft.source;
  repoUrl.value = draft.repoUrl;
  projectDescription.value = draft.description;
  if (draft.file && typeof DataTransfer !== 'undefined') {
    const transfer = new DataTransfer();
    transfer.items.add(draft.file);
    file.files = transfer.files;
  }

  function updateSource() {
    draft.source = source.value;
    const zip = source.value === 'zip';
    repoUrl.disabled = repoUrl.closest('label').hidden = zip;
    file.disabled = file.closest('label').hidden = !zip;
    file.required = zip;
  }
  updateSource();
  form.addEventListener('change', event => {
    if (event.target.name === 'source') updateSource();
    if (event.target === file) draft.file = file.files[0] || null;
  });
  form.addEventListener('input', () => {
    draft.repoUrl = repoUrl.value;
    draft.description = projectDescription.value;
    failure.hidden = true;
  });

  form.addEventListener('submit',task(submit,async () => {
    const values = new FormData(form);
    const archive = values.get('file');
    const url = String(values.get('repoUrl') || '').trim();
    const description = projectDescription.value.trim();
    if (!archive?.size && !url) throw new Error('请输入公开仓库地址或选择 ZIP。');
    if (archive?.size > 5_000_000) throw new Error('ZIP 文件不能超过 5 MB。');
    failure.hidden = true;
    submit.textContent = '正在读取源码…';
    try {
      const set = await (archive?.size
        ? request('/project-questions/upload',{method:'POST',data:values,signal})
        : request('/project-questions',{method:'POST',data:{repoUrl:url,projectDescription:description},signal}));
      if (signal.aborted) return;
      review = createReview(set, description, archive?.size ? archive.name : set.repoUrl);
      location.hash = '#project?work=1&screen=desk';
    } finally {
      submit.textContent = '分析并进入工作台 ↗';
    }
  },cause => {
    failure.textContent = cause.message;
    failure.hidden = false;
  }));
}

function showReview(result, analysis, signal) {
  const {set, description, sourceName, answers, replies, practiced} = analysis;
  const questions = set.questions || [];
  const dimensions = [...new Set(questions.map(question=>question.dimension).filter(Boolean))];
  const paths = new Map();
  const evidenceKey = item => JSON.stringify([item.symbol,item.startLine,item.endLine]);
  function addEvidence(item) {
    if (!item?.path) return;
    if (!paths.has(item.path)) paths.set(item.path,new Map());
    paths.get(item.path).set(evidenceKey(item),item);
  }
  for (const question of questions) addEvidence(question.evidence);
  for (const follow of replies.values()) addEvidence(follow.evidence);

  const range = item => 'L' + item.startLine + '–' + item.endLine;
  const filename = path => path.split('/').at(-1);
  const citation = (item, attrs, label = '定位代码') => item?.path
    ? '<button type="button" class="project-citation" '+attrs+' title="'+esc(item.path)+'"><span>'+esc(filename(item.path))+'</span><code>'+esc(range(item))+'</code><span aria-hidden="true">↗</span><span class="project-visually-hidden">'+esc(label)+'</span></button>'
    : '';

  result.dataset.phase = 'ready';
  result.innerHTML = '<header class="project-desk-heading"><div><h2 tabindex="-1">源码工作台</h2><p class="project-origin" title="'+esc(sourceName)+'">'+esc(sourceName)+'</p></div><div class="project-work-state">'+(analysis.sample?'<span>示例源码</span>':'')+'<span>已分析 '+esc(set.analyzedFiles)+' 个 Java 文件 <b>·</b> '+questions.length+' 道题</span><a class="project-review-back" href="#project?work=1">← 项目来源</a></div></header>'
    + '<div class="project-desk"><aside class="project-navigator" aria-label="源码导航">'
    + '<div class="project-pane-heading"><h3>证据文件</h3><span id="project-file-count"></span></div>'
    + '<nav id="project-files" aria-label="含证据的文件"></nav>'
    + '<div class="project-pane-heading"><h3>文件内的片段</h3></div><div id="project-symbols"></div></aside>'
    + '<section id="source-explorer" aria-label="Java 源码片段"></section>'
    + '<aside class="project-coach" aria-label="项目追问"><div class="project-pane-heading"><h3>项目追问</h3>'
    + (dimensions.length > 1 ? '<select id="project-dimension" aria-label="考查维度"><option value="">所有维度</option>'+dimensions.map(name=>'<option value="'+esc(name)+'">'+esc(name)+'</option>').join('')+'</select>' : '')
    + '</div><div id="project-questions"></div></aside></div>';
  const files = $('#project-files',result), symbols = $('#project-symbols',result);
  const editor = $('#source-explorer',result), list = $('#project-questions',result);
  const filter = $('#project-dimension',result);
  const offsets = analysis.offsets ||= new Map();
  const opened = analysis.folders ||= new Set();

  function drawTree() {
    const tree = {folders:new Map(),files:[]};
    for (const path of paths.keys()) {
      let branch = tree, directory = '';
      for (const part of path.split('/').slice(0,-1)) {
        directory += part + '/';
        if (!branch.folders.has(part)) branch.folders.set(part,{path:directory,folders:new Map(),files:[]});
        branch = branch.folders.get(part);
      }
      branch.files.push(path);
    }
    function render(branch) {
      return [...branch.folders].map(([name, folder]) =>
        '<details data-directory="'+esc(folder.path)+'" '+(opened.has(folder.path)?'open':'')+'><summary>'+esc(name)+'</summary>'+render(folder)+'</details>'
      ).join('') + branch.files.map(path=>'<button type="button" class="source-file" data-source="'+esc(path)+'" title="'+esc(path)+'"><i aria-hidden="true"></i>'+esc(filename(path))+'</button>').join('');
    }
    $('#project-file-count',result).textContent = paths.size + ' 个';
    files.innerHTML = paths.size ? render(tree) : '<p>暂无可定位的文件</p>';
    for (const folder of $$('details',files)) folder.ontoggle = () => {
      if (folder.open) opened.add(folder.dataset.directory);
      else opened.delete(folder.dataset.directory);
    };
    for (const button of $$('[data-source]',files)) button.onclick = () => {
      const path = button.dataset.source;
      if (analysis.location?.path === path) return;
      const entries = paths.get(path);
      inspect(entries.get(analysis.lastSymbols?.get(path)) || entries.values().next().value);
    };
  }

  function inspect(item, { jump = false, call = '', dimension = '' } = {}) {
    if (!item?.path) return;
    const current = $('pre',editor);
    const key = item.path + '|' + evidenceKey(item);
    if (current && analysis.location) offsets.set(analysis.location.path + '|' + evidenceKey(analysis.location),[current.scrollTop,current.scrollLeft]);
    if (!paths.get(item.path)?.has(evidenceKey(item))) {
      addEvidence(item);
      drawTree();
    }
    analysis.location = item;
    (analysis.lastSymbols ||= new Map()).set(item.path,evidenceKey(item));
    for (const file of $$('[data-source]',files)) {
      const active = file.dataset.source === item.path;
      file.setAttribute('aria-pressed',String(active));
      if (active) for (let folder=file.parentElement; folder!==files; folder=folder.parentElement) {
        if (folder.tagName === 'DETAILS') folder.open = true;
      }
    }
    const entries = [...paths.get(item.path).values()];
    const activeIndex = entries.findIndex(entry=>evidenceKey(entry)===evidenceKey(item));
    symbols.innerHTML = entries.map((entry,index)=>'<button type="button" data-symbol="'+index+'" aria-pressed="'+(index===activeIndex)+'"><span>'+esc(entry.symbol)+'</span><code>'+esc(range(entry))+'</code></button>').join('');
    for (const button of $$('[data-symbol]',symbols)) button.onclick = () => {
      const index = Number(button.dataset.symbol);
      inspect(entries[index]);
      $('[data-symbol="'+index+'"]',symbols)?.focus({preventScroll:true});
    };

    const codeLines = String(item.snippet || '').replace(/\r\n?/g,'\n').split('\n').map((line,index)=>{
      const number = Number(item.startLine || 1)+index;
      const prefix = number + ': ';
      return line.startsWith(prefix) ? line.slice(prefix.length) : line;
    });
    const painted = highlightJava(codeLines);
    let target = -1;
    if (jump || call) {
      const terms = call ? [call] : dimension === '故障与边界' ? [item.failure,item.decision] : [item.decision,item.failure];
      for (const term of terms.filter(Boolean)) {
        target = codeLines.findIndex(line=>line.includes(term));
        if (target >= 0) break;
      }
      if (target < 0 && !call) target = 0;
    }
    const calls = [...new Set(item.calls || [])];
    const visibleEnd = Number(item.startLine || 1)+codeLines.length-1;
    const linked = questions.filter(question=>question.evidence?.path===item.path && evidenceKey(question.evidence)===evidenceKey(item));
    editor.innerHTML = '<header class="project-editor-header"><div><h3>'+esc(item.symbol)+'</h3><p title="'+esc(item.path)+'">'+esc(item.path)+'</p></div>'+external(item.url,'仓库原文')+'</header>'
      + '<pre tabindex="0" aria-label="Java 代码，第 '+esc(item.startLine)+' 到 '+visibleEnd+' 行"><code>'
      + painted.map((line,index)=>'<span class="project-code-row'+(index===target?' is-evidence':'')+'"><span class="project-line-no" aria-hidden="true">'+(Number(item.startLine || 1)+index)+'</span><span>'+ (line || ' ') +'</span></span>').join('\n')
      + '</code></pre><footer class="project-editor-footer"><div><span>Java</span><span>当前片段 '+esc(item.startLine)+'–'+visibleEnd+' 行</span></div>'
      + (linked.length?'<button class="project-related" type="button">查看关联问题（'+linked.length+'）</button>':'')+'</footer>'
      + (calls.length?'<div class="project-calls"><span>片段内调用</span>'+calls.map((name,index)=>'<button type="button" data-call="'+index+'" aria-pressed="'+(call===name)+'">'+esc(name)+'</button>').join('')+'</div>':'');
    const pre = $('pre',editor), highlight = $('.is-evidence',pre);
    if (highlight) {
      pre.scrollTop += highlight.getBoundingClientRect().top-pre.getBoundingClientRect().top-42;
    } else if (offsets.has(key)) {
      [pre.scrollTop,pre.scrollLeft] = offsets.get(key);
    }
    for (const button of $$('[data-call]',editor)) button.onclick = () => {
      const index = Number(button.dataset.call);
      inspect(item,{call:calls[index]});
      $('[data-call="'+index+'"]',editor)?.focus({preventScroll:true});
    };
    $('.project-related',editor)?.addEventListener('click',()=>{
      const question = linked.find(entry=>String(entry.id)===analysis.questionId) || linked[0];
      if (analysis.dimension && analysis.dimension !== question.dimension) {
        analysis.dimension = '';
        if (filter) filter.value = '';
        renderQuestions();
      }
      const entry = $$('[data-question]',list).find(node=>node.dataset.question===String(question.id));
      if (!entry) return;
      entry.open = true;
      $('summary',entry).focus();
    });
  }

  function reply(follow) {
    return follow ? '<div class="project-follow-note"><strong>下一问</strong><p>'+esc(follow.question)+'</p>'
      + (follow.reason?'<small>'+esc(follow.reason)+'</small>':'')
      + citation(follow.evidence,'data-follow-source','定位追问源码')+'</div>' : '';
  }

  function renderQuestions() {
    const visible = questions.filter(question=>!analysis.dimension || analysis.dimension===question.dimension);
    list.innerHTML = visible.length ? visible.map(question=>{
      const id = String(question.id);
      return '<details class="project-question" data-question="'+esc(id)+'" '+(analysis.questionId===id?'open':'')+'>'
        + '<summary><small>'+esc(question.dimension)+(practiced.has(id)?' · 已练习':'')+'</small><span>'+esc(question.question)+'</span></summary>'
        + '<div class="project-question-body">'+(question.signal?'<p class="project-signal">'+esc(question.signal)+'</p>':'')
        + citation(question.evidence,'data-question-source')
        + '<form class="flow follow-up"><label>你的回答<textarea name="answer" rows="3" minlength="8" maxlength="2000" required>'+esc(answers.get(id))+'</textarea></label>'
        + '<button class="button primary" type="submit">提交回答并继续追问</button><p class="project-follow-error" role="alert" hidden></p>'
        + '<div class="follow-result" aria-live="polite">'+reply(replies.get(id))+'</div></form></div></details>';
    }).join('') : empty('这份源码暂无可练习的问题');
    for (const [index,entry] of $$('[data-question]',list).entries()) {
      const question = visible[index], id = String(question.id);
      const form = $('form',entry), input = form.elements.answer, submit = $('button[type="submit"]',form);
      const failure = $('.project-follow-error',form);
      const locate = item => inspect(item,{jump:true,dimension:question.dimension});
      entry.ontoggle = () => {
        if (!entry.open) {
          if (analysis.questionId===id) analysis.questionId = '';
          return;
        }
        analysis.questionId = id;
        for (const other of $$('[data-question][open]',list)) {
          if (other!==entry) other.open = false;
        }
        locate(question.evidence);
      };
      const locateButton = $('[data-question-source]',entry);
      if (locateButton) locateButton.onclick = ()=>locate(question.evidence);
      form.onclick = event => {
        if (event.target.closest('[data-follow-source]')) locate(replies.get(id)?.evidence);
      };
      input.oninput = () => answers.set(id,input.value);
      form.addEventListener('submit',task(submit,async () => {
        const answer = input.value.trim();
        if (answer.length < 8) throw new Error('写下至少 8 个字，再继续追问。');
        failure.hidden = true;
        submit.textContent = '正在准备追问…';
        try {
          const follow = await request('/project-questions/follow-up',{method:'POST',signal,data:{
            repoUrl:set.repoUrl, sha:set.sha, projectDescription:description, questionId:id, answer
          }});
          if (signal.aborted) return;
          replies.set(id,follow);
          practiced.add(id);
          const current = $$('[data-question]',list).find(node=>node.dataset.question===id);
          if (current) {
            $('.follow-result',current).innerHTML = reply(follow);
            $('summary small',current).textContent = (question.dimension || '')+' · 已练习';
            if (current.open && follow.evidence) locate(follow.evidence);
          }
        } finally {
          submit.textContent = '提交回答并继续追问';
        }
      },cause => {
        failure.textContent = cause.message;
        failure.hidden = false;
      }));
    }
  }

  if (filter) {
    filter.value = analysis.dimension;
    filter.onchange = () => {
      analysis.dimension = filter.value;
      renderQuestions();
    };
  }
  drawTree();
  const initial = analysis.location || questions.find(question=>question.evidence?.path)?.evidence;
  if (initial) inspect(initial,{jump:Boolean(analysis.sample && !analysis.location)});
  else editor.innerHTML = empty('暂无源码片段','生成的问题会保留在右侧。');
  renderQuestions();
}

const javaKeywords = new Set(('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public record return sealed permits short static strictfp super switch synchronized this throw throws transient try var void volatile while yield').split(' '));
const javaTokens = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"""[\s\S]*?(?:"""|$)|"(?:\\[^\n]|[^"\\\n])*"?|'(?:\\[^\n]|[^'\\\n])*'?|@[\w$]+(?:\.[\w$]+)*|\b(?:0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d[\d_]*)?)[fFdDlL]?\b|[\p{L}_$][\p{L}\p{N}_$]*|[^\S\n]+|[\s\S]/gu;

function highlightJava(lines) {
  const source = lines.join('\n');
  const painted = [''];
  for (const match of source.matchAll(javaTokens)) {
    const token = match[0];
    let type = '';
    if (token.startsWith('//') || token.startsWith('/*')) type = 'comment';
    else if (token.startsWith('"') || token.startsWith("'")) type = 'string';
    else if (/^\d/.test(token) || ['true','false','null'].includes(token)) type = 'literal';
    else if (javaKeywords.has(token)) type = 'keyword';
    else if (token.startsWith('@') && token.length>1) type = 'annotation';
    else if (/^[\p{L}_$]/u.test(token)) {
      if (/^[^\S\n]*\(/.test(source.slice(match.index+token.length))) type = 'function';
      else if (/^[A-Z]/.test(token)) type = 'type';
    }
    for (const [index,part] of token.split('\n').entries()) {
      if (index) painted.push('');
      if (part) painted[painted.length-1] += type ? '<span class="java-'+type+'">'+esc(part)+'</span>' : esc(part);
    }
  }
  return painted;
}
