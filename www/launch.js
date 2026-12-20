'use strict';
globalThis.LaunchDemo=(()=>{
  const active=new URLSearchParams(location.search).get('demo')==='1';
  const base='plany-guided-demo-v1:';
  const storage={
    getItem:key=>sessionStorage.getItem(base+key),
    setItem:(key,value)=>sessionStorage.setItem(base+key,value)
  };
  const native=location.origin==='https://appassets.androidplatform.net'&&navigator.userAgent.includes('FlexWeekAndroid/1');
  const host=document.querySelector('meta[name=plany-counter]')?.content||'';
  const enabled=active&&(native||(location.protocol==='https:'&&/^[a-z0-9][a-z0-9-]{0,62}\.goatcounter\.com$/.test(host)));
  let nativeAllowed=false,paintConsent=()=>{},nativeQueue=Promise.resolve();
  const funnel=['demo_started','proposal_shown','plan_accepted'];
  function get(key){try{return storage.getItem(key);}catch{return null;}}
  function set(key,value){try{storage.setItem(key,value);return true;}catch{return false;}}
  function reach(event){
    if(!enabled||!(native?nativeAllowed:get('consent')==='yes')||!funnel.includes(event)||get(event))return;
    if(event!=='demo_started'&&get(funnel[funnel.indexOf(event)-1])!=='1')return;
    if(!set(event,'1'))return;
    if(native){
      nativeQueue=nativeQueue.then(()=>nativeAllowed?fetch('https://plany-flex-week.goatcounter.com/count?e=true&p=android_'+event,{mode:'no-cors',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',keepalive:true}):null).catch(()=>{});
      return;
    }
    const url=new URL('https://'+host+'/count');
    url.searchParams.set('p',event);
    url.searchParams.set('e','true');
    fetch(url,{mode:'no-cors',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',keepalive:true}).catch(()=>{});
  }
  function init({personal,hasWork,suggest}){
    const find=id=>document.getElementById(id);
    if(native&&!active)find('android-demo-entry').hidden=false;
    if(!active)return;
    const card=find('launch-demo'),button=find('launch-run'),hint=find('launch-hint');
    const sync=()=>{
      const started=get('guided')==='1'||hasWork();
      button.hidden=started;
      find('launch-allow').disabled=started&&!(native?nativeAllowed:get('consent')==='yes');
      if(started)hint.textContent='Убедись, что новое дело помещается до срока, и реши, принимать ли план. Это учебные данные, личный план не меняется.';
    };
    find('launch-personal').href=personal;
    if(native){
      find('launch-privacy').textContent='Если разрешишь, GoatCounter получит только три события: запуск примера, показ предложения и принятие плана. При запросе сервис видит IP и признак Android-приложения. Личные задачи, календарь и оценки сил не отправляются. Выбор действует до выхода из примера.';
      // The WebView never navigates to the external provider.
      find('launch-analytics').querySelector('a').closest('p').hidden=true;
    }
    card.hidden=false;
    sync();
    button.onclick=()=>{
      set('guided','1');
      reach('demo_started');
      suggest();
      sync();
      if(!find('proposal').hidden){
        const title=find('proposal-title');
        title.tabIndex=-1;
        title.focus();
      }
    };
    if(enabled){
      const choice=find('launch-choice');
      const refresh=()=>{
        choice.textContent=(native?nativeAllowed:get('consent')==='yes')?'· включена':'· выключена';
      };
      find('launch-analytics').hidden=false;
      paintConsent=()=>{refresh();sync();};
      const askNative=action=>fetch('/__plany_stats/v1/'+action,{credentials:'omit',cache:'no-store'}).catch(()=>{});
      find('launch-allow').onclick=()=>{if(native)askNative('allow');else {set('consent','yes');refresh();}};
      find('launch-deny').onclick=()=>{if(native)askNative('deny');else {set('consent','no');refresh();sync();}};
      refresh();
    }
  }
  return {active,native,storage,init,reach,nativeConsent(allowed){
    if(native){nativeAllowed=allowed===true;paintConsent();}
  }};
})();
