import { playHarborSequence } from './harbor-motion.js';

export function scanJob(inspector, signal) {
  const scan = inspector.querySelector('.job-inspector-scan');
  const evidence = [...inspector.querySelectorAll('.job-evidence > section')];
  if (!scan) return;
  playHarborSequence(inspector, timeline => {
    timeline.fromTo(scan,{scaleX:0,opacity:.8},{scaleX:1,opacity:0,duration:.46,ease:'power2.out'},0);
    if (evidence.length) timeline.from(evidence,{opacity:.58,x:9,duration:.26,stagger:.05},.04);
  },signal);
}

export function cueQuestion(chat, previous, signal) {
  const cue = chat.querySelector('.interview-beat-fill');
  const prompt = chat.querySelector('.interview-current .pre-line');
  if (!cue || !prompt) return;
  const current = Number(cue.dataset.progress);
  playHarborSequence(chat,timeline => {
    timeline.fromTo(cue,{scaleX:previous ?? 0},{scaleX:current,duration:.56,ease:'power2.inOut'},0)
      .from(prompt,{y:12,opacity:.5,duration:.35},.04);
  },signal);
}

export function unfoldRecord(report, direction, signal) {
  const feature = report.querySelector('.diagnosis-advice,.journal-action,.answer-spread');
  if (!feature) return;
  playHarborSequence(report,timeline => timeline.from(feature,{
    x:direction*13,opacity:.55,duration:.36
  }),signal);
}

export function markSource(inspector, signal) {
  const ink = inspector.querySelector('pre');
  if (!ink) return;
  const lines = [...ink.querySelectorAll('.source-code-line')].slice(0,5);
  playHarborSequence(inspector,timeline=>{
    timeline.fromTo(lines,{backgroundColor:'#96703e88'},
      {backgroundColor:'transparent',duration:.75,stagger:.035});
  },signal);
}

export function traceRun(journal, signal) {
  const step = journal.querySelector('.workflow-stages [data-run-state="done"]:has(+ [data-run-state="waiting"]),.workflow-stages [data-run-state="done"]:last-child');
  const result = [...journal.querySelectorAll('.run-deliverable')].at(-1);
  playHarborSequence(journal,timeline => {
    if (step) timeline.from(step,{opacity:.5,duration:.28},0);
    if (result) timeline.from(result,{opacity:.6,y:8,duration:.25},.1);
  },signal);
}

export function stampSkill(sheet, signal) {
  const art = sheet.querySelector('.skill-art');
  const stamp = sheet.querySelector('.skill-collect');
  if (!art || !stamp) return;
  playHarborSequence(sheet,timeline=>{
    timeline.fromTo(stamp,{scale:.955},{scale:1,duration:.23},0)
      .fromTo(art,{filter:'brightness(1.25)'},{filter:'brightness(1)',duration:.48},0);
  },signal);
}
