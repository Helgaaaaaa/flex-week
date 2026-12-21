'use strict';
(()=>{
  const panel=$('plan-backup');
  if(launchDemo||LaunchDemo.native||globalThis.WeekExample||!globalThis.crypto?.subtle)return;
  panel.hidden=false;
  const password=$('copy-password'),file=$('copy-file'),status=$('copy-status');
  const enc=new TextEncoder(), magic=enc.encode('PLANY01'), limit=5*1024*1024;
  const buttons=panel.querySelectorAll('button');
  async function keyFor(secret,salt){
    const base=await crypto.subtle.importKey('raw',enc.encode(secret),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},base,
      {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  function check(p){
    const array=Array.isArray;
    const validDate=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d));
    const validSlot=s=>Number.isInteger(s.start)&&Number.isInteger(s.end)&&s.start>=0&&s.end<=1440&&s.start<s.end;
    if(typeof p.demo!=='boolean'||!validDate(p.from?.date)||!validDate(p.to)||
      !['days','tasks','sessions','facts','history','resources','rejected','issues'].every(k=>array(p[k]))||
      !p.days.length||p.days.some(d=>!validDate(d.date)||!d.levels||!['fixed','windows','rest','reserve'].every(k=>array(d[k])&&d[k].every(validSlot)))||
      !['physical','cognitive'].every(id=>p.resources.some(r=>r.id===id))||
      p.tasks.some(t=>typeof t.title!=='string'||typeof t.id!=='string'||!/^[\w-]+$/.test(t.id))||
      p.sessions.some(s=>!validDate(s.date)||!validSlot(s)||!p.tasks.some(t=>t.id===s.taskId)))throw Error();
    if(p.pending)Engine.plan(clone(p));
  }
  async function run(restore){
    const secret=password.value,input=file.files[0];
    if(secret.trim().length<12){status.textContent='Введи пароль длиной от 12 символов.';return;}
    if(restore&&!input){status.textContent='Выбери свой файл .plany.';return;}
    buttons.forEach(b=>b.disabled=true);
    status.textContent='Подожди…';
    try{
      if($('stale').open||state.timer)throw Error();
      const original=localStorage.getItem(KEY);
      if(!restore){
        const copy=clone(state);
        copy.pending=!!proposal;
        check(copy);
        const data=enc.encode(JSON.stringify(copy));
        if(data.length+51>limit)throw Error();
        const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
        const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await keyFor(secret,salt),data);
        const link=document.createElement('a');
        link.href=URL.createObjectURL(new Blob([magic,salt,iv,cipher],{type:'application/octet-stream'}));
        link.download='plany-'+(copy.demo?'demo-':'personal-')+isoToday()+'.plany';
        link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        status.textContent='Проверь загрузки. Храни пароль отдельно от файла.';
      }else{
        if(input.size>limit||input.size<=51)throw Error();
        const bytes=new Uint8Array(await input.arrayBuffer());
        if(!magic.every((v,i)=>bytes[i]===v))throw Error();
        const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(23,35)},await keyFor(secret,bytes.slice(7,23)),bytes.slice(35));
        const copy=JSON.parse(new TextDecoder().decode(data),(k,v)=>{
          if(['__proto__','prototype','constructor'].includes(k))throw Error();
          return v;
        });
        check(copy);
        if(!confirm('Восстановить '+(copy.demo?'учебный':'личный')+' план? Задач: '+copy.tasks.length+', отметок: '+copy.facts.length+'. Данные этого плана будут заменены.')){status.textContent='Восстановление отменено.';return;}
        if($('stale').open||localStorage.getItem(KEY)!==original)throw Error();
        if(state.demo!==copy.demo)localStorage.setItem(profileKey(state.demo),JSON.stringify(state));
        localStorage.setItem(KEY,JSON.stringify(copy));
        location.reload();
      }
    }catch{
      status.textContent=state.timer?'Сначала останови таймер.':restore?'План не заменён. Проверь пароль, файл, свободное место и обнови вкладку.':'Копия не создана. Проверь план и доступ к хранилищу.';
    }finally{password.value='';buttons.forEach(b=>b.disabled=false);}
  }
  $('copy-save').onclick=()=>run(false);
  $('copy-load').onclick=()=>run(true);
})();
