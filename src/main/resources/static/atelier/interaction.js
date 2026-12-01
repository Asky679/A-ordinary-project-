const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const clickTargets = 'button, a[href], summary, label:has(>input:is([type="radio"],[type="checkbox"]))';
const composedTargets = '.shelf-book,.deck-card-plane,.city-landmark,.gold-room-point';
const releaseEffects = new Map();
const ease = 'cubic-bezier(.17,.79,.25,1)';

function motionAllowed() {
  return !motionPreference.matches && !document.body.classList.contains('no-motion');
}

document.addEventListener('atelier-motion-change',()=>{
  if (motionAllowed()) return;
  for (const animation of releaseEffects.values()) animation.cancel();
  releaseEffects.clear();
});

document.addEventListener('click', event => {
  if (!motionAllowed()) return;
  const target = event.target.closest?.(clickTargets);
  if (!target?.isConnected || target.closest(composedTargets)
      || target.matches(':disabled,[aria-disabled="true"],[aria-busy="true"]')) return;
  // A label click is followed by a native click on its input.
  if (event.target !== target && event.target.matches?.('input')) return;
  const style = getComputedStyle(target);
  const ink = style.getPropertyValue('--press-ink').trim();
  releaseEffects.get(target)?.cancel();
  const frames = ink
    ? [{ boxShadow:'inset 0 0 0 1px '+ink+(style.boxShadow==='none'?'':', '+style.boxShadow) },
      { boxShadow:'inset 0 0 0 1px transparent'+(style.boxShadow==='none'?'':', '+style.boxShadow) }]
    : [{opacity:Number(style.opacity)*.86},{opacity:Number(style.opacity)}];
  const animation = target.animate(frames,{
    duration:Number(style.getPropertyValue('--press-duration')) || 160, easing:ease
  });
  releaseEffects.set(target,animation);
  const done = () => {
    if (releaseEffects.get(target)===animation) releaseEffects.delete(target);
  };
  animation.onfinish = done;
  animation.oncancel = done;
}, {capture:true});

const fieldErrors = new WeakMap();
const validating = new WeakSet();
let errorNumber = 0;

function clearError(field) {
  const error = fieldErrors.get(field);
  if (!error) return;
  const describedBy = (field.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id !== error.id);
  if (describedBy.length) field.setAttribute('aria-describedby', describedBy.join(' '));
  else field.removeAttribute('aria-describedby');
  field.removeAttribute('aria-invalid');
  error.remove();
  fieldErrors.delete(field);
}

document.addEventListener('invalid', event => {
  const field = event.target;
  if (!field.form) return;
  event.preventDefault();
  if (field.type === 'radio' && field.name) {
    const first = Array.from(field.form.elements).find(input =>
      input.type === 'radio' && input.name === field.name && input.willValidate);
    if (first !== field) return;
  }
  const label = field.closest('label');
  const container = field.closest('.auth-password') || label;
  const error = fieldErrors.get(field) || document.createElement('small');
  if (!fieldErrors.has(field)) {
    error.id = 'field-error-' + ++errorNumber;
    error.className = 'field-error';
    error.setAttribute('role','alert');
    if (container) container.append(error);
    else field.after(error);
    const describedBy = field.getAttribute('aria-describedby');
    field.setAttribute('aria-describedby', describedBy ? describedBy + ' ' + error.id : error.id);
    fieldErrors.set(field,error);
  }
  error.textContent = field.validationMessage;
  field.setAttribute('aria-invalid','true');
  if (!validating.has(field.form)) {
    const form = field.form;
    validating.add(form);
    setTimeout(() => {
      validating.delete(form);
      if (!field.isConnected || !field.willValidate || field.validity.valid) return;
      for (let disclosure = field.closest('details'); disclosure; disclosure = disclosure.parentElement.closest('details')) {
        disclosure.open = true;
      }
      field.focus();
    });
  }
}, {capture:true});

for (const eventName of ['input','change']) {
  document.addEventListener(eventName, event => {
    const field = event.target;
    clearError(field);
    if (field.type !== 'radio' || !field.form || !field.name) return;
    for (const input of field.form.elements) {
      if (input.type === 'radio' && input.name === field.name) clearError(input);
    }
  });
}
