'use strict';
const TaskEditor=(()=>{
  const date=$('task-due-date'),clock=$('task-due-time'),slots=$('slot-items');
  let split='auto',exact=false,calendar=false;
  const pressed=(btn,on)=>btn.setAttribute('aria-pressed',String(on));
  function due(){
    const first=state.from.date,next=plusDays(first,1),d=date.value;
    $('due-first').textContent=first===isoToday()?'Сегодня':dstr(first);
    $('due-next').textContent=first===isoToday()?'Завтра':dstr(next);
    pressed($('no-due'),!d);
    pressed($('due-first'),d===first);
    pressed($('due-next'),d===next);
    pressed($('due-other'),!!d&&d!==first&&d!==next);
    $('due-options').hidden=!d&&!calendar;
    date.hidden=!calendar&&(!d||d===first||d===next);
    $('due-clock').hidden=!d;
    $('due-exact').hidden=!exact;
    $('due-clock').textContent=exact?'До конца дня':'+ Указать время';
    $('due-options').classList.toggle('exact',exact);
    $('day-end').hidden=exact||!d;
  }
  function setDay(d){
    calendar=false;
    date.value=d;
    if(!d){clock.value='';exact=false;}
    due();
  }
  $('no-due').onclick=()=>setDay('');
  $('due-first').onclick=()=>setDay(state.from.date);
  $('due-next').onclick=()=>setDay(plusDays(state.from.date,1));
  $('due-other').onclick=()=>{
    calendar=true;due();
    if(date.showPicker)date.showPicker();else date.focus();
  };
  date.onchange=()=>setDay(date.value);
  $('due-clock').onclick=()=>{
    exact=!exact;
    clock.value='';
    due();
    if(exact)clock.focus();
  };
  const duration=$('task-remaining'),units=[...$('duration-units').children];
  let hours=false;
  function minutes(){
    const text=duration.value.trim().replace(',','.');
    if(!/^\d+(?:\.\d+)?$/.test(text))return null;
    const value=Number(text);
    return hours?Math.round(value*60):Number.isInteger(value)?value:null;
  }
  function display(n){
    duration.value=n==null?'':hours?String(Number((n/60).toFixed(4))).replace('.',','):String(n);
  }
  function paintUnits(){
    for(const b of units)pressed(b,(b.value==='h')===hours);
    duration.setAttribute('aria-label',hours?'Всего часов':'Всего минут');
    duration.placeholder=hours?'Например, 1,5':'Своё время';
    const n=minutes();
    $('duration-hint').textContent=duration.value&&!(n>0)?(hours?'Введи часы, например 1,5':'Введи целое число минут'):hours&&n?('Это '+n+' мин'):'';
  }
  for(const b of units)b.onclick=()=>{
    if((b.value==='h')===hours)return;
    const n=minutes();
    hours=b.value==='h';
    if(n!=null)display(n);
    else if(duration.value)duration.dispatchEvent(new Event('input',{bubbles:true}));
    paintUnits();
    duration.focus();duration.select();
  };
  for(const btn of $('task-lengths').querySelectorAll('button'))btn.onclick=()=>{
    display(Number(btn.value));
    autoLengths();
  };
  $('length-auto').onclick=()=>{split='auto';autoLengths();};
  $('length-full').onclick=()=>{split='full';autoLengths();};
  for(const k of ['cognitive','physical']){
    const slider=$('rate-'+k);
    slider.oninput=slider.onclick=()=>{
      put('task-'+k,slider.value);
      $('task-'+k).oninput();
    };
  }
  function paint(){
    for(const btn of $('task-lengths').querySelectorAll('button'))pressed(btn,Number(btn.value)===minutes());
    paintUnits();
    pressed($('length-auto'),split==='auto');
    pressed($('length-full'),split==='full');
    for(const k of ['cognitive','physical']){
      const slider=$('rate-'+k),v=$('task-'+k).value;
      slider.value=v||0;
      slider.classList.toggle('unset',!v);
      slider.style.setProperty('--level',slider.value+'%');
      slider.setAttribute('aria-valuetext',v||'Не указано');
    }
    const custom=[...document.querySelectorAll('[data-load]')].every(b=>b.dataset.load!==$('task-cognitive').value+','+$('task-physical').value);
    $('load-info').hidden=!custom||!$('task-cognitive').value||!$('task-physical').value;
    $('load-info').textContent='Своя нагрузка';
  }
  function sync(){
    $('task-windows').value=[...slots.children].map(row=>{
      const [d,a,b]=row.querySelectorAll('input');
      return d.value+' '+a.value+'–'+b.value;
    }).join('\n');
  }
  function addSlot(raw){
    const row=document.createElement('div');
    row.className='slot-row';
    const slot=parts(raw,true).ranges[0];
    const [d,a,b]=slot?[slot.date,fmt(slot.start),fmt(slot.end)]:raw.trim().split(/ |–/);
    row.innerHTML='<input type="date" aria-label="День занятия"><button type="button" aria-label="Убрать время">×</button><input type="time" aria-label="С"><input type="time" aria-label="До">';
    row.querySelectorAll('input').forEach((el,i)=>el.value=[d,a,b][i]||'');
    row.oninput=sync;
    row.querySelector('button').onclick=()=>{row.remove();sync();};
    slots.append(row);
  }
  $('slot-add').onclick=()=>{
    const d=date.value||state.from.date;
    const window=obj(d)?.windows[0];
    addSlot(d+' '+fmt(window?.start??540)+'–'+fmt(Math.min(1439,window?.end??1200)));
    sync();
  };
  function init(){
    document.querySelectorAll('#task-more details').forEach(el=>el.open=false);
    hours=false;
    const n=minutes(),min=numeric('task-min'),max=numeric('task-max');
    split=(!min&&!max)||(min===Math.min(n,15)&&max===Math.min(n,60))?'auto':min===n&&max===n?'full':'custom';
    calendar=false;exact=!!clock.value;
    due();
    slots.replaceChildren();
    $('task-windows').value.split('\n').filter(s=>s.trim()).forEach(addSlot);
  }
  function showErrors(t,windowErrors){
    const invalid=t.remaining>0&&(!t.min||t.min>t.max||t.max>1440||!Number.isInteger(t.min)||!Number.isInteger(t.max));
    $('task-split').open=!!invalid;
    $('task-slots').open=!!windowErrors.length;
    if(invalid||windowErrors.length)$('task-more').open=true;
  }
  function errorText(t,errs){
    if(!Number.isInteger(t.remaining)||t.remaining<=0)return 'Укажи длительность задачи.';
    if(t.rate.cognitive==null||t.rate.physical==null)return 'Выбери нагрузку для задачи.';
    if(!t.min||!t.max||t.min>t.max||t.max>1440)return 'Проверь длительность одной части. От 1 до 1440 минут.';
    return errs.join(' ');
  }
  return {minutes,init,paint,showErrors,errorText,mode:()=>split,custom:()=>{split='custom';}};
})();