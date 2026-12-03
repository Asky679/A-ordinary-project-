import { request } from './api.js';
import { showDialog, confirmAction, task, notify, esc } from './ui.js';
import { initLandingMotion, enterLanding } from './landing-motion.js';
import { initAuthScene, playAuthEntrance, stopAuthEntrance } from './auth-motion.js';

const TOKEN_KEY = 'careernav-auth-token';
const gate = () => document.getElementById('auth-gate');
const errorBox = () => document.getElementById('auth-error');
const userBox = () => document.getElementById('auth-user');
const logoutButton = () => document.getElementById('logout');
const demoAdminButton = () => document.getElementById('demo-admin');
const systemStatusButton = () => document.getElementById('system-status');
let onAuthenticated = null;
let presentLanding;
let currentUserValue = null;
let syncAuthScene = () => {};

function token() { return localStorage.getItem(TOKEN_KEY) || ''; }

async function authFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const value = token();
  if (value) headers.Authorization = 'Bearer ' + value;
  const response = await fetch('/api/auth' + path, {
    ...options, headers, credentials: 'same-origin'
  });
  let payload;
  try { payload = await response.json(); }
  catch { throw new Error('认证服务返回了无法识别的内容。'); }
  if (!response.ok || payload.success === false) throw new Error(payload.message || '操作失败');
  return payload.data;
}

function applyUser(user) {
  const label = userBox();
  const logout = logoutButton();
  const demoToggle = document.getElementById('demo-toggle');
  const demoAdmin = demoAdminButton();
  const systemStatus = systemStatusButton();
  currentUserValue = user;
  if (!user) {
    label.hidden = true;
    label.textContent = '';
    logout.hidden = true;
    demoToggle.hidden = true;
    if (demoAdmin) demoAdmin.hidden = true;
    if (systemStatus) systemStatus.hidden = true;
    return;
  }
  label.hidden = false;
  label.textContent = `${user.displayName || user.username} · ${user.role === 'ADMIN' ? '管理员' : user.role === 'DEMO' ? '演示账号' : '学生'}`;
  logout.hidden = false;
  demoToggle.hidden = user.role !== 'ADMIN';
  demoToggle.textContent = localStorage.getItem('careernav-show-demo-data') === 'true' ? '隐藏演示数据' : '显示演示数据';
  if (demoAdmin) demoAdmin.hidden = user.role !== 'ADMIN';
  if (systemStatus) systemStatus.hidden = user.role !== 'ADMIN';
}

function statusTone(value) {
  if (value === 'UP') return 'up';
  if (value === 'DEGRADED') return 'warn';
  return 'down';
}

const accountRoleLabels = { ADMIN: '管理员', STUDENT: '学生', DEMO: '演示账号' };

function accountRole(role) {
  return accountRoleLabels[role] || role || '未知角色';
}

function accountTime(value) {
  if (!value) return '从未登录';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('zh-CN', { hour12:false });
}

function accountCard(account) {
  const name = account.displayName || account.username || '未命名账号';
  const text = [name, account.username, account.email, account.role].filter(Boolean).join(' ').toLowerCase();
  const enabled = account.enabled !== false;
  return `<article class="system-account-card" data-account-role="${esc(account.role || '')}" data-account-text="${esc(text)}">
    <div class="system-account-head"><div class="system-account-identity"><strong>${esc(name)}</strong><span>@${esc(account.username || '')}</span><small>${esc(account.email || '未填写邮箱')}</small></div><span class="system-role-chip" data-role="${esc(account.role || '')}">${esc(accountRole(account.role))}</span></div>
    <div class="system-account-metrics">
      <span><b>${Number(account.resumes || 0)}</b>简历</span>
      <span><b>${Number(account.interviews || 0)}</b>面试</span>
      <span><b>${Number(account.diagnoses || 0)}</b>诊断</span>
      <span><b>${Number(account.stories || 0)}</b>故事</span>
    </div>
    <div class="system-account-meta"><span class="system-account-status" data-enabled="${enabled}">${enabled ? '账号正常' : '账号停用'}</span><span>最近登录：${esc(accountTime(account.lastLoginAt))}</span><small>账号 ID：${esc(account.id || '—')} · 创建于 ${esc(accountTime(account.createdAt))}</small></div>
  </article>`;
}

