import { $, esc, confirmAction } from './ui.js';
import { harborMotionEnabled, playHarborSequence } from './harbor-motion.js';

export const cafeWaitDots = '<span class="cafe-wait-dots" aria-hidden="true"><i></i><i></i><i></i></span>';

export function cafeSeatArt(room) {
  return room === 'meeting' ? 'cafe-conversation-meeting.webp' : 'cafe-conversation-window.webp';
}

function renderMessage(message, formatFeedback) {
  const answer = message.role === 'user';
  const feedback = answer ? formatFeedback(message.feedback) : '';
  return `<li class="cafe-message" data-speaker="${answer ? 'candidate' : 'interviewer'}">
    <article>
      <header>${answer ? '你' : '面试官'}</header>
      <p>${esc(message.content)}</p>
      ${feedback ? `<details class="cafe-annotation"><summary>本轮点评</summary><p>${esc(feedback)}</p></details>` : ''}
    </article>
  </li>`;
}

export function mountCafeSession(chat, { signal, room, settings, onUpdate, send, undo, drafts, formatFeedback }) {
  const controller = new AbortController();
  const events = {signal:controller.signal};
  chat.innerHTML = `
    <section class="interview-seat-stage" aria-label="面试对话">
      <header class="cafe-conversation-header">
        <div>
          <h2>面试对话</h2>
          <p class="cafe-mode"></p>
        </div>
        <div class="cafe-round">
          <span class="cafe-folio"></span>
          <progress aria-label="面试进度" value="0" max="1"></progress>
        </div>
        <details class="cafe-seat-menu">
          <summary>练习菜单</summary>
          <div>
            <button type="button" data-cafe-undo>撤回上一题</button>
            <button type="button" data-cafe-settings>练习设置与记录</button>
            <a href="#interview">返回咖啡馆</a>
          </div>
        </details>
      </header>
      <div class="cafe-log" role="log" aria-label="本场问答" tabindex="0">
        <ol class="cafe-message-list"></ol>
        <div class="cafe-reply-wait" aria-hidden="true" hidden>${cafeWaitDots}</div>
      </div>
      <form id="cafe-answer-form">
        <label for="cafe-answer">你的回答</label>
        <textarea id="cafe-answer" name="answer" rows="2" required placeholder="写下你的回答…" aria-describedby="cafe-compose-hint"></textarea>
        <footer>
          <div class="cafe-compose-meta">
            <span id="cafe-compose-hint">Enter 发送 · Shift+Enter 换行</span>
            <span class="cafe-submit-status" role="status"></span>
          </div>
          <button type="submit" class="button primary cafe-send">发送回答</button>
        </footer>
      </form>
    </section>`;

  const seat = $('.interview-seat-stage',chat);
  const log = $('.cafe-log',seat);
  const list = $('.cafe-message-list',log);
  const replyWait = $('.cafe-reply-wait',log);
  const form = $('#cafe-answer-form',seat);
  const input = form.elements.answer;
  const status = $('.cafe-submit-status',form);
  const sendButton = $('[type="submit"]',form);
  const menu = $('.cafe-seat-menu',seat);
  const undoButton = $('[data-cafe-undo]',seat);
  const settingsBack = $('[data-cafe-settings-back]',settings);
  let current, draftKey, queued;
  let replyFrame, finishReply;
  let pending = false;
  let rendered = [];

  function focusAnswer() {
    input.focus({preventScroll:true});
  }
  function showLatest() {
    log.scrollTop = log.scrollHeight;
  }
  function isAtLatest() {
    return log.scrollHeight - log.scrollTop - log.clientHeight < 50;
  }
  function setBusy(value, message = '', waitingForReply = false) {
    pending = value;
    input.readOnly = value;
    sendButton.disabled = value;
    undoButton.disabled = value;
    sendButton.toggleAttribute('data-sending',waitingForReply);
    if (value) sendButton.setAttribute('aria-busy','true');
    else sendButton.removeAttribute('aria-busy');
    replyWait.hidden = !waitingForReply;
    status.textContent = message;
  }

  function typeReply(paragraph) {
    const text = paragraph.textContent;
    const characters = typeof Intl.Segmenter === 'function'
      ? Array.from(new Intl.Segmenter('zh').segment(text), item => item.segment)
      : Array.from(text);
    if (characters.length < 2) return;

    const preview = paragraph.cloneNode(false);
    // Expose the complete reply to the live log once, without announcing every character.
    preview.setAttribute('aria-hidden','true');
    const visibleText = preview.appendChild(document.createTextNode(characters[0]));
    paragraph.replaceWith(preview);
    setBusy(true,'面试官正在回复…');

    const started = performance.now();
    const interval = Math.min(22,3000 / characters.length);
    let shown = 1;
    finishReply = () => {
      cancelAnimationFrame(replyFrame);
      finishReply = null;
      const follow = isAtLatest();
      preview.replaceWith(paragraph);
      setBusy(false);
      if (follow) showLatest();
    };
    function frame(now) {
      const count = Math.max(1,Math.floor((now - started) / interval) + 1);
      if (count >= characters.length || !harborMotionEnabled()) {
        finishReply();
        return;
      }
      if (count > shown) {
        const follow = isAtLatest();
        visibleText.appendData(characters.slice(shown,count).join(''));
        shown = count;
        if (follow) showLatest();
      }
      replyFrame = requestAnimationFrame(frame);
    }
    replyFrame = requestAnimationFrame(frame);
  }

  function update(session, { revealReply = false } = {}) {
    finishReply?.();
    const first = !current;
    const atLatest = isAtLatest();
    queued?.remove();
    queued = null;
    current = session;
    draftKey = `${session.id}:${session.currentRound}`;
    const messages = (session.messages || []).filter((message,index,all) => {
      const previous = all[index-1];
      if (message.role === 'user') return true;
      return message.role === 'assistant' && !(previous?.feedback && previous.feedback === message.content);
    });
    const append = rendered.length <= messages.length && rendered.every((item,index) => {
      const next = messages[index];
      return item.role === next.role && item.content === next.content && item.feedback === next.feedback;
    });
    const additions = messages.slice(append ? rendered.length : 0);
    const hasNewReply = append && additions.at(-1)?.role === 'assistant';
    const shouldType = revealReply && hasNewReply && harborMotionEnabled();
    if (!append) list.replaceChildren();
    list.insertAdjacentHTML('beforeend',additions.map(item=>renderMessage(item,formatFeedback)).join(''));
    rendered = messages;
    if (first) {
      playHarborSequence(seat,timeline=>timeline.from(seat,{opacity:.72,duration:.24}),controller.signal);
    } else if (hasNewReply && !shouldType) {
      playHarborSequence(list,timeline=>timeline.from(list.lastElementChild,{opacity:.56,y:5,duration:.24}),controller.signal);
    }

    $('.cafe-mode',seat).textContent = `${session.interviewMode || '综合面'} · ${session.difficulty || (room === 'meeting' ? '压力练习' : '标准练习')}`;
    $('.cafe-folio',seat).textContent = `第 ${session.currentRound} / ${session.totalRounds} 轮`;
    const progress = $('progress',seat);
    progress.max = Math.max(1,Number(session.totalRounds) || 1);
    progress.value = Math.max(0,Number(session.currentRound) || 0);
    undoButton.hidden = !messages.some(message=>message.role === 'user');
    input.value = drafts.get(draftKey) || '';
    setBusy(false);
    if (shouldType) {
      typeReply($('article > p',list.lastElementChild));
    }
    if (first || atLatest || !append) showLatest();
  }

  function finishReplyWithoutMotion() {
    if (!harborMotionEnabled()) finishReply?.();
  }
  document.addEventListener('atelier-motion-change',finishReplyWithoutMotion,events);
  document.addEventListener('visibilitychange',finishReplyWithoutMotion,events);

  input.addEventListener('input',()=>drafts.set(draftKey,input.value),events);
  input.addEventListener('keydown',event=>{
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!pending && input.value.trim()) form.requestSubmit();
  },events);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const draft = input.value;
    const answer = draft.trim();
    if (pending) return;
    if (!answer) {
      status.textContent = '请先写下你的回答。';
      focusAnswer();
      return;
    }

    const submittedKey = draftKey;
    const restoreFocus = [sendButton,input].includes(document.activeElement);
    setBusy(true,'面试官正在准备下一题…',true);
    list.insertAdjacentHTML('beforeend',renderMessage({role:'user',content:answer},formatFeedback));
    queued = list.lastElementChild;
    playHarborSequence(list,timeline=>timeline.from(queued,{opacity:.76,x:5,duration:.16}),controller.signal);
    input.value = '';
    showLatest();

    let updated;
    try {
      updated = await send(current,answer);
    } catch (cause) {
      if (controller.signal.aborted || cause.name === 'AbortError') return;
      queued?.remove();
      queued = null;
      input.value = draft;
      const detail = cause.status === 400 ? cause.message : '发送未完成，可以重试。';
      setBusy(false,`${detail} 回答已保留。`);
      if (restoreFocus && document.activeElement === document.body) focusAnswer();
      return;
    }
    drafts.delete(submittedKey);
    if (controller.signal.aborted || !seat.isConnected) return;
    if (restoreFocus && document.activeElement === document.body) focusAnswer();
    onUpdate(updated,{revealReply:true});
  },events);

  undoButton.addEventListener('click',async()=>{
    if (pending || !await confirmAction('撤回最后一次回答，返回上一题重新回答？')) return;
    if (pending || controller.signal.aborted) return;
    menu.open = false;
    setBusy(true,'正在撤回…');
    try {
      const updated = await undo(current);
      if (controller.signal.aborted) return;
      onUpdate(updated);
      focusAnswer();
    } catch (cause) {
      if (!controller.signal.aborted && cause.name !== 'AbortError') {
        setBusy(false,'撤回未完成，可以重试。');
        focusAnswer();
      }
    }
  },events);
  $('[data-cafe-settings]',seat).addEventListener('click',()=>{
    menu.open = false;
    settings.hidden = false;
    settingsBack.hidden = false;
    settingsBack.focus({preventScroll:true});
    settings.scrollIntoView({block:'start'});
  },events);
  settingsBack.addEventListener('click',()=>{
    settings.hidden = true;
    seat.scrollIntoView({block:'nearest'});
    focusAnswer();
  },events);
  seat.addEventListener('click',event=>{
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  },events);
  seat.addEventListener('keydown',event=>{
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      $('summary',menu).focus();
    }
  },events);

  function dispose() {
    controller.abort();
    cancelAnimationFrame(replyFrame);
    finishReply = null;
    signal.removeEventListener('abort',dispose);
    settings.hidden = false;
    settingsBack.hidden = true;
  }
  signal.addEventListener('abort',dispose,{once:true});
  settings.hidden = true;
  return {update, dispose, focus:focusAnswer};
}

