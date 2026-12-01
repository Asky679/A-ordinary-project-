import { harborMotionEnabled } from './harbor-motion.js';

let entranceContext;
let entranceTimeline;
export function stopAuthEntrance() {
  entranceContext?.revert();
  entranceContext = undefined;
  entranceTimeline = undefined;
}

export function playAuthEntrance(panel,opening=true) {
  stopAuthEntrance();
  const card=panel.querySelector('.auth-card');
  const form=card.querySelector('form:not([hidden])');
  if(!card.open||!harborMotionEnabled()) {
    form.querySelector('input')?.focus({preventScroll:true});
    return;
  }
  const fields=[...form.querySelectorAll(':scope > label,:scope > .auth-password,:scope > .auth-identity > label')];
  entranceContext=gsap.context(()=>{
    const tl=entranceTimeline=gsap.timeline({defaults:{ease:'power3.out'},onComplete:stopAuthEntrance});
    if(opening) {
      tl.fromTo(card.querySelector('.auth-content'),{opacity:0,x:18,y:0},{opacity:1,x:0,y:0,duration:.52,ease:'power2.out'},0)
        .from(card.querySelector('.auth-scene-copy'),{opacity:0,y:16,clipPath:'inset(0 0 65% 0)',duration:.85},.26)
        .from(card.querySelector('h1'),{opacity:0,y:13,clipPath:'inset(0 0 100% 0)',duration:.58},.4)
        .from(card.querySelector('.auth-note'),{opacity:0,y:7,duration:.42},.66);
    }
    fields.forEach((field,i)=>tl.from(field,{opacity:0,y:9,duration:opening?.42:.28},(opening?.86:.06)+i*(opening?.13:.065)));
    const submitAt=opening?Math.max(1.62,.86+(fields.length-1)*.13+.28):.12+fields.length*.065;
    tl.from(form.querySelector('[type="submit"]'),{opacity:0,y:12,duration:opening?.48:.3},submitAt)
      .from(card.querySelector('.auth-tabs'),{opacity:0,y:7,duration:opening?.42:.25},submitAt+(opening?.35:.09));
    if(opening)tl.from(card.querySelector('.auth-form-footer'),{opacity:0,duration:.4},submitAt+.58);
    tl.call(()=>{if(document.activeElement===card)form.querySelector('input')?.focus({preventScroll:true});},[],opening?1.08:.3);
  },card);
}

const slides = [
  ['让努力被看见，<br>让未来更近一步。','整理经历、探索机会、练习表达。<br>从今天的准备，走向下一段旅程。'],
  ['你的每段经历，<br>都值得认真书写。','从项目、技能到实习成果，<br>把属于你的故事，写进下一份简历。'],
  ['把每一次练习，<br>变成开口的底气。','读懂问题，整理思路，回看反馈。<br>让下一次对话，比这一次更从容。'],
];

export function initAuthScene(panel) {
  const scene = panel.querySelector('.auth-scene');
  const card = panel.querySelector('.auth-card');
  const copy = scene.querySelector('.auth-slide-copy');
  const dots = [...scene.querySelectorAll('[data-auth-slide]')];
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let context;
  let ambient = [];
  let transition;
  let current = 0;
  let rotationTimer;
  let focused = false;
  function scheduleRotation() {
    clearTimeout(rotationTimer);
    const active=card.open && !focused && harborMotionEnabled();
    scene.dataset.rotation=active?'playing':'paused';
    if(active) rotationTimer=setTimeout(()=>select((current+1)%slides.length),4000);
  }
  function select(index) {
    if (current === index) { scheduleRotation(); return; }
    clearTimeout(rotationTimer);
    current = index;
    dots.forEach((dot,i) => dot.setAttribute('aria-pressed',String(i === index)));
    transition?.revert();
    const replaceCopy=()=>{
      copy.querySelector('p').innerHTML = slides[index][0];
      copy.querySelector('span').innerHTML = slides[index][1];
    };
    if (harborMotionEnabled()) transition = gsap.context(() => {
      gsap.timeline({onComplete:scheduleRotation})
        .to(copy.children,{opacity:0,duration:.18,ease:'sine.inOut'})
        .call(replaceCopy)
        .to(copy.children,{opacity:1,stagger:.045,duration:.48,ease:'sine.out'});
    }, copy);
    else { replaceCopy(); scheduleRotation(); }
  }
  function sync() {
    transition?.revert();
    transition = undefined;
    copy.querySelector('p').innerHTML = slides[current][0];
    copy.querySelector('span').innerHTML = slides[current][1];
    const active = card.open && harborMotionEnabled();
    if(!card.open)focused=false;
    scheduleRotation();
    scene.dataset.ambient = active ? 'playing' : 'paused';
    if (!active) {
      ambient.forEach(tween => tween.pause());
      if (!card.open || media.matches || document.body.classList.contains('no-motion')) {
        context?.revert(); context = undefined; ambient = [];
      }
      return;
    }
    if (context) { ambient.forEach(tween => tween.resume()); return; }
    context = gsap.context(() => {
      // Generated artwork with a slow camera move, not an embedded site recording.
      ambient.push(gsap.fromTo('.auth-tower-art img', {scale:1.035,yPercent:1,rotation:-.15}, {scale:1.09,yPercent:-2,rotation:.15,duration:17,repeat:-1,yoyo:true,ease:'sine.inOut'}));
      ambient.push(gsap.fromTo('.auth-tower-light', {opacity:.18,xPercent:-4}, {opacity:.42,xPercent:7,duration:7,repeat:-1,yoyo:true,ease:'sine.inOut'}));
    }, card);
  }
  dots.forEach((dot,i) => dot.addEventListener('click', () => select(i)));
  scene.querySelector('.auth-scene-copy').addEventListener('focusin',()=>{focused=true;scheduleRotation();});
  scene.querySelector('.auth-scene-copy').addEventListener('focusout',event=>{
    if(!event.currentTarget.contains(event.relatedTarget)){focused=false;scheduleRotation();}
  });
  card.addEventListener('close', sync);
  card.addEventListener('close',stopAuthEntrance);
  // Explicit interaction takes priority over the presentation sequence.
  card.addEventListener('keydown',event=>{if(event.key==='Tab')entranceTimeline?.progress(1);});
  card.querySelector('.auth-form-shell').addEventListener('pointerdown',()=>entranceTimeline?.progress(1));
  document.addEventListener('atelier-motion-change',()=>{if(!harborMotionEnabled())stopAuthEntrance();});
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('atelier-motion-change', sync);
  media.addEventListener('change', sync);
  sync();
  return sync;
}
