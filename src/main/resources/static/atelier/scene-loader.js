import { harborMotionEnabled } from './harbor-motion.js';

const loader = document.getElementById('scene-loader');
const status = loader.querySelector('[role="status"]');
const progress = loader.querySelector('progress');
const retry = loader.querySelector('button');
let activeSignal;

loader.addEventListener('cancel', event => event.preventDefault());
loader.close();
loader.showModal();

export function closeSceneLoader() {
  activeSignal = undefined;
  loader.close();
}

function waitFor(setup, signal, timeout) {
  return new Promise(resolve => {
    if (signal.aborted) {
      resolve(false);
      return;
    }
    let timer;
    let cleanup;
    let settled = false;
    const finish = success => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      cleanup?.();
      resolve(success);
    };
    const abort = () => finish(false);
    signal.addEventListener('abort', abort, {once:true});
    if (timeout) timer = setTimeout(abort, timeout);
    cleanup = setup(finish);
  });
}

function waitForImage(image, signal) {
  return waitFor(finish => {
    if (typeof image.decode === 'function') {
      image.decode().then(() => finish(image.naturalWidth > 0),
        () => finish(image.complete && image.naturalWidth > 0));
      return;
    }
    if (image.complete) {
      finish(image.naturalWidth > 0);
      return;
    }
    const loaded = () => finish(image.naturalWidth > 0);
    const failed = () => finish(false);
    image.addEventListener('load', loaded);
    image.addEventListener('error', failed);
    return () => {
      image.removeEventListener('load', loaded);
      image.removeEventListener('error', failed);
    };
  }, signal, 15000);
}

function waitForRetry(signal) {
  return waitFor(finish => {
    const click = () => finish(true);
    retry.addEventListener('click', click, {once:true});
    return () => retry.removeEventListener('click', click);
  }, signal);
}

function pause(duration, signal) {
  return waitFor(finish => {
    const timer = setTimeout(() => finish(true), duration);
    return () => clearTimeout(timer);
  }, signal);
}

export async function waitForScene(kind, content, signal) {
  if (signal.aborted) return false;
  activeSignal = signal;
  const close = () => { if (activeSignal === signal) closeSceneLoader(); };
  signal.addEventListener('abort', close, {once:true});
  loader.dataset.scene = kind;
  const message = kind === 'map' ? '正在打开城市地图…' : '正在加载起始场景…';
  const groups = new Map();
  for (const image of content.querySelectorAll('img[src]')) {
    const source = image.getAttribute('src').split('?sceneRetry=')[0];
    if (!groups.has(source)) groups.set(source, []);
    groups.get(source).push(image);
  }

  let pending = [...groups.entries()];
  progress.max = Math.max(1, pending.length);
  progress.value = 0;
  const started = performance.now();
  try {
    loader.dataset.state = 'loading';
    status.textContent = message;
    retry.hidden = true;
    if (!loader.open) loader.showModal();
    while (pending.length) {
      const results = await Promise.all(pending.map(async ([source, images]) => {
        const decoded = await Promise.all(images.map(image => waitForImage(image, signal)));
        if (signal.aborted || decoded.includes(false)) return [source, images];
        progress.value += 1;
        return null;
      }));
      if (signal.aborted) return false;
      pending = results.filter(Boolean);
      if (!pending.length) break;

      loader.dataset.state = 'error';
      status.textContent = kind === 'map' ? '地图图片未加载完成。' : '起始场景图片未加载完成。';
      retry.hidden = false;
      retry.focus({preventScroll:true});
      if (!await waitForRetry(signal)) return false;
      loader.focus({preventScroll:true});
      retry.hidden = true;
      loader.dataset.state = 'loading';
      status.textContent = message;
      const retryId = Date.now().toString(36);
      for (const [source, images] of pending) {
        for (const image of images) image.src = `${source}?sceneRetry=${retryId}`;
      }
    }
    progress.value = progress.max;
    if (harborMotionEnabled()) {
      const remaining = 420 - (performance.now() - started);
      if (remaining > 0 && !await pause(remaining, signal)) return false;
      loader.dataset.state = 'leaving';
      if (!await pause(330, signal)) return false;
    }
    return !signal.aborted;
  } finally {
    signal.removeEventListener('abort', close);
    close();
  }
}
