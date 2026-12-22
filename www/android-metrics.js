'use strict';
// Only the packaged Android WebView has a native receiver. Never transmit plan content.
globalThis.AndroidMetrics=(()=>{
  const native=location.origin==='https://appassets.androidplatform.net'&&navigator.userAgent.includes('FlexWeekAndroid/1');
  const base='/__plany_personal/v1/';
  const events=new Set(['personal_task_created','resource_checkin','analytics_opened','recommendation_shown','recommendation_accepted','recommendation_declined','planned_session_done','planned_session_done_recommended']);
  let personal=false,allowed=false,ready=false;
  let queue=Promise.resolve();
  const shown=new Set();
  const lastEvent=new Map();
  const send=path=>{if(native)queue=queue.then(()=>fetch(base+path,{credentials:'omit',cache:'no-store'})).catch(()=>{});};
  function sync(state){
    if(!native)return;
    const next=!!state.profile&&!state.demo&&!LaunchDemo.active;
    if(!ready||personal!==next){personal=next;ready=true;send(next?'personal':'other');}
  }
  function event(name){
    if(!native||!allowed||!personal||!events.has(name))return;
    const now=Date.now();
    if(now-(lastEvent.get(name)||0)<350)return;
    lastEvent.set(name,now);send('event/'+name);
  }
  function recommendation(key){if(!native||!allowed||!personal||shown.has(key))return;shown.add(key);event('recommendation_shown');}
  function init(state){
    if(!native)return;
    const panel=document.getElementById('android-metrics-settings');panel.hidden=false;
    document.getElementById('android-metrics-allow').onclick=()=>send('allow');
    document.getElementById('android-metrica-optin').onclick=()=>send('appmetrica');
    document.getElementById('android-metrics-deny').onclick=()=>{allowed=false;send('deny');};
    sync(state);send('status');
  }
  function status(value,receipt,sdkEnabled){
    allowed=value===true;
    if(!allowed){shown.clear();lastEvent.clear();}
    const label=document.getElementById('android-metrics-status');
    if(label)label.textContent=allowed?'Статистика включена. '+(sdkEnabled?'AppMetrica подключена. ':'')+'Номер для отзыва: '+receipt:'Статистика выключена.';
    const choice=document.getElementById('android-metrica-optin');if(choice)choice.hidden=!allowed||sdkEnabled;
  }
  return {init,sync,event,recommendation,status};
})();
