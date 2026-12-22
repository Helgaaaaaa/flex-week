'use strict';
(() => {
  const revision = document.querySelector('meta[name=landing-consent-revision]')?.content;
  const panel = document.querySelector('#landing-consent');
  if (!panel || !revision || location.protocol !== 'https:') return;
  const key = 'plany-landing-consent:' + revision;
  const accept = document.querySelector('#landing-allow');
  const reject = document.querySelector('#landing-deny');
  const change = document.querySelector('#landing-choice');
  const note = document.querySelector('#landing-consent-status');
  let frame = null, ready = false, failed = false, busy = false, serial = 0, expiryTimer = 0, navigating = false;
  const pending = new Map();
  const get = () => { try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; } };
  const put = value => { try { sessionStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
  const current = () => { const r = get(); return r?.ok === true && r.revision === revision && /^[a-f0-9]{48}$/.test(r.id) && Date.now() < (r.time + 86400) * 1000 ? r : null; };
  function request(action,id) {
    return fetch('landing-consent.php', {method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,revision}),signal:AbortSignal.timeout(8000)})
      .then(async res=>{if(!res.ok)throw Error();const r=await res.json();if(!r.ok||r.id!==id||r.revision!==revision||!Number.isInteger(r.time))throw Error();return r;});
  }
  function cleanPage() {
    const clean = new URL('/',location.origin);
    const params = new URLSearchParams(location.search);
    // Only the campaign values used by the pilot are sent. Other input may contain personal data.
    const allowed = {utm_campaign:['pilot_launch'],utm_medium:['community'],utm_source:['house_chat','vk','student_chat','product_radar']};
    for (const [name, values] of Object.entries(allowed)) if (values.includes(params.get(name))) clean.searchParams.set(name,params.get(name));
    return clean.href;
  }
  function cleanReferrer() { try { const r=new URL(document.referrer);return ['http:','https:'].includes(r.protocol)?r.origin+'/':''; } catch { return ''; } }
  function start() {
    if (frame || !current()) return;
    ready = false; failed = false;
    frame = document.createElement('iframe');
    frame.hidden = true; frame.title = 'Статистика лендинга'; frame.sandbox = 'allow-scripts';
    frame.src = 'landing-meter-frame.html';
    document.body.append(frame);
    clearTimeout(expiryTimer);
    expiryTimer = setTimeout(()=>{stop();put(null);panel.hidden=false;}, Math.max(0,(current().time + 86400)*1000-Date.now()));
  }
  function finish(id) { const entry = pending.get(id); if(!entry)return;pending.delete(id);clearTimeout(entry.timer);entry.go(); }
  function stop() { clearTimeout(expiryTimer);frame?.remove();frame=null;ready=false;failed=false;for(const id of [...pending.keys()])finish(id); }
  function goal(name,go) {
    if (!current() || !frame || failed) return go();
    const id = String(++serial);
    const timer = setTimeout(()=>finish(id),750);
    pending.set(id,{name,go,timer});
    if(ready)frame.contentWindow.postMessage({type:'goal',name,nonce:id},'*');
  }
  window.addEventListener('message',e=>{
    if (!frame || e.source !== frame.contentWindow || e.origin !== 'null' || !current()) return;
    if(e.data?.type==='ready'&&!ready){ready=true;frame.contentWindow.postMessage({type:'init',url:cleanPage(),referrer:cleanReferrer()},'*');for(const [id,p] of pending)frame.contentWindow.postMessage({type:'goal',name:p.name,nonce:id},'*');}
    else if(e.data?.type==='done')finish(e.data.nonce);
    else if(e.data?.type==='unavailable'){failed=true;for(const id of [...pending.keys()])finish(id);}
  });
  function setBusy(value){busy=value;accept.disabled=reject.disabled=value;}
  function render(){ panel.hidden = Boolean(get()) && !busy; change.hidden = false; }
  accept.onclick=async()=>{
    if (busy) return;
    if(current()){panel.hidden=true;return;}
    setBusy(true);note.textContent='Сохраняем согласие…';
    try {const id=Array.from(crypto.getRandomValues(new Uint8Array(24)),v=>v.toString(16).padStart(2,'0')).join('');const r=await request('grant',id);if(!put(r))throw Error();start();note.textContent='Статистика включена.';panel.hidden=true;}catch{note.textContent='Согласие не подтверждено. Статистика выключена.';}
    finally{setBusy(false);}
  };
  reject.onclick=async()=>{
    if(busy)return;
    const r=current();put({denied:true});stop();setBusy(true);note.textContent='Статистика выключена.';
    try{if(r)await request('revoke',r.id);panel.hidden=true;}catch{note.textContent='Сбор остановлен. Сервер не подтвердил отзыв. Номер для поддержки: '+r.id;}
    finally{setBusy(false);}
  };
  change.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden){note.textContent=current()?'Статистика включена. Номер согласия: '+current().id:'';accept.focus();}};
  document.addEventListener('click',e=>{
    const link=e.target.closest('a[data-landing-goal]');
    if(!link||e.defaultPrevented||!current())return;
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0||link.target==='_blank'){goal(link.dataset.landingGoal,()=>{});return;}
    e.preventDefault();
    if(navigating)return;
    navigating=true;
    goal(link.dataset.landingGoal,()=>{location.href=link.href;if(link.dataset.landingGoal==='apk_download')navigating=false;});
  });
  window.addEventListener('pagehide',()=>{clearTimeout(expiryTimer);frame?.remove();frame=null;ready=false;});
  window.addEventListener('pageshow',()=>{navigating=false;if(current())start();});
  // Expired choices require a new grant. No activity is sent after the receipt expires.
  if(get()?.ok && !current())put(null);
  render();start();
})();
