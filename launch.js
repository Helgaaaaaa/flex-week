'use strict';
globalThis.LaunchDemo=(()=>{
  const active=new URLSearchParams(location.search).get('demo')==='1';
  const base='plany-guided-demo-v1:';
  const storage={
    getItem:key=>sessionStorage.getItem(base+key),
    setItem:(key,value)=>sessionStorage.setItem(base+key,value)
  };
  const host=document.querySelector('meta[name=plany-counter]')?.content||'';
  const enabled=active&&location.protocol==='https:'&&/^[a-z0-9][a-z0-9-]{0,62}\.goatcounter\.com$/.test(host);
  const funnel=['demo_started','proposal_shown','plan_accepted'];
  function get(key){try{return storage.getItem(key);}catch{return null;}}
  function set(key,value){try{storage.setItem(key,value);return true;}catch{return false;}}
  function reach(event){
    if(!enabled||get('consent')!=='yes'||!funnel.includes(event)||get(event))return;
    if(event!=='demo_started'&&get(funnel[funnel.indexOf(event)-1])!=='1')return;
    if(!set(event,'1'))return;
    const url=new URL('https://'+host+'/count');
    url.searchParams.set('p',event);
    url.searchParams.set('e','true');
    fetch(url,{mode:'no-cors',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',keepalive:true,redirect:'error'}).catch(()=>{});
  }
  function init({personal,hasWork,suggest}){
    if(!active)return;
    const find=id=>document.getElementById(id);
    const card=find('launch-demo'),button=find('launch-run'),hint=find('launch-hint');
    const sync=()=>{
      const started=get('guided')==='1'||hasWork();
      button.hidden=started;
      find('launch-allow').disabled=started&&get('consent')!=='yes';
      if(started)hint.textContent='Убедись, что новое дело помещается до срока, и реши, принимать ли план. Это учебные данные, личный план не меняется.';
    };
    find('launch-personal').href=personal;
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
        choice.textContent=get('consent')==='yes'?'· включена':'· выключена';
      };
      find('launch-analytics').hidden=false;
      find('launch-allow').onclick=()=>{set('consent','yes');refresh();};
      find('launch-deny').onclick=()=>{set('consent','no');refresh();sync();};
      refresh();
    }
  }
  return {active,storage,init,reach};
})();
