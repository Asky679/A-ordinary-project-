const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const running = new Map();

export function harborMotionEnabled() {
  return Boolean(globalThis.gsap) && !reduced.matches && !document.hidden
    && !document.body.classList.contains('no-motion');
}

export function playHarborSequence(scope, compose, signal) {
  if (!scope || signal?.aborted || !harborMotionEnabled()) return;
  running.get(scope)?.();
  let timeline;
  const context = gsap.context(() => {
    timeline = gsap.timeline({defaults:{ease:'power3.out'}});
    compose(timeline);
  },scope);
  const stop = () => {
    if (running.get(scope) !== stop) return;
    running.delete(scope);
    signal?.removeEventListener('abort',stop);
    context.revert();
  };
  if (!timeline.duration()) {
    context.revert();
    return;
  }
  running.set(scope,stop);
  timeline.eventCallback('onComplete',stop);
  signal?.addEventListener('abort',stop,{once:true});
}

export function showHarborView(root, route, signal) {
  const stage = root.querySelector('.city,.room-stage,.work-masthead');
  if (!stage) return;
  if (stage.matches('.gold-room')) return;
  if (route === 'home' && harborMotionEnabled()) stage.dataset.harborMotion = '';
  const elements = selector => [...stage.querySelectorAll(selector)];
  playHarborSequence(stage, timeline => {
    if (route === 'home') {
      const intro=stage.querySelector('.city-intro'),dock=stage.querySelector('.city-dock');
      if(intro)timeline.from(intro,{opacity:.35,y:10,duration:.5},0);
      if(dock)timeline.from(dock,{opacity:0,y:8,duration:.4},.15);
      return;
    }
    if (stage.matches('.work-masthead')) {
      timeline.from(elements('.work-masthead h1'),{opacity:.5,y:6,duration:.28},0)
        .from(elements('.work-masthead p'),{opacity:.52,y:4,duration:.25},.04);
      return;
    }
    const heading = elements('h1');
    const art = elements('.cover-photo');
    const actions = elements('.room-enter,.cafe-seat,.cafe-direct');
    const photo = {
      studio:{clipPath:'inset(4% 8% 7% 0%)',scale:1.07},
      interview:{scale:1.1,xPercent:-2},
      growth:{scale:1.075,yPercent:2},
      project:{clipPath:'inset(0% 20% 0% 0%)',scale:1.045}
    }[route];
    if (art.length && photo) {
      const to = {opacity:1,scale:1,xPercent:0,yPercent:0,duration:.58};
      if (photo.clipPath) to.clipPath = 'inset(0% 0% 0% 0%)';
      timeline.fromTo(art,{...photo,opacity:.68},to,0);
    }
    if (heading.length) timeline.from(heading,{opacity:.56,y:10,duration:.36},.065);
    if (actions.length) timeline.from(actions,{opacity:.48,y:7,stagger:.065,duration:.32},.13);
  },signal);
}

export function signalLandmark(landmark, signal) {
  const ripples = landmark?.querySelectorAll('.landmark-ripple');
  if (!ripples?.length) return;
  playHarborSequence(landmark,timeline => timeline.fromTo(ripples,{scale:.66,opacity:.9},
    {scale:2.15,opacity:0,duration:.66,stagger:.105}),signal);
}

export function revealHarborPanel(target, groups, signal) {
  if (!target) return;
  const parts = [...target.querySelectorAll(groups)].slice(0,5);
  if (!parts.length) return;
  playHarborSequence(target,timeline => timeline.from(parts,{opacity:.52,y:5,duration:.27,stagger:.032},0),signal);
}

export function turnHarborPaper(paper, signal) {
  playHarborSequence(paper,timeline=>timeline.from(paper,{
    rotationY:-7, transformPerspective:900, transformOrigin:'left center', opacity:.67, duration:.4
  }),signal);
}

export function stopHarborMotion() {
  for (const stop of running.values()) stop();
}

