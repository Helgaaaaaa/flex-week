'use strict';
globalThis.Reminders=(()=>{
  const key=KEY+'-reminders-v1',dialog=$('reminder-dialog'),toast=$('reminder-toast');
  const lead=$('reminder-lead'),tasks=$('reminder-tasks'),system=$('reminder-system');
  const prefs={lead:15,tasks:true,system:false,dismissed:{},sent:{}};
  const openAlerts=new Map();
  const canNotify=()=>typeof Notification==='function'&&typeof Notification.requestPermission==='function';
  const canExport=location.hostname!=='appassets.androidplatform.net';
  let last='',failed=false;
  function read(){
    try{Object.assign(prefs,JSON.parse(localStorage.getItem(key)||'{}'));}catch{}
  }
  function save(){
    try{localStorage.setItem(key,JSON.stringify(prefs));}catch{$('reminder-status').textContent='Настройки действуют до закрытия страницы.';}
  }
  function stamp(date,minutes){
    const d=new Date(date+'T00:00:00');
    d.setHours(Math.floor(minutes/60),minutes%60,0,0);
    return +d;
  }
  function list(now){
    if(state.demo||$('stale').open)return [];
    const result=[];
    function add(date,s,id,title){
      const start=stamp(date,s.start);
      if(now>=Math.min(start+60000,stamp(date,s.end)))return;
      result.push({key:id+'/'+date+'/'+s.start,date,start,end:stamp(date,s.end),title,time:fmt(s.start)});
    }
    for(const d of state.days){
      for(const e of d.fixed)add(d.date,e,'event/'+e.id,e.title);
      for(const m of d.meals||[])add(d.date,m,'meal/'+m.title,m.title);
    }
    if(prefs.tasks){
      const skip=new Set(state.facts.map(f=>f.key));
      for(const s of state.sessions){
        const t=taskBy(s.taskId);
        if(t?.status==='active'&&t.remaining>0&&!skip.has(slotId(s))&&state.timer?.key!==slotId(s))add(s.date,s,'task/'+s.taskId,t.title);
      }
    }
    return result.sort((a,b)=>a.start-b.start);
  }
  function status(){
    lead.value=String(prefs.lead);tasks.checked=prefs.tasks;
    const off=prefs.lead<0,blocked=!canNotify()||Notification.permission==='denied';
    const on=!blocked&&prefs.system&&Notification.permission==='granted';
    tasks.disabled=off;
    system.disabled=off||blocked||state.demo;
    system.textContent=on?'Отключить уведомления браузера':'Включить уведомления браузера';
    $('reminder-demo').hidden=!state.demo;
    $('reminder-status').textContent=off?'Напоминания выключены.':
      blocked||failed?'Доступны только напоминания внутри открытой страницы.':
      on?'Уведомления включены. Оставь вкладку открытой.':'Пока только внутри приложения. Браузер может показать название события на экране блокировки.';
  }
  function exportFile(row){
    const utc=t=>new Date(t).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
    const clean=s=>s.replace(/\\/g,'\\\\').replace(/\r\n|\n|\r/g,'\\n').replace(/[,;]/g,'\\$&');
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//FlexWeek//Schedule//RU','BEGIN:VEVENT',
      'UID:'+encodeURIComponent(row.key)+'@flexweek.local','DTSTAMP:'+utc(Date.now()),'DTSTART:'+utc(row.start),'DTEND:'+utc(row.end),'SUMMARY:'+clean(row.title)];
    if(prefs.lead>=0)lines.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+clean(row.title),'TRIGGER:-PT'+prefs.lead+'M','END:VALARM');
    lines.push('END:VEVENT','END:VCALENDAR');
    const fold=line=>{
      let n=0,out='';
      for(const char of line){
        const bytes=new TextEncoder().encode(char).length;
        if(n+bytes>75){out+='\r\n ';n=1;}
        out+=char;n+=bytes;
      }
      return out;
    };
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([lines.map(fold).join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'}));
    a.download='flex-week-'+row.date+'.ics';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  function upcoming(rows){
    const panel=$('reminder-upcoming');
    panel.replaceChildren();
    $('reminder-export').hidden=!rows.length||!canExport;
    if(!rows.length)panel.textContent='Предстоящих событий нет';
    for(const row of rows){
      const item=document.createElement('div'),label=document.createElement('span');
      label.textContent=dstr(row.date)+' · '+row.time+' · '+row.title;
      item.append(label);
      if(canExport){
        const button=document.createElement('button');
        button.textContent='В календарь';button.onclick=()=>exportFile(row);
        item.append(button);
      }
      panel.append(item);
    }
  }
  function go(row){
    if(dialog.open)dialog.close();
    ScheduleTimeline.select($('visual-schedule'),row.date);tab('calendar');
    prefs.dismissed[row.key]=row.start;save();refresh();
  }
  function notify(row){
    if(failed||!prefs.system||!canNotify()||Notification.permission!=='granted'||prefs.sent[row.key])return;
    try{
      const alert=new Notification('Гибкая неделя · '+row.time,{body:row.title,tag:row.key});
      openAlerts.set(row.key,alert);
      alert.onclick=()=>{window.focus();if(list(Date.now()).some(r=>r.key===row.key))go(row);alert.close();};
      alert.onerror=()=>{failed=true;status();};
      prefs.sent[row.key]=row.start;save();
    }catch{failed=true;status();}
  }
  function refresh(force=false){
    const now=Date.now(),rows=list(now);
    schedule(rows);
    const due=rows.filter(r=>prefs.lead>=0&&now>=r.start-prefs.lead*60000&&!prefs.dismissed[r.key]);
    for(const [id,alert] of openAlerts){
      if(!prefs.system||!due.some(r=>r.key===id)){alert.close();openAlerts.delete(id);}
    }
    for(const row of due)notify(row);
    const signature=JSON.stringify([due,dialog.open?rows:null,state.demo,prefs.lead]);
    if(!force&&signature===last)return;
    last=signature;
    $('bell').classList.toggle('ringing',!!due.length);
    toast.hidden=!due.length;
    toast.replaceChildren();
    if(due.length){
      const row=due[0],show=document.createElement('button'),close=document.createElement('button');
      show.textContent=row.time+' · '+row.title+(due.length>1?'  +'+(due.length-1):'');
      show.onclick=()=>go(row);
      close.textContent='×';close.setAttribute('aria-label','Скрыть напоминание');
      close.onclick=()=>{prefs.dismissed[row.key]=row.start;save();refresh();};
      toast.append(show,close);
    }
    if(dialog.open){status();upcoming(rows);}
  }
  $('bell').onclick=()=>{dialog.showModal();refresh(true);};
  $('reminder-close').onclick=()=>dialog.close();
  lead.onchange=tasks.onchange=()=>{
    prefs.lead=Number(lead.value);prefs.tasks=tasks.checked;
    save();refresh(true);
  };
  system.onclick=async()=>{
    failed=false;
    try{
      prefs.system=prefs.system&&Notification.permission==='granted'?false:
        (Notification.permission==='granted'||await Notification.requestPermission()==='granted');
    }catch{failed=true;prefs.system=false;}
    save();refresh(true);
  };
  read();
  for(const log of [prefs.sent,prefs.dismissed])for(const id in log)if(log[id]<Date.now()-60000)delete log[id];
  window.addEventListener('storage',e=>{if(e.key===key)read();refresh(true);});
  document.addEventListener('visibilitychange',()=>refresh(true));
  window.addEventListener('pageshow',()=>refresh(true));
  let alarm;
  function schedule(rows){
    clearTimeout(alarm);
    const now=Date.now(),offset=prefs.lead*60000;
    let delay=30000;
    if(prefs.lead>=0)for(const r of rows){
      const until=r.start-offset-now;
      if(until>0)delay=Math.min(delay,until);
    }
    alarm=setTimeout(()=>refresh(),Math.max(50,delay));
  }
  refresh(true);
  return {refresh};
})();