function serviceCard(item) {
  const value = item || {};
  return `<article class="system-service" data-status="${statusTone(value.status)}">
    <div class="system-service-head"><span class="system-dot" aria-hidden="true"></span><strong>${esc(value.name || '服务')}</strong><span>${esc(value.status || 'UNKNOWN')}</span></div>
    <p>${esc(value.detail || '暂无状态')}</p>
    <small>${value.latencyMs == null ? '' : esc(value.latencyMs) + ' ms'}</small>
  </article>`;
}

async function openSystemStatus() {
  const panel = showDialog('系统运行总览', `
    <div id="system-overview-panel" class="system-overview-panel">
      <div class="system-overview-toolbar"><p class="muted">管理员实时总览，每 30 秒自动刷新。单一下游服务异常不会阻断整个总览。</p><button class="quiet" type="button" data-system-refresh>立即刷新</button></div>
      <div class="system-overview-body">正在检查系统状态…</div>
      <p class="system-overview-updated"></p>
    </div>`);
  const body = panel.querySelector('.system-overview-body');
  const updated = panel.querySelector('.system-overview-updated');
  const refresh = panel.querySelector('[data-system-refresh]');
  let timer;
  let controller;

  async function load() {
    controller?.abort();
    controller = new AbortController();
    refresh.disabled = true;
    try {
      const overview = await request('/admin/system-overview', { signal: controller.signal });
      const data = overview.data || {};
      const kinds = overview.dataKinds || {};
      const warnings = overview.warnings || [];
      const accounts = overview.accounts || [];
      const stats = [
        ['用户', data.users || 0], ['真实学生', data.students || 0], ['演示账号', data.demo_users || 0],
        ['岗位', data.jobs_total || 0], ['有效岗位', data.jobs_active || 0], ['简历', data.resumes || 0],
        ['面试', data.interviews || 0], ['已完成面试', data.interviews_completed || 0],
        ['进行中面试', data.interviews_in_progress || 0], ['诊断报告', data.diagnoses || 0],
        ['成长故事', data.stories || 0], ['Agent 状态快照', data.agent_states || 0]
      ];
      body.innerHTML = `
        <section class="system-hero" data-status="${statusTone(overview.overallStatus)}">
          <div><p>ADMIN OBSERVABILITY</p><h3>系统运行总览</h3><span>${esc(overview.overallStatus || 'UNKNOWN')}</span></div>
          <dl><div><dt>主应用版本</dt><dd>${esc(overview.app?.version || '—')}</dd></div><div><dt>运行时长</dt><dd>${esc(overview.app?.uptime || '—')}</dd></div><div><dt>Java</dt><dd>${esc(overview.app?.javaVersion || '—')}</dd></div></dl>
        </section>
        <section class="system-services" aria-label="依赖服务状态">
          ${[overview.database, overview.agent, overview.qdrant, overview.jobEmbedding, overview.interviewEmbedding].map(serviceCard).join('')}
        </section>
        <section class="system-data-card">
          <div class="system-section-heading"><h3>数据库与业务数据</h3><span>${esc(overview.database?.version || '')} · ${esc(overview.database?.sizeMB || 0)} MB</span></div>
          <dl class="system-data-grid">${stats.map(([name,value])=>`<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
        </section>
        <section class="system-data-card">
          <div class="system-section-heading"><h3>数据分区</h3><span>REAL / DEMO / LEGACY</span></div>
          <div class="system-kind-bars">${['REAL','DEMO','LEGACY'].map(kind=>{
            const total = Object.values(kinds).reduce((sum,value)=>sum+Number(value||0),0) || 1;
            const value = Number(kinds[kind] || 0);
            const percent = Math.round(value * 100 / total);
            return `<div><span><b>${kind}</b><strong>${value}</strong></span><i><em style="width:${percent}%"></em></i><small>${percent}%</small></div>`;
          }).join('')}</div>
        </section>
        <section class="system-data-card system-accounts-card">
          <div class="system-section-heading"><h3>账号明细</h3><span data-account-count></span></div>
          <div class="system-account-toolbar">
            <label>查找账号<input type="search" data-account-search placeholder="姓名、用户名或邮箱"></label>
            <label>角色<select data-account-role><option value="">全部角色</option><option value="ADMIN">管理员</option><option value="STUDENT">学生</option><option value="DEMO">演示账号</option></select></label>
          </div>
          <div class="system-account-grid">${accounts.length ? accounts.map(accountCard).join('') : '<p class="muted">暂无账号。</p>'}</div>
        </section>
                ${warnings.length ? `<section class="system-warnings"><h3>需要注意</h3><ul>${warnings.map(item=>`<li>${esc(item)}</li>`).join('')}</ul></section>` : ''}
      `;
      const accountSearch = body.querySelector('[data-account-search]');
      const accountRoleFilter = body.querySelector('[data-account-role]');
      const accountCards = [...body.querySelectorAll('.system-account-card')];
      const accountCount = body.querySelector('[data-account-count]');
      const filterAccounts = () => {
        const query = accountSearch?.value.trim().toLowerCase() || '';
        const role = accountRoleFilter?.value || '';
        let visible = 0;
        for (const card of accountCards) {
          const show = (!query || card.dataset.accountText.includes(query)) && (!role || card.dataset.accountRole === role);
          card.hidden = !show;
          if (show) visible++;
        }
        if (accountCount) accountCount.textContent = `显示 ${visible} / ${accountCards.length} 个账号`;
      };
      accountSearch?.addEventListener('input', filterAccounts);
      accountRoleFilter?.addEventListener('change', filterAccounts);
      filterAccounts();

      updated.textContent = '最近刷新：' + new Date(overview.generatedAt).toLocaleString('zh-CN');
    } catch (cause) {
      if (cause.name !== 'AbortError') body.innerHTML = `<p class="system-load-error">${esc(cause.message)}</p>`;
    } finally {
      refresh.disabled = false;
    }
  }

  refresh.addEventListener('click', load);
  const dialog = document.getElementById('dialog');
  dialog.addEventListener('close', () => {
    clearInterval(timer);
    controller?.abort();
  }, { once: true });
  await load();
  timer = setInterval(load, 30000);
}

async function openDemoAdmin() {
  const panel = showDialog('演示数据管理', `
    <div id="demo-admin-panel" class="demo-admin-panel">
      <p class="muted">演示账号拥有独立的数据视图。管理员可以创建演示账号、查看测试数据量，并一键清空演示账号下的简历、面试、诊断和故事。</p>
      <section class="note">
        <div class="demo-admin-heading"><h3>当前演示数据</h3><button class="quiet" type="button" data-demo-refresh>刷新</button></div>
        <div class="demo-admin-stats">正在读取…</div>
      </section>
      <form id="demo-account-form" class="fields">
        <h3>创建演示账号</h3>
        <label>用户名<input name="username" value="demo" minlength="3" required></label>
        <label>邮箱<input name="email" type="email" value="demo@example.com" required></label>
        <label>显示名称<input name="displayName" value="答辩演示账号" required></label>
        <label>初始密码<input name="password" type="password" minlength="8" value="Demo123456" required></label>
        <button class="button primary" type="submit">创建演示账号</button>
      </form>
      <section class="note demo-admin-danger">
        <h3>测试数据清理</h3>
        <p>只删除 DEMO 账号下的数据，不影响真实学生账号。清空后演示账号仍可继续使用。</p>
        <button class="quiet danger" type="button" data-demo-clear>一键清空演示数据</button>
      </section>
    </div>`);
  const statsBox = panel.querySelector('.demo-admin-stats');
  async function load() {
    statsBox.textContent = '正在读取…';
    try {
      const [stats, users] = await Promise.all([
        request('/admin/demo-data/stats'),
        request('/admin/users')
      ]);
      const demoUsers = (users || []).filter(item => item.role === 'DEMO');
      const cards = [
        ['演示账号', stats.demoUsers || 0],
        ['简历', stats.resumes || 0],
        ['面试', stats.interviews || 0],
        ['诊断', stats.reports || 0],
        ['故事', stats.stories || 0]
      ];
      statsBox.innerHTML = `<dl class="demo-stat-grid">${cards.map(([name, value]) =>
        `<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
        <p class="muted">${demoUsers.length
          ? '演示账号：' + demoUsers.map(item => esc(item.displayName || item.username)).join('、')
          : '尚未创建演示账号。创建后，旧的未归属测试数据会自动归入该账号。'}</p>`;
    } catch (cause) {
      statsBox.textContent = cause.message;
    }
  }
  panel.querySelector('[data-demo-refresh]').addEventListener('click', load);
  const form = panel.querySelector('#demo-account-form');
  form.addEventListener('submit', task(form.querySelector('button'), async () => {
    const values = Object.fromEntries(new FormData(form));
    await request('/admin/demo-account', { method: 'POST', data: values });
    form.querySelector('[name="password"]').value = '';
    notify('演示账号已创建，旧的未归属测试数据已归入演示视图。');
    await load();
  }));
  const clearButton = panel.querySelector('[data-demo-clear]');
  clearButton.addEventListener('click', task(clearButton, async () => {
    if (!await confirmAction('确定清空全部演示账号下的简历、面试、诊断和成长故事吗？真实学生数据不会受影响。')) return;
    const result = await request('/admin/demo-data', { method: 'DELETE' });
    notify(`演示数据已清空：简历 ${result.resumes || 0} 份，面试 ${result.interviews || 0} 场。`);
    await load();
    window.dispatchEvent(new CustomEvent('careernav:demo-filter-changed'));
  }));
  await load();
}

function setPanelOpen(open) {
  const panel = gate();
  const card = panel.querySelector('.auth-card');
  panel.dataset.open = String(open);
  if (open && !card.open) {
    card.showModal();
    syncAuthScene();
    card.focus({preventScroll:true});
    playAuthEntrance(panel,true);
  }
  else if (!open && card.open) card.close();
}

async function showGate(openLogin = false) {
  const panel = gate();
  if (!panel.hidden) return;
  panel.hidden = false;
  document.body.classList.add('auth-locked');
  document.querySelector('.bar').inert = true;
  document.getElementById('content').hidden = true;
  document.querySelectorAll('dialog[open]:not(#scene-loader)').forEach(dialog => dialog.close());
  applyUser(null);
  selectTab('login');
  panel.scrollTop = 0;
  if (!await presentLanding(panel) || panel.hidden) return;
  setPanelOpen(openLogin);
  if (!openLogin) enterLanding(panel);
}

function hideGate(user) {
  gate().hidden = true;
  setPanelOpen(false);
  document.body.classList.remove('auth-locked');
  document.querySelector('.bar').inert = false;
  document.getElementById('content').hidden = false;
  applyUser(user);
}

function selectTab(name) {
  stopAuthEntrance();
  const registering = name === 'register';
  errorBox().textContent = '';
  gate().dataset.mode = name;
  document.getElementById('auth-title').textContent = registering ? '开启你的求职旅程' : '继续你的求职旅程';
  document.getElementById('auth-note').textContent = registering
    ? '创建账号，保存你的简历和练习记录。'
    : '登录后继续整理简历、探索岗位和练习面试。';
  for (const button of gate().querySelectorAll('[data-auth-tab]')) {
    button.setAttribute('aria-pressed', String(button.dataset.authTab === name));
  }
  document.getElementById('login-form').hidden = registering;
  document.getElementById('register-form').hidden = !registering;
}

async function submit(path, data) {
  errorBox().textContent = '';
  try {
    const result = await authFetch(path, { method: 'POST', body: JSON.stringify(data) });
    localStorage.setItem(TOKEN_KEY, result.token);
    hideGate(result.user);
    document.body.dataset.authArrival = 'true';
    onAuthenticated?.();
  } catch (error) {
    errorBox().textContent = error.message;
  }
}

export function currentUser() { return currentUserValue; }

export function hideDemoData() {
  return currentUserValue?.role === 'ADMIN' && localStorage.getItem('careernav-show-demo-data') !== 'true';
}

export function filterDemo(items) {
  const values = Array.isArray(items) ? items : [];
  return hideDemoData() ? values.filter(item => item?.dataKind !== 'DEMO') : values;
}

export function dataKindLabel(item) {
  return item?.dataKind === 'DEMO' ? '演示数据' : item?.dataKind === 'REAL' ? '真实数据' : '历史数据';
}

export async function initAuth(authenticatedCallback, landingCallback) {
  onAuthenticated = authenticatedCallback;
  presentLanding = landingCallback;
  const panel = gate();
  syncAuthScene = initAuthScene(panel);
  initLandingMotion(panel);
  for (const button of panel.querySelectorAll('[data-auth-open]')) {
    button.onclick = () => {
      if (button.dataset.destination) location.hash = button.dataset.destination;
      selectTab(button.dataset.authOpen);
      setPanelOpen(true);
    };
  }
  panel.querySelectorAll('[data-auth-close]').forEach(button => { button.onclick = () => setPanelOpen(false); });
  panel.querySelector('.auth-card').addEventListener('cancel', event => {
    event.preventDefault();
    setPanelOpen(false);
  });
  for (const button of panel.querySelectorAll('.password-toggle')) {
    button.onclick = () => {
      const field = document.getElementById(button.getAttribute('aria-controls'));
      const show = field.type === 'password';
      field.type = show ? 'text' : 'password';
      button.textContent = show ? '隐藏' : '显示';
      button.setAttribute('aria-pressed', String(show));
    };
  }
  panel.querySelectorAll('[data-auth-tab]').forEach(button => {
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      selectTab(button.dataset.authTab);
      playAuthEntrance(panel,false);
    });
  });
  const login = document.getElementById('login-form');
  const register = document.getElementById('register-form');
  login.addEventListener('submit', task(login.querySelector('[type="submit"]'), async () => {
    const values = Object.fromEntries(new FormData(login));
    await submit('/login', { account: values.account, password: values.password });
  }));
  register.addEventListener('submit', task(register.querySelector('[type="submit"]'), async () => {
    const values = Object.fromEntries(new FormData(register));
    if (values.password !== values.confirmPassword) {
      errorBox().textContent = '两次输入的密码不一致';
      return;
    }
    await submit('/register', {
      username: values.username, email: values.email,
      password: values.password, displayName: values.displayName
    });
  }));
  demoAdminButton()?.addEventListener('click', openDemoAdmin);
  systemStatusButton()?.addEventListener('click', openSystemStatus);
  document.getElementById('demo-toggle').addEventListener('click', () => {
    const showing = localStorage.getItem('careernav-show-demo-data') === 'true';
    localStorage.setItem('careernav-show-demo-data', String(!showing));
    applyUser(currentUserValue);
    window.dispatchEvent(new CustomEvent('careernav:demo-filter-changed'));
  });
  logoutButton().addEventListener('click', async () => {
    try { await authFetch('/logout', { method: 'POST', body: '{}' }); } catch {}
    localStorage.removeItem(TOKEN_KEY);
    showGate();
  });
  window.addEventListener('careernav:unauthorized', () => showGate(true));
  if (!token()) {
    await showGate(Boolean(location.hash && location.hash !== '#home' || location.search));
    return false;
  }
  let user;
  try {
    user = await authFetch('/me');
  } catch {
    localStorage.removeItem(TOKEN_KEY);
    await showGate();
    return false;
  }
  hideGate(user);
  onAuthenticated?.();
  return true;
}
