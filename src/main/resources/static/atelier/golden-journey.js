import { harborMotionEnabled } from './harbor-motion.js';
import { roomAsset, entranceVideos } from './golden-world.js';

// Scene artwork remains flat: the camera move and reveal provide the spatial hand-off.
export function travelIntoRoom(scene,place,signal,commit) {
  const arrival=scene.querySelector('.city-arrival');
  const photograph=arrival.querySelector('img');
  const doors=arrival.querySelectorAll('.arrival-door');
  const plane=scene.querySelector('.city-map-plane');
  const world=scene.querySelector('.city-map-world');
  const video=arrival.querySelector('video'),skip=scene.querySelector('.city-skip-entry');
  let timeline,finished=false,playingVideo=false;
  function finish(){if(finished||signal.aborted)return;finished=true;timeline?.kill();video.pause();commit();}
  function dispose(){finished=true;timeline?.kill();video.pause();video.removeAttribute('src');video.load();}
  signal.addEventListener('abort',dispose,{once:true});
  scene.dataset.entering=place.id;
  scene.querySelectorAll('.city-map-landmarks,.city-dock,.city-place-card,.city-continue,.city-map-tools').forEach(part=>part.inert=true);
  skip.hidden=false;
  scene.querySelectorAll('button:not(.city-skip-entry)').forEach(button=>button.disabled=true);
  skip.addEventListener('click',finish,{signal});
  scene.querySelector('.city-travel-status').textContent='正在走进'+place.name;
  photograph.src=roomAsset(place.id);arrival.dataset.room=place.id;
  if(!harborMotionEnabled()){finish();return {finish};}
  const begin=()=>{
    if(finished||signal.aborted)return;
    const reveal={studio:'inset(8% 45% 8% 45% round 70px 70px 0 0)',interview:'inset(0 0 0 100%)',growth:'inset(0 49% 0 49%)',project:'polygon(38% 0,62% 0,85% 100%,15% 100%)',jobs:'circle(6% at 50% 28%)'}[place.id];
    const opened=place.id==='jobs'?'circle(150% at 50% 28%)':place.id==='project'?'polygon(0 0,100% 0,100% 100%,0 100%)':'inset(0% 0% 0% 0% round 0px)';
    if(entranceVideos[place.id]) {
      video.src=entranceVideos[place.id];
      video.addEventListener('canplay',()=>{
        if(finished||signal.aborted)return;
        video.hidden=false;photograph.hidden=true;
        video.play().then(()=>{if(finished||signal.aborted){video.pause();return;}playingVideo=true;skip.hidden=false;}).catch(()=>{video.hidden=true;photograph.hidden=false;});
      },{once:true,signal});
      video.addEventListener('ended',finish,{once:true,signal});
      video.addEventListener('error',()=>{playingVideo=false;video.hidden=true;photograph.hidden=false;if(timeline?.progress()===1)finish();},{once:true,signal});
    }
    timeline=gsap.timeline({onComplete:()=>{if(!playingVideo)finish();}});
    timeline.to(plane,{scale:3.1,x:-(place.doorX/100-.5)*world.clientWidth*3.1,y:-(place.doorY/100-.5)*world.clientHeight*3.1,duration:.95,ease:'power2.inOut'},0)
      .fromTo(arrival,{opacity:1,clipPath:reveal},{opacity:1,clipPath:opened,immediateRender:false,duration:.8,ease:'power2.inOut'},.65)
      .fromTo(photograph,{scale:place.id==='project'?1.18:1.08,xPercent:place.id==='interview'?5:0},{scale:1,xPercent:0,duration:.95,ease:'power2.out'},.65);
    if(place.id==='growth')timeline.fromTo(doors,{xPercent:0,opacity:.7},{xPercent:i=>i?100:-100,opacity:0,duration:.7,ease:'power2.inOut'},.7);
    if(place.id==='studio')timeline.fromTo(arrival.querySelector('.arrival-light'),{opacity:.8},{opacity:0,duration:.65},.82);
    if(place.id==='project')timeline.fromTo(arrival.querySelector('.arrival-light'),{scaleX:.1,opacity:.5},{scaleX:1,opacity:0,duration:.7},.83);
  };
  photograph.decode().then(begin).catch(()=>finish());
  document.addEventListener('atelier-motion-change',()=>{if(!harborMotionEnabled())finish();},{signal});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();finish();}},{signal});
  return {finish};
}
