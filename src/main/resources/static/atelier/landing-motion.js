import { playHarborSequence, harborMotionEnabled } from './harbor-motion.js';

export function enterLanding(panel) {
  playHarborSequence(panel, timeline => timeline
    .from(panel.querySelector('.skyline-photo'), {scale:1.07,duration:1.3},0)
    .from(panel.querySelector('.skyline-word'), {y:28,opacity:0,duration:.9},.12)
    .from(panel.querySelectorAll('.landing-intro > *'), {y:18,opacity:0,stagger:.08,duration:.6},.25)
    .from(panel.querySelector('.landing-nav'), {opacity:0,y:-10,duration:.5},.12));
}

export function initLandingMotion(panel) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const view = panel.querySelector('.skyline-view');
  const frame = panel.querySelector('.skyline-window');
  const scroll = panel.querySelector('.skyline-scroll');
  const stage = panel.querySelector('.skyline-stage');
  const intro = panel.querySelector('.landing-intro');
  const word = panel.querySelector('.skyline-word');
  const floor = panel.querySelector('.skyline-floor');
  const cards = panel.querySelectorAll('.skyline-room-cards button');
  const title = panel.querySelector('.skyline-room-title');
  const person = panel.querySelector('.skyline-person');
  const scene = globalThis.gsap?.timeline({paused:true})
    .to(view,{scale:.64,yPercent:-3,duration:1,ease:'none'},0)
    .to(frame,{opacity:1,duration:.6},.1)
    .to([intro,word],{opacity:0,y:-25,duration:.25},0)
    .fromTo(floor,{opacity:0,y:80},{opacity:1,y:0,duration:.5},.25)
    .fromTo(person,{opacity:0,scale:.88,y:35},{opacity:1,scale:1,y:0,duration:.5},.3)
    .fromTo(title,{opacity:0,y:15},{opacity:1,y:0,duration:.3},.52)
    .fromTo(cards[0],{xPercent:-115,opacity:0},{xPercent:0,opacity:1,duration:.35},.55)
    .fromTo(cards[1],{xPercent:115,opacity:0},{xPercent:0,opacity:1,duration:.35},.55);
  let raf = 0;
  const update = () => {
    raf = 0;
    const on = harborMotionEnabled();
    const ratio = Math.max(0,Math.min(1,panel.scrollTop / Math.max(1,scroll.offsetHeight-stage.offsetHeight)));
    const progress = on ? ratio : (ratio > .5 ? 1 : 0);
    scene?.progress(progress);
    stage.dataset.room = String(progress>.65);
    panel.dataset.static = String(!on);
    cards.forEach(card=>card.inert=progress<.6);
    intro.inert = progress>.3;
  };
  panel.addEventListener('scroll', () => { if (!raf) raf=requestAnimationFrame(update); }, {passive:true});
  reduced.addEventListener('change',update);
  document.addEventListener('atelier-motion-change',update);
  window.addEventListener('resize',update);
  panel.addEventListener('keydown',event=>{if(event.key==='Tab')requestAnimationFrame(update);});
  update();
}
