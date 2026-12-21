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
  const revision=document.querySelector('meta[name=consent-revision]')?.content||'';
  const enabled=active&&(native||(location.protocol==='https:'&&/^[1-9][0-9]{0,11}$/.test(counter)&&/^[a-f0-9]{64}$/.test(revision)));
  const consentKey='receipt-'+counter+'-'+revision;
  let blocked=false;
  function receipt(){
    if(blocked)return null;
    try{
      const r=JSON.parse(get(consentKey));
      if(r?.ok===true&&r.revision===revision&&/^[a-f0-9]{48}$/.test(r.id)&&Date.now()<r.time*1000+86400000)return r;
    }catch{}
    return null;
  }
  async function record(action,id){
    const res=await fetch('consent.php',{method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,revision}),signal:AbortSignal.timeout(8000)});
    if(!res.ok)throw Error();
    const r=await res.json();
    if(r?.ok!==true||r.id!==id||r.revision!==revision||!Number.isInteger(r.time))throw Error();
    return r;
  }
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
    if(!enabled||!(native?nativeAllowed:receipt())||!funnel.includes(event)||get(event))return;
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
      find('launch-allow').disabled=native?started&&!nativeAllowed:started||!find('agree-stats').checked||!!receipt();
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
    check.onchange=sync;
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
          const granted=!!receipt();
          check.closest('label').hidden=granted;
          find('launch-allow').hidden=granted;
          find('launch-deny').textContent=granted?'Отозвать согласие · Не отправлять':'Не отправлять';
        }
        choice.textContent=(native?nativeAllowed:!!receipt())?'· включена':'· выключена';
      };
      find('launch-analytics').hidden=false;
      paintConsent=()=>{refresh();sync();};
      const askNative=action=>fetch('/__plany_stats/v1/'+action,{credentials:'omit',cache:'no-store'}).catch(()=>{});
      const note=document.createElement('p');
      note.setAttribute('role','status');note.className='consent-status';
      find('launch-analytics').append(note);
      const showReceipt=r=>{note.textContent='Согласие от '+new Date(r.time*1000).toLocaleString('ru-RU')+'. Сохрани номер для отзыва: '+r.id;};
      if(receipt())showReceipt(receipt());
      const allow=find('launch-allow'),deny=find('launch-deny');
      function busy(value){allow.disabled=deny.disabled=check.disabled=button.disabled=value;if(!value){refresh();sync();}}
      allow.onclick=async()=>{
        if(native)return askNative('allow');
        if(!check.checked||allow.disabled)return;
        busy(true);note.textContent='Сохраняем согласие…';
        try{
          const id=Array.from(crypto.getRandomValues(new Uint8Array(24)),v=>v.toString(16).padStart(2,'0')).join('');
          const r=await record('grant',id);
          blocked=false;
          if(!set(consentKey,JSON.stringify(r))||!receipt())throw Error();
          showReceipt(r);
        }catch{blocked=true;note.textContent='Согласие не подтверждено. Статистика выключена, пример доступен.';}
        finally{busy(false);}
      };
      deny.onclick=async()=>{
        if(native)return askNative('deny');
        const r=receipt();
        blocked=true;set(consentKey,'');stop();check.checked=false;refresh();sync();
        note.textContent='Статистика выключена.';
        if(!r)return;
        busy(true);
        try{
          await record('revoke',r.id);
          note.textContent='Отзыв сохранён. Номер: '+r.id;
        }catch{note.textContent='Сбор остановлен. Сервер не подтвердил отзыв. Напиши в поддержку и укажи номер '+r.id;}
        finally{busy(false);}
      };
      refresh();
    }
  }
  return {active,native,storage,init,reach,nativeConsent(allowed){
    if(native){nativeAllowed=allowed===true;paintConsent();}
  }};
})();
