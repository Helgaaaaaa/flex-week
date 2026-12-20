
(function(){
'use strict';
const kinds={windows:['Работа','Рабочие окна'],rest:['Отдых','Защищённый отдых'],reserve:['Резерв','Свободный резерв']};
const names={cognitive:'Умственный ресурс',physical:'Физический ресурс'};
const $=id=>document.getElementById(id);
const fmt=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const int=s=>{const [h,m]=s.split(':').map(Number);return h*60+m;};
function el(tag,cl,txt){const n=document.createElement(tag);if(cl)n.className=cl;if(txt!==undefined)n.textContent=txt;return n;}
function btn(text,fn,c=''){const b=el('button',c,text);b.type='button';b.onclick=fn;return b;}
function read(s){return s.split('\n').map((line,i)=>{const m=line.match(/^\s*((?:[01]\d|2[0-4]):[0-5]\d)\s*[-–—]\s*((?:[01]\d|2[0-4]):[0-5]\d)\s*$/);if(!m)return null;const a=int(m[1]),b=int(m[2]);return a<b&&b<=1440?{a,b,i}:null;}).filter(Boolean);}
const seen=new WeakMap(), datesBound=new WeakSet(), formsBound=new WeakSet();
function render(host,state){
 if(!host||!$('day-form'))return;
 const control=k=>$('day-'+k);
 const dayInput=control('date'),current=dayInput.value;
 if(!current)return;
 const form=$('day-form');
 host.replaceChildren();
 const locked=current<state.from.date||current>state.to;
 const resourceBox=el('div','fc-panel');
 const timeBox=el('div','fc-panel');
 const dateBox=el('div','fc-dates');
 const helper=el('p','fc-feedback');helper.setAttribute('role','status');
 const mark=()=>{helper.textContent='Изменения пока не сохранены.';};
 const relevant=['cognitive','physical','windows','rest','reserve'];
 const inputs=[...relevant.map(control),...Object.keys(names).map(k=>$('min-'+k))];
 const snapshot=()=>inputs.map(n=>n.value);
 let original=snapshot();
 const getDay=()=>state.days.find(d=>d.date===current);
 const ctx={current,getDay,dirty:()=>snapshot().some((v,i)=>v!==original[i]),saved:()=>{original=snapshot();helper.textContent='Условия сохранены.';}};
 seen.set(host,ctx);
 if(!datesBound.has(dayInput)){
  datesBound.add(dayInput);
  dayInput.addEventListener('change',e=>{
   const last=seen.get(host);
   if(last&&dayInput.value!==last.current&&last.dirty()&&!confirm('Перейти на другой день без сохранения изменений?')){dayInput.value=last.current;e.stopImmediatePropagation();}
  },true);
 }
 if(!formsBound.has(form)){
  formsBound.add(form);
  form.addEventListener('submit',()=>{
   const last=seen.get(host), old=last?.getDay();
   queueMicrotask(()=>{if(last&&last===seen.get(host)&&last.getDay()!==old)last.saved();});
  },true);
 }
 function go(delta){
  const next=new Date(current+'T12:00:00Z');next.setUTCDate(next.getUTCDate()+delta);
  const target=next.toISOString().slice(0,10);
  if(target<state.from.date||target>state.to)return;
  control('date').value=target;control('date').dispatchEvent(new Event('change'));
 }
 const prev=btn('‹',()=>go(-1)), next=btn('›',()=>go(1));
 prev.setAttribute('aria-label','Предыдущий день');next.setAttribute('aria-label','Следующий день');
 prev.disabled=current<=state.from.date;next.disabled=current>=state.to;
 const dateLabel=el('strong','fc-date',new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(current+'T12:00:00Z')));
 dateBox.append(prev,dateLabel,next);
 host.append(dateBox,resourceBox,timeBox);
 const tools=el('div','fc-footer');
 const save=btn('Сохранить условия дня',()=>{const f=$('day-form');const submit=f.querySelector('button:not([type]),button[type=submit]');if(f.requestSubmit)f.requestSubmit(submit||undefined);else submit?.click();},'primary');
 save.disabled=locked;tools.append(helper,save);host.append(tools);
 if(locked)helper.textContent='Выбери дату внутри текущего периода планирования.';
 let kind='rest';
 let start='13:00',end='14:00';
 const presets=[['windows','Утренний фокус','09:00','11:00'],['rest','Пауза 30 мин','13:00','13:30'],['reserve','Запас к вечеру','17:00','18:00']];
 let lastMove=null;
 let moveUndo;
 function refreshUndo(){if(moveUndo)moveUndo.disabled=!lastMove||locked;}
 function resources(){
  globalThis.EnergyMotion?.render(resourceBox,{
   read:key=>control(key).value,
   write:(key,value)=>{control(key).value=value;mark();},
   getMin:key=>Number($('min-'+key).value)||0, locked
  });
 }
 function move(kind,index,a,b){
  const source=control(kind),before=source.value,rows=read(before);
  const old=rows.find(x=>x.i===index);
  if(locked||!old||!Number.isInteger(a)||!Number.isInteger(b)||a<0||b>1440||b-a!==old.b-old.a)return false;
  if(rows.some(x=>x.i!==index&&x.a<b&&a<x.b)){
   helper.textContent='На этой дорожке уже есть блок. Выбери свободное место.';return false;
  }
  if(kind==='rest'&&getDay()?.fixed?.some(x=>x.start<b&&a<x.end)){
   helper.textContent='Отдых пересекается с фиксированным событием. Выбери другой интервал.';return false;
  }
  if(a===old.a)return true;
  const lines=before.split('\n');lines[index]=fmt(a)+'–'+fmt(b);
  source.value=lines.join('\n');
  lastMove={kind,before,after:source.value};
  mark();refreshUndo();
  window.requestAnimationFrame(renderPills);
  return true;
 }
 function renderPills(){
  const pills=timeBox.querySelector('.fc-blocks');if(!pills)return;
  pills.replaceChildren();
  for(const [key,[name,label]] of Object.entries(kinds)){
   const source=control(key);
   for(const {a,b,i:line} of read(source.value)){
    const remove=btn(name+' '+fmt(a)+'–'+fmt(b)+' ×',()=>{
     const lines=source.value.split('\n');lines.splice(line,1);source.value=lines.join('\n');lastMove=null;mark();paint();
    },'fc-tag fc-'+key);
    remove.disabled=locked;remove.setAttribute('aria-label','Убрать: '+label+', '+fmt(a)+'–'+fmt(b));pills.append(remove);
   }
  }
  if(!pills.children.length)pills.append(el('span','fc-muted','Пока нет блоков.'));
 }
 function paint(){
  timeBox.replaceChildren(el('h3','','Из чего состоит день?'),el('p','fc-muted','Потяни блок влево или вправо: продолжительность сохранится. Для точного изменения используй кнопки под шкалой.'));
  const chart=el('div','fc-motion-board');
  const pills=el('div','fc-blocks');
  const moves=el('div','fc-motion-ops');
  moveUndo=btn('Отменить перенос',()=>{
   if(!lastMove)return;
   const source=control(lastMove.kind);
   if(source.value!==lastMove.after){lastMove=null;refreshUndo();return;}
   source.value=lastMove.before;lastMove=null;mark();paint();
  },'fc-undo');
  moves.append(moveUndo);refreshUndo();
  globalThis.BrickMotion?.render(chart,{blocks:Object.fromEntries(Object.keys(kinds).map(key=>[key,read(control(key).value)])),locked,onMove:move});

  const legend=el('div','fc-segments');
  for(const [k,[name]] of Object.entries(kinds)){
   const choice=btn(name,()=>{kind=k;paint();},'fc-'+k);choice.setAttribute('aria-pressed',String(k===kind));choice.disabled=locked;legend.append(choice);
  }
  const inputs=el('div','fc-time-pair');
  for(const [key,value,title] of [['start',start,'Начало'],['end',end,'Конец']]){
   const lab=el('label','',title), input=el('input');input.type='time';input.value=value;input.disabled=locked;
   input.oninput=()=>{if(key==='start')start=input.value;else end=input.value;};
   lab.append(input);inputs.append(lab);
  }
  const add=btn('Добавить блок',()=>{
   if(!start||!end||int(start)>=int(end)){helper.textContent='Выбери начало раньше конца.';return;}
   const source=control(kind);
   if(read(source.value).some(({a,b})=>a<int(end)&&b>int(start))){helper.textContent='Этот интервал пересекается с блоком того же типа. Измени время или убери прежний блок.';return;}
   source.value+=(source.value.trim()?'\n':'')+start+'–'+end;lastMove=null;mark();paint();
  });
  const quick=el('details','fc-quick');quick.append(el('summary','','Подставить типовое окно'));
  const quickRow=el('div','fc-segments');
  for(const [k,title,a,b] of presets){
   const bttn=btn(title,()=>{kind=k;start=a;end=b;paint();helper.textContent='Время подставлено. Нажми «Добавить блок», чтобы внести его в день.';},'fc-'+k);
   bttn.disabled=locked;quickRow.append(bttn);
  }
  quick.append(quickRow);
  add.disabled=locked;timeBox.append(chart,moves,pills,legend,quick,inputs,add);renderPills();
 }
 const draw=()=>{resources();paint();};
 for(const k of relevant){const n=control(k);n.oninput=()=>{mark();if(k==='cognitive'||k==='physical')resources();else{lastMove=null;paint();}};}
 for(const k of Object.keys(names))$('min-'+k).oninput=()=>{mark();resources();};
 draw();
}
window.FriendlyConditions={render};
})();

