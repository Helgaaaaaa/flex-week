'use strict';
(() => {
  // Mobile Chromium may defer :active while it decides whether the user is scrolling.
  // Show feedback on pointerdown without blocking scrolling or handling the click.
  const held = new Map();
  const release = id => {
    const target = held.get(id);
    held.delete(id);
    if (target && ![...held.values()].includes(target)) target.classList.remove('is-touch-pressed');
  };
  document.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
    if (event.button !== 0 || !(event.target instanceof Element)) return;
    const target = event.target.closest('button:not(:disabled), .support-link[href]');
    if (!target) return;
    release(event.pointerId);
    held.set(event.pointerId, target);
    target.classList.add('is-touch-pressed');
  }, {capture:true, passive:true});
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    window.addEventListener(type, event => release(event.pointerId), {capture:true, passive:true});
  }
  window.addEventListener('blur', () => { for (const id of held.keys()) release(id); });
})();
