import { $, routes, error } from './ui.js';
import { cover, workHeader } from './spaces.js?v=city-flow-1';
import { city } from './city.js?v=scene-arrival-1';
import { showHarborView, stopHarborMotion } from './harbor-motion.js';
import { studio } from './studio.js?v=scan-import-1';
import { jobs } from './jobs.js?v=page-deal-1';
import { interview, growth } from './practice.js?v=type-reply-1';
import { project } from './project.js?v=source-preview-1';
import { initAuth, currentUser } from './auth.js';
import { closeSceneLoader, waitForScene } from './scene-loader.js';
import './interaction.js?v=room-feedback-1';

const root = $('#content');
const mapHome = $('.map-home');
const quickNav = $('.quick-nav');
const motion = $('#motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const views = { home:city, studio, jobs, interview, growth, project };
let controller;
let motionOff = false;
try { motionOff = localStorage.getItem('atelier-motion') === 'off'; } catch {}

function syncMotion() {
  const on = !reduced.matches && !motionOff;
  document.body.classList.toggle('no-motion',!on);
  motion.textContent = on?'动效开':'动效关';
  motion.setAttribute('aria-pressed',String(on));
  motion.disabled = reduced.matches;
  if (!on) stopHarborMotion();
  document.dispatchEvent(new Event('atelier-motion-change'));
}
motion.addEventListener('click',()=>{
  motionOff = !motionOff;
  try {localStorage.setItem('atelier-motion',motionOff?'off':'on');} catch {}
  syncMotion();
});
reduced.addEventListener('change',syncMotion);
syncMotion();

function routeFromUrl() {
  const hash = location.hash.slice(1).split('?')[0];
  if (Object.hasOwn(views,hash)) return hash;
  const query = new URLSearchParams(location.search).get('view');
  return {dashboard:'home',resume:'studio',library:'studio',jobs:'jobs',interview:'interview',diagnosis:'growth','project-questions':'project'}[query] || 'home';
}

function workLayer(route, query) {
  if (route === 'home') return false;
  if (route === 'jobs') return query.get('lobby') !== '1';
  return query.get('work') === '1' || query.has('job') || query.has('resume') || query.has('session')
    || (route === 'growth' && query.has('report')) || (route === 'jobs' && (query.has('q') || query.has('posting')));
}

function harborView(route, query, working) {
  if (working) return 'work';
  if (route === 'home') return 'home';
  if (route === 'jobs' && query.get('lobby') === '1') return 'cabin';
  return 'cabin';
}

function beginNavigation() {
  controller?.abort();
  controller = new AbortController();
  return controller.signal;
}

async function navigate(focus = false, from = document.body.dataset.route){
  const signal = beginNavigation();
  if (/^#workflow(?:\?|$)/.test(location.hash)) history.replaceState(history.state,'','#home');
  const route = routeFromUrl();
  const query = new URLSearchParams(location.hash.split('?')[1]);
  // Old sky/atlas links remain usable and now lead to the actual jobs page.
  if (route === 'jobs' && query.get('lobby') !== '1') {
    if(query.has('planet') && !query.has('posting'))query.set('posting',query.get('planet'));
    ['atlas','skill','from','sky','planet'].forEach(key=>query.delete(key));
    query.set('work','1');
    if(location.hash.startsWith('#jobs'))history.replaceState(history.state,'','#jobs?'+query);
  }
  const legacyView = new URLSearchParams(location.search).get('view');
  if (!location.hash && legacyView && route!=='home') {
    query.set('work','1');
    if (legacyView==='library') query.set('library','1');
  }
  const working = workLayer(route,query);
  quickNav.open = false;
  for (const link of quickNav.querySelectorAll('nav a')) {
    const [path,params] = link.hash.slice(1).split('?');
    const library = new URLSearchParams(params).has('library');
    if (working && path===route && library===query.has('library')) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  $('#notice').dataset.visible = 'false';
  document.body.dataset.layer = working ? 'work' : 'cover';
  if($('#confirm-dialog').open) $('#confirm-dialog').close();
  if($('#dialog').open) $('#dialog').close();
  document.body.dataset.route = route;
  const view = harborView(route,query,working);
  document.body.dataset.harborView = view;
  document.title = routes[route][0]+' · 启程';
  mapHome.hidden = route === 'home';
  window.scrollTo(0,0);
  try {
    let ready;
    if (route === 'home') {
      city(root, signal);
      if (!await waitForScene('map', root, signal)) return;
    } else if (working) {
      closeSceneLoader();
      root.innerHTML = workHeader(route, query) + '<div id="work-content"></div>';
      ready = views[route]($('#work-content', root), signal, query);
    } else {
      closeSceneLoader();
      cover(root, route, signal);
    }
    const authArrival = document.body.dataset.authArrival;
    delete document.body.dataset.authArrival;
    if (!working && (route === 'home' || !authArrival)) showHarborView(root,route,signal);
    if (focus) {
      const selected = route === 'home' && Object.hasOwn(views,from) && from !== 'home'
        ? $(`.city-landmark[data-destination="${from}"]`,root)
        : $('.job-star[aria-pressed="true"]',root);
      (selected || root).focus({preventScroll:true});
    }
    await ready;
  } catch(cause){
    if(signal.aborted) return;
    closeSceneLoader();
    const target=$('.workspace',root);
    if(target) target.innerHTML=error(cause);
    else root.innerHTML=error(cause);
  }
}
window.addEventListener('hashchange', () => {
  if (currentUser()) navigate(true);
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if ($('#confirm-dialog')?.open) return;
  const dialog = $('#dialog');
  if (dialog?.open) {
    dialog.close();
    event.preventDefault();
    return;
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopHarborMotion();
});
quickNav.addEventListener('click',event => {
  const destination = event.target.closest('a');
  if (!destination) return;
  quickNav.open = false;
  if (destination.hash === location.hash) $('summary',quickNav).focus();
});
quickNav.addEventListener('keydown',event => {
  if (event.key !== 'Escape' || !quickNav.open) return;
  quickNav.open = false;
  $('summary',quickNav).focus();
});
document.addEventListener('pointerdown',event => {
  if (quickNav.open && !quickNav.contains(event.target)) quickNav.open = false;
});
$('.skip').addEventListener('click',event=>{event.preventDefault();root.focus();});
window.addEventListener('careernav:demo-filter-changed', () => navigate());
initAuth(() => navigate(true), panel => waitForScene('landing', panel, beginNavigation()));
