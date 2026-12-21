'use strict';
globalThis.LaunchDemo=(()=>{
  const active=new URLSearchParams(location.search).get('demo')==='1';
  const base='plany-guided-demo-v1:';
  const storage={
    getItem:key=>sessionStorage.getItem(base+key),
    setItem:(key,value)=>sessionStorage.setItem(base+key,value)
  };
  const native=location.origin==='https://appassets.androidplatform.net'&&navigator.userAgent.includes('FlexWeekAndroid/1');
  const counter=document.querySelector('meta[name=plany-metrica]')?.content||'';
  const enabled=active&&(native||(location.protocol==='https:'&&/^[1-9][0-9]{0,11}$/.test(counter)));
  const consentKey='ym-20261221-'+counter;
  let frame=null,ready=false,queue=[];
  function stop(){
    frame?.remove();frame=null;ready=false;queue=[];
  }
  function report(event){
    if(ready){frame.contentWindow.postMessage(event,'*');return;}
    queue.push(event);
    if(frame)return;
    const f=frame=document.createElement('iframe');
    f.hidden=true;f.title='Статистика демо';f.sandbox='allow-scripts';
    f.referrerPolicy='no-referrer';f.src='metrics.html';
    f.onload=()=>{
      if(frame!==f)return;
      ready=true;
      for(const name of queue)f.contentWindow.postMessage(name,'*');
      queue=[];
    };
    document.body.append(f);
  }
  window.addEventListener('message',e=>{
    if(frame&&e.source===frame.contentWindow&&e.data==='metrics-unavailable')
      document.getElementById('launch-choice').textContent='· счётчик недоступен';
  });
  let nativeAllowed=false,paintConsent=()=>{},nativeQueue=Promise.resolve();
  const funnel=['demo_started','proposal_shown','plan_accepted'];
  function get(key){try{return storage.getItem(key);}catch{return null;}}
  function set(key,value){try{storage.setItem(key,value);return true;}catch{return false;}}
  function reach(event){
    if(!enabled||!(native?nativeAllowed:!!get(consentKey))||!funnel.includes(event)||get(event))return;
    if(event!=='demo_started'&&get(funnel[funnel.indexOf(event)-1])!=='1')return;
    if(!set(event,'1'))return;
    if(native){
      nativeQueue=nativeQueue.then(()=>nativeAllowed?fetch('https://plany-flex-week.goatcounter.com/count?e=true&p=android_'+event,{mode:'no-cors',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',keepalive:true}):null).catch(()=>{});
      return;
    }
    report(event);
  }
  function init({personal,hasWork,suggest}){
    const find=id=>document.getElementById(id);
    if(native&&!active)find('android-demo-entry').hidden=false;
    if(!active)return;
    const card=find('launch-demo'),button=find('launch-run'),hint=find('launch-hint');
    const sync=()=>{
      const started=get('guided')==='1'||hasWork();
      button.hidden=started;
      find('launch-allow').disabled=native?started&&!nativeAllowed:started||!find('agree-stats').checked||!!get(consentKey);
      if(started)hint.textContent='Убедись, что новое дело помещается до срока, и реши, принимать ли план. Это учебные данные, личный план не меняется.';
    };
    find('launch-personal').href=personal;
    if(native){
      find('launch-privacy').textContent='Если разрешишь, GoatCounter получит только три события: запуск примера, показ предложения и принятие плана. При запросе сервис видит IP и признак Android-приложения. Личные задачи, календарь и оценки сил не отправляются. Выбор действует до выхода из примера.';
      // The WebView never navigates to the external provider.
      find('web-consent').hidden=true;
    }
    const check=find('agree-stats');
    check.checked=false;
    check.onchange=()=>{if(!check.checked&&get(consentKey))find('launch-deny').click();else sync();};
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
        if(!native){
          const granted=!!get(consentKey);
          check.closest('label').hidden=granted;
          find('launch-allow').hidden=granted;
          find('launch-deny').textContent=granted?'Отозвать согласие · Не отправлять':'Не отправлять';
        }
        choice.textContent=(native?nativeAllowed:!!get(consentKey))?'· включена':'· выключена';
      };
      find('launch-analytics').hidden=false;
      paintConsent=()=>{refresh();sync();};
      const askNative=action=>fetch('/__plany_stats/v1/'+action,{credentials:'omit',cache:'no-store'}).catch(()=>{});
      find('launch-allow').onclick=()=>{if(native)askNative('allow');else {if(!check.checked)return;set(consentKey,new Date().toISOString());refresh();sync();}};
      find('launch-deny').onclick=()=>{if(native)askNative('deny');else {set(consentKey,'');stop();check.checked=false;refresh();sync();}};
      refresh();
    }
  }
  return {active,native,storage,init,reach,nativeConsent(allowed){
    if(native){nativeAllowed=allowed===true;paintConsent();}
  }};
})();
