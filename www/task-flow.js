'use strict';
const TaskFlow=(()=>{
  let timer,chosen=null,previewId;
  const panel=$('split-ideas');
  function reset(){
    chosen=null;
    previewId=editing||uid();
    if(taskBy(editing)?.guided)chosen=numeric('task-max');
    queue();
  }
  function queue(){
    clearTimeout(timer);
    panel.hidden=true;
    const n=TaskEditor.minutes();
    if(!Number.isInteger(n)||n<30||n>10080)return;
    timer=setTimeout(preview,160);
  }
  function preview(){
    if($('task-form').hidden)return;
    const {value:t,windowErrors}=collectTask('active',previewId);
    const n=t.remaining;
    panel.hidden=false;
    const list=$('split-list');
    list.replaceChildren();
    const caption=$('split-feedback');
    if(!t.title||t.rate.cognitive==null||t.rate.physical==null||windowErrors.length){
      caption.textContent=windowErrors.length?'Проверь время занятий.':'Укажи название и нагрузку для подбора частей.';
      return;
    }
    const seen=new Set(),variants=[];
    function check(min,max,mode){
      if(!min||max>1440||min>max||n<min)return;
      const task={...t,min,max};
      const tasks=state.tasks.filter(x=>x.id!==t.id).concat(task);
      const p=Engine.plan({...state,tasks});
      const slots=p.sessions.filter(s=>s.taskId===t.id&&future(s));
      const lengths=slots.map(s=>s.end-s.start);
      if(!slots.length||lengths.reduce((a,b)=>a+b,0)!==n||p.unstable||p.days.some(d=>d.fixedConflicts.length))return;
      const key=lengths.join(',');
      if(seen.has(key))return;
      seen.add(key);
      variants.push({slots,lengths,min,max,mode,conflict:!p.complete,changes:changeList(p).filter(c=>c.taskId!==t.id).length});
    }
    check(t.min,t.max,'current');
    check(Math.min(n,15),Math.min(n,60),'auto');
    const base=Math.max(2,Math.ceil(n/60));
    for(const count of new Set([base,Math.ceil(n/45),Math.ceil(n/30),base+1,Math.ceil(n/20),Math.ceil(n/15)])){
      if(count<2||Math.floor(n/count)<15)continue;
      check(Math.floor(n/count),Math.ceil(n/count),'guided');
      if(variants.length>=3)break;
    }
    check(n,n,'full');
    variants.sort((a,b)=>Number(a.conflict)-Number(b.conflict)||a.changes-b.changes);
    const current=variants.find(v=>v.mode==='current');
    caption.textContent=!variants.length?'Целиком не помещается. Измени срок или проверь частичный план.':
      !current?'Текущий вариант не помещается. Выбери другой.':'';
    for(const v of variants){
      const button=document.createElement('button');
      button.type='button';
      button.setAttribute('aria-pressed',v===current);
      const counts=new Map();
      for(const m of v.lengths)counts.set(m,(counts.get(m)||0)+1);
      const name=v.lengths.length===1?'За один раз':Array.from(counts,([m,num])=>(num>1?num+' × ':'')+m+' мин').join(' + ');
      const line=document.createElement('b');
      line.textContent=(v===current?'✓ ':'')+name;
      const slots=document.createElement('small');
      slots.textContent=v.slots.slice(0,3).map(s=>dstr(s.date)+' '+fmt(s.start)).join(' · ')+(v.slots.length>3?' и ещё '+(v.slots.length-3):'');
      button.append(line,slots);
      if(v.changes||v.conflict){
        const note=document.createElement('small');
        note.textContent=v.conflict?'Есть ограничения в плане':'Изменит другие задачи';
        button.append(note);
      }
      button.onclick=()=>{
        if(v===current)return;
        chosen=v.mode==='guided'?v.max:null;
        if(v.mode==='auto'||v.mode==='full')$('length-'+v.mode).click();
        else{
          TaskEditor.custom();put('task-min',v.min);put('task-max',v.max);
          loadSummary();
        }
      };
      list.append(button);
    }
    if(current)caption.textContent=current.lengths.length===1?'Одно занятие · '+n+' мин':'Частей в плане · '+current.lengths.length;
  }
  function receipt(t,minutes,removed){
    const box=$('saved-result'),done=t.remaining===0;
    const next=(proposal||state).sessions.find(s=>s.taskId===t.id&&future(s));
    const message=done?(removed?'Освобождено занятий · '+removed:'Больше занятий по этой задаче нет.'):
      next?(proposal?'Предлагаем ':'Дальше ')+slotLabel(next):'Для остатка пока нет времени в плане.';
    box.innerHTML='<button id="receipt-dismiss" aria-label="Скрыть">×</button><small>'+esc(t.title)+' · записано '+minutes+' мин</small><h3>'+
      (done?'✓ Задача выполнена':(minutes?'Часть выполнена':'Занятие пропущено')+' · осталось '+t.remaining+' мин')+'</h3><p>'+esc(message)+'</p><button id="receipt-next">'+
      (proposal?'Проверить изменения':done?'Посмотреть мой день':next?'Открыть календарь':'Изменить задачу')+'</button>';
    box.hidden=false;
    $('receipt-dismiss').onclick=()=>box.hidden=true;
    $('receipt-next').onclick=()=>{
      if(proposal){tab('plan');$('proposal').scrollIntoView({block:'start'});}
      else if(done)tab('plan');
      else if(next){ScheduleTimeline.select($('visual-schedule'),next.date);tab('calendar');}
      else editTask(t);
    };
  }
  $('task-form').addEventListener('input',e=>{
    if(['task-min','task-max','task-remaining'].includes(e.target.id)){
      if(chosen&&e.target.id==='task-remaining')$('length-auto').click();
      chosen=null;
    }
    queue();
  });
  $('task-form').addEventListener('click',e=>{
    if(e.target.closest('#length-auto,#length-full'))chosen=null;
    if(e.target.closest('#task-lengths button')&&chosen){chosen=null;$('length-auto').click();}
    if(e.target.closest('button')&&!e.target.closest('#duration-units'))queue();
  });
  return {queue,reset,receipt,guided:()=>!!chosen,id:()=>previewId};
})();