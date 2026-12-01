let registry;

export function loadRegistryEffects() {
  registry ??= import('./vendor/registry-ui.js?v=4').catch(cause => {
    console.warn('Could not load the optional registry effects.', cause);
  });
  return registry;
}
