'use strict';
(() => {
  if (parent === window) return;
  const counter = 115252786;
  const allowed = new Set(['web_app_open', 'apk_download', 'demo_open']);
  let started = false;
  let failed = false;
  const reply = (type, nonce) => parent.postMessage({type, nonce}, location.origin);
  window.addEventListener('message', event => {
    if (event.source !== parent || event.origin !== location.origin) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'init' && !started) {
      let url;
      try { url = new URL(data.url); } catch { return; }
      if (url.origin !== location.origin || url.pathname !== '/') return;
      started = true;
      window.ym = function () { (window.ym.a = window.ym.a || []).push(arguments); };
      window.ym.l = Date.now();
      ym(counter, 'init', {defer:true, clickmap:false, trackLinks:false, webvisor:false, accurateTrackBounce:false, trackHash:false, ecommerce:false, disableYtm:true, sendTitle:false});
      ym(counter, 'hit', url.href, {title:'Планы?', referer:data.referrer || ''});
      const script = document.createElement('script');
      script.src = 'https://mc.yandex.ru/metrika/tag.js';
      script.onerror = () => { failed = true; reply('unavailable'); };
      document.head.append(script);
      return;
    }
    if (data.type === 'goal' && started && allowed.has(data.name) && typeof data.nonce === 'string') {
      if (failed) return reply('done', data.nonce);
      ym(counter, 'reachGoal', data.name, {}, () => reply('done', data.nonce));
    }
  });
  reply('ready');
})();
