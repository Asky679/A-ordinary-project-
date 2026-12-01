import { $ } from './ui.js';
import { getJobSector } from './job-sectors.js';

const art = '/atelier/visuals/orbit-observation.webp';
const stations = {
  jobs: {
    code:'01', cabin:'岗位雷达', work:'岗位目录', art:'radar',
    summary:'搜索真实岗位，核对简历里的技能和证据。',
    actions:[['jobs?work=1','打开岗位目录']]
  },
  studio: {
    code:'02', cabin:'简历校样舱', work:'简历编辑台', art:'sheets',
    summary:'编辑经历、查看排版，把一份简历调整到适合目标岗位。',
    actions:[['studio?work=1','打开简历编辑台'],['studio?work=1&library=1','打开简历仓库']]
  },
  interview: {
    code:'03', cabin:'模拟训练舱', work:'面试练习', art:'signal',
    summary:'选择训练强度，用文字回答，按轮次收到反馈。',
    actions:[['interview?work=1&room=window','标准练习'],['interview?work=1&room=meeting','压力练习']]
  },
  growth: {
    code:'04', cabin:'航行记录舱', work:'成长记录', art:'timeline',
    summary:'按日期翻阅练习和诊断，选一条具体建议开始改进。',
    actions:[['growth?work=1','查看成长记录']]
  },
  project: {
    code:'05', cabin:'源码解析舱', work:'项目工作台', art:'source',
    summary:'导入 GitHub 仓库或 Java 项目 ZIP，沿着代码证据准备追问。',
    actions:[['project?work=1','打开项目工作台']]
  }
};

export const stationName = route => stations[route]?.cabin ?? '轨道空间站';

const instrument = (station, className = '') => `
  <div class="station-instrument ${className}" data-instrument="${station.art}" aria-hidden="true">
    <div class="station-instrument-face"><i></i><i></i><i></i><i></i><i></i></div>
  </div>`;

export function stationHome(root, signal) {
  root.innerHTML = `<div class="station-home">
    <section class="station-hero" aria-labelledby="station-title">
      <div class="station-window" aria-hidden="true"><img src="${art}" alt="" fetchpriority="high"></div>
      <nav class="station-orbits" aria-label="舷窗航点">
        <span class="station-orbit-center" aria-hidden="true"></span>
        ${Object.entries(stations).map(([id,station])=>`<a class="station-beacon" data-destination="${id}" href="#${id}" aria-label="${station.cabin}">
          <span>${station.code}</span><small aria-hidden="true">${station.cabin}</small>
        </a>`).join('')}
      </nav>
      <div class="station-hero-copy">
        <span class="station-eyebrow"><i></i> 轨道空间站</span>
        <h1 id="station-title">启程<span aria-hidden="true">.</span></h1>
        <p>从一份简历出发，<br>探索你的下一站。</p>
        <a class="station-action station-primary" href="#jobs?work=1">打开岗位雷达 <span aria-hidden="true">↗</span></a>
      </div>
    </section>
    <section class="station-directory" aria-labelledby="station-directory-title">
      <header class="station-directory-head"><h2 id="station-directory-title">舱室导航</h2><span data-station-status aria-hidden="true">01 / 岗位雷达</span></header>
      <nav class="station-routes" aria-label="舱室导航">
        ${Object.entries(stations).map(([id, station])=>`<a class="station-route" data-destination="${id}" data-station="${station.art}" href="#${id}">
          <div class="station-rail"><span>${station.code}</span><i aria-hidden="true"></i><span aria-hidden="true">↗</span></div>
          <strong>${station.cabin}</strong><small>${station.work}</small>
        </a>`).join('')}
      </nav>
    </section>
  </div>`;
  const status = $('[data-station-status]',root);
  const routeLinks = [...root.querySelectorAll('.station-route,.station-beacon')];
  const setCourse = destination => {
    status.textContent = stations[destination].code+' / '+stationName(destination);
    for (const link of routeLinks) link.toggleAttribute('data-active',link.dataset.destination === destination);
  };
  for (const link of routeLinks) {
    const choose = () => setCourse(link.dataset.destination);
    link.addEventListener('pointerenter',choose,{signal});
    link.addEventListener('focus',choose,{signal});
  }
  setCourse('jobs');
}

export function stationCover(root, route) {
  const station = stations[route];
  root.innerHTML = `<section class="station-cabin" data-station="${station.art}" aria-labelledby="cabin-title">
    <div class="station-cabin-copy">
      <a class="station-back" href="#home">← 返回站图</a>
      <span class="station-eyebrow"><i></i> 舱室 ${station.code}</span>
      <h1 id="cabin-title">${station.cabin}</h1>
      <p>${station.summary}</p>
      <nav class="station-cabin-actions" aria-label="${station.cabin}操作">${station.actions.map(([destination,label],i)=>
        `<a class="station-action ${i===0?'station-primary':''}" href="#${destination}">${label} <span aria-hidden="true">↗</span></a>`).join('')}</nav>
    </div>
    ${instrument(station)}
  </section>`;
}

export function stationWorkHeader(route, query) {
  if (route === 'jobs' && (query.has('posting') || getJobSector(query.get('sector')))) return '';
  const station = stations[route];
  const library = route === 'studio' && query.has('library');
  const name = library ? '简历仓库' : station.work;
  const summary = library ? '查找、打开或导出已保存的简历。' : station.summary;
  const returnTo = route;
  return `<header class="station-work" data-station="${station.art}">
    <div class="station-work-inner">
      <div class="station-work-copy">
        <a class="station-back" href="#${returnTo}">← ${returnTo==='home'?'返回站图':'返回'+station.cabin}</a>
        <span class="station-eyebrow"><i></i> 舱室 ${station.code} <span class="station-rule"></span> ${station.cabin}</span>
        <h1>${name}</h1><p>${summary}</p>
      </div>
      ${instrument(station,'station-instrument-small')}
    </div>
  </header>`;
}
