'use strict';
// A sandboxed frame has no access to the planner's origin or storage.
if(window.parent!==window){
  const id=__PLANY_COUNTER__;
  const allowed=['demo_started','proposal_shown','plan_accepted'];
  let started=false;
  window.addEventListener('message',e=>{
    if(e.source!==window.parent||e.origin!==location.origin||!allowed.includes(e.data))return;
    if(!started){
      started=true;
      window.ym=function(){(window.ym.a=window.ym.a||[]).push(arguments);};
      window.ym.l=Date.now();
      window.ym(id,'init',{clickmap:false,trackLinks:false,webvisor:false,sendTitle:false,accurateTrackBounce:false,trackHash:false});
      const script=document.createElement('script');
      script.src='https://mc.yandex.ru/metrika/tag.js';
      script.onerror=()=>parent.postMessage('metrics-unavailable',e.origin);
      document.head.append(script);
    }
    window.ym(id,'reachGoal',e.data);
  });
}
