import { routes, link } from './ui.js';
import { goldenRoom } from './golden-room.js?v=cafe-paper-3';

const spaces = {
  studio:'简历编辑台', jobs:'岗位目录', interview:'面试练习',
  growth:'成长记录', project:'项目工作台'
};
const workScenes = {
  studio:['studio','整理经历，随时查看纸面效果。'],
  library:['studio','找回、整理或继续编辑已经保存的简历。'],
  jobs:['jobs','比较岗位，并查看要求背后的简历依据。'],
  interview:['interview','选好岗位，从一个真实问题开始练习。'],
  growth:['growth','回看练习与诊断，找到下一次可以改的一处。'],
  project:['project','从真实源码出发，练习讲清项目中的决定。']
};

export function workHeader(route, query) {
  if (route === 'jobs' || route === 'growth' || route === 'project') return '';
  const isLibrary = route === 'studio' && query.has('library');
  const heading = isLibrary ? 'library' : route;
  const [,description] = workScenes[heading];
  return `<header class="work-masthead room-work-masthead" data-work-heading="${heading}">
    <div class="work-masthead-inner">
      <div class="room-work-title">
        ${link(route,'← 返回'+routes[route][0],'back-link')}
        <h1>${isLibrary?'简历仓库':spaces[route]}</h1>
        <p>${description}</p>
      </div>
    </div>
  </header>`;
}

export function cover(root,route,signal) { goldenRoom(root,route,signal); }
