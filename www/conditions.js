
(function(){
'use strict';
const kinds={windows:['Работа','Рабочие окна'],rest:['Отдых','Защищённый отдых'],reserve:['Резерв','Свободный резерв']};
const names={cognitive:'Умственный ресурс',physical:'Физический ресурс'};
const $=id=>document.getElementById(id);
const fmt=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const int=s=>{const [h,m]=s.split(':').map(Number);return h*60+m;};
function el(tag,cl,txt){const n=document.createElement(tag);if(cl)n.className=cl;if(txt!==undefined)n.textContent=txt;return n;}
function btn(text,fn,c=''){const b=el('button',c,text);b.type='button';b.onclick=fn;return b;}
function svg(tag,attrs){const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;}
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
 function resources(){
  resourceBox.replaceChildren(el('h3','', 'Какой запас сил?'),el('p','fc-muted','Выбери ориентир для этого дня. Точную оценку можно ввести в полях ниже.'));
  for(const [key,name] of Object.entries(names)){
   const rawMin=$('min-'+key).value;
   const min=rawMin!==''&&Number(rawMin)>=0?Number(rawMin):0;
   const scale=Math.max(20,min);
   const options=[['', 'Не знаю'],[min+Math.round(scale*.25),'Небольшой'],[min+scale,'Обычный'],[min+Math.round(scale*1.75),'Большой']];
   const raw=control(key).value;
   const match=options.findIndex(([v])=>String(v)===raw);
   const low=raw!==''&&Number(raw)<min;
   const strip=el('div','fc-resource');
   const row=el('div','fc-resource-head');
   row.append(el('strong','',name),el('span',low?'fc-state fc-warn':'fc-state',low?'Ниже минимума':match===-1?'Своя оценка':options[match][1]));
   const group=el('div','fc-segments');group.setAttribute('role','group');group.setAttribute('aria-label',name);
   for(const [value,title] of options){
    const b=btn(title,()=>{control(key).value=value;mark();resources();});
    b.setAttribute('aria-pressed',String(String(value)===raw));
    b.title=value===''?'Оставить оценку неизвестной':value+' ед. до вычета нагрузки';
    b.disabled=locked;group.append(b);
   }
   strip.append(row,group);resourceBox.append(strip);
  }
 }
 function paint(){
  timeBox.replaceChildren(el('h3','','Из чего состоит день?'),el('p','fc-muted','Работа, отдых и резерв на одной шкале. Добавляй и убирай блоки; точное время можно настроить ниже.'));
  const chart=svg('svg',{viewBox:'0 0 360 65',role:'img','aria-label':'Шкала суток от полуночи до полуночи'});
  const x=m=>10+m/1440*340;
  for(const t of [0,360,720,1080,1440]){
   const label=svg('text',{x:x(t),y:62,'text-anchor':t===0?'start':t===1440?'end':'middle',class:'fc-axis'});label.textContent=fmt(t);chart.append(label);
  }
  const pills=el('div','fc-blocks');
  for(const [i,[key,[name,label]]] of Object.entries(Object.entries(kinds))){
   const y=4+Number(i)*15,source=control(key);
   const blocks=read(source.value);
   chart.append(svg('rect',{x:10,y,width:340,height:10,rx:5,class:'fc-track'}));
   for(const {a,b,i:line} of blocks){
    chart.append(svg('rect',{x:x(a),y,width:Math.max(1,x(b)-x(a)),height:10,rx:4,class:'fc-fill-'+key}));
    const remove=btn(name+' '+fmt(a)+'–'+fmt(b)+' ×',()=>{
     const lines=source.value.split('\n');lines.splice(line,1);source.value=lines.join('\n');mark();paint();
    },'fc-tag fc-'+key);
    remove.disabled=locked;remove.setAttribute('aria-label','Убрать: '+label+', '+fmt(a)+'–'+fmt(b));pills.append(remove);
   }
  }
  if(!pills.children.length)pills.append(el('span','fc-muted','Пока нет блоков.'));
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
   source.value+=(source.value.trim()?'\n':'')+start+'–'+end;mark();paint();
  });
  const quick=el('details','fc-quick');quick.append(el('summary','','Подставить типовое окно'));
  const quickRow=el('div','fc-segments');
  for(const [k,title,a,b] of presets){
   const bttn=btn(title,()=>{kind=k;start=a;end=b;paint();helper.textContent='Время подставлено. Нажми «Добавить блок», чтобы внести его в день.';},'fc-'+k);
   bttn.disabled=locked;quickRow.append(bttn);
  }
  quick.append(quickRow);
  add.disabled=locked;timeBox.append(chart,pills,legend,quick,inputs,add);
 }
 const draw=()=>{resources();paint();};
 for(const k of relevant){const n=control(k);n.oninput=()=>{mark();if(k==='cognitive'||k==='physical')resources();else paint();};}
 for(const k of Object.keys(names))$('min-'+k).oninput=()=>{mark();resources();};
 draw();
}
window.FriendlyConditions={render};
})();

