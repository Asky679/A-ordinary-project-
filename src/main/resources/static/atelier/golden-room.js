import { $, link } from './ui.js';
import { request } from './api.js';
import { filterDemo } from './auth.js';
import { harborMotionEnabled, playHarborSequence } from './harbor-motion.js';
import { cityPlaces, placeIcon, roomAsset } from './golden-world.js';

const titles={studio:'把你的经历，<br>写成下一种可能。',interview:'坐下来，<br>让表达更从容。',growth:'把每一点进步，<br>留在时间里。',project:'做过的项目，<br>也要讲得清楚。',jobs:'抬头，<br>看见更多可能。'};
const descriptions={studio:'从一段真实经历开始，<br>慢慢补清职责、方法与结果。',interview:'选一个座位，整理思路。<br>下一次对话，会比这一次更有底气。',growth:'在练习和反馈之间，<br>看清自己走过的路与下一步。',project:'从源码、分支和实现细节出发，<br>找到你的项目真正值得讲的部分。',jobs:'在职业方向与岗位之间，<br>找到属于你的坐标。'};
const ctas={studio:'打开简历编辑台',interview:'开始标准练习',growth:'查看成长记录',project:'打开项目工作台',jobs:'打开岗位目录'};
const point={studio:[67,52,'从这里，开始写作'],interview:[65,61,'窗边圆桌 · 标准练习'],growth:[70,64,'观察你的成长记录'],project:[79,51,'从源码开始追问'],jobs:[82,48,'探索职业方向']};
export function goldenRoom(root,route,signal) {
  const place=cityPlaces.find(p=>p.id===route),p=point[route];
  const work = route === 'interview' ? '#interview?work=1&room=window' : place.work;
  root.innerHTML=`<section class="room-stage gold-room" data-room="${route}" aria-labelledby="space-title">
    <img class="gold-room-photo" src="${roomAsset(route)}" alt="${place.name}的室内空间" fetchpriority="high">
    <div class="gold-room-shade" aria-hidden="true"></div>
    <header class="gold-room-intro"><span class="gold-room-name">${placeIcon(route)}${place.name}</span><h1 id="space-title">${titles[route]}</h1><p>${descriptions[route]}</p><nav class="gold-room-actions" aria-label="${place.name}操作">${link(work.slice(1),ctas[route]+' ↗','gold-room-primary')}${route==='studio'?link('studio?work=1&library=1','打开简历仓库','gold-room-secondary'):route==='interview'?link('interview?work=1&room=meeting','里间 · 压力练习','gold-room-secondary'):link('home','返回城市地图','gold-room-secondary')}</nav>${route==='growth'?'<div class="gold-growth-stats" aria-live="polite"><a href="#growth?work=1"><strong data-growth-count>—</strong><span>面试练习</span></a><a href="#growth?work=1"><strong data-growth-reports>—</strong><span>诊断报告</span></a><p data-growth-status>正在读取记录…</p></div>':''}</header>
    <a class="gold-room-point" href="${work}" style="--point-x:${p[0]}%;--point-y:${p[1]}%"><span>＋</span><b>${p[2]}</b></a>
    ${route==='studio'?'<a class="gold-room-point gold-room-shelf" href="#studio?work=1&library=1" style="--point-x:42%;--point-y:32%"><span>＋</span><b>从这里，打开简历仓库</b></a>':''}
    ${route==='interview'?'<a class="gold-room-point gold-room-meeting" href="#interview?work=1&room=meeting" style="--point-x:86%;--point-y:45%"><span>＋</span><b>里间 · 压力练习</b></a>':''}
    <footer class="gold-room-footer"><span>一座关于你的未来之城</span><span>WAYFORWARD</span><a href="#home">回到城市 ↗</a></footer>
  </section>`;
  const scene=$('.gold-room',root),image=$('.gold-room-photo',scene);
  const arriving=document.body.dataset.roomArrival===route;delete document.body.dataset.roomArrival;
  function animate(){
    if(signal.aborted)return;
    playHarborSequence(scene,timeline=>{
      if(!arriving) {
        const from={studio:{scale:1.09,xPercent:1},interview:{scale:1.08,xPercent:3},growth:{scale:1.08,yPercent:2},project:{scale:1.12,xPercent:-2},jobs:{scale:1.08,yPercent:-2}}[route];
        timeline.fromTo(image,from,{scale:1,xPercent:0,yPercent:0,duration:1.05,ease:'power2.out'},0);
      }
      timeline.from(scene.querySelectorAll('.gold-room-name,h1,.gold-room-intro>p,.gold-room-actions,.gold-growth-stats'),{opacity:0,y:10,duration:.5,stagger:.08},.16)
        .from(scene.querySelectorAll('.gold-room-point'),{opacity:0,duration:.45,stagger:.13},.65);
    },signal);
  }
  image.decode().then(animate).catch(()=>{});
  if(route==='growth')loadGrowth(scene,signal);
}
async function loadGrowth(scene,signal) {
  try {
    const [sessions,reports]=await Promise.all([request('/interviews',{signal}),request('/diagnoses',{signal})]);
    if(signal.aborted)return;
    $('[data-growth-count]',scene).textContent=filterDemo(sessions).length;
    $('[data-growth-reports]',scene).textContent=filterDemo(reports).length;
    $('[data-growth-status]',scene).textContent=filterDemo(sessions).length?'每一次认真准备，都留有痕迹。':'从第一次练习开始，种下你的成长。';
  } catch(error) {if(!signal.aborted)$('[data-growth-status]',scene).textContent='记录暂时无法读取，请进入成长记录重试。';}
}
