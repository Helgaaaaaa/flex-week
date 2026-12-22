
'use strict';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const clone=x=>JSON.parse(JSON.stringify(x));
const KEY='flex-android-p1-v1';
const RU={cognitive:'Умственный',physical:'Физический'};
const resources=[{id:'cognitive',title:'умственный',min:20},{id:'physical',title:'физический',min:20}];
const fmt=Engine.formatTime;
const dstr=date=>date?date.slice(8,10)+'.'+date.slice(5,7):'—';
const point=(d,t)=>d+'T'+fmt(t);
const numeric=id=>$(id).value.trim()===''?null:Number($(id).value);
const minute=value=>{
  if(!/^(?:[01]\d|2[0-4]):[0-5]\d$/.test(value))return null;
  const [h,m]=value.split(':').map(Number);return h*60+m<=1440?h*60+m:null;
};
const dates=(a,b)=>{const out=[]; const date=new Date(a+'T00:00:00Z');while(!isNaN(+date)&&out.length<62){const current=date.toISOString().slice(0,10);if(current>b)break;out.push(current);date.setUTCDate(date.getUTCDate()+1);}return out;};
const isoToday=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const plusDays=(a,n)=>{const d=new Date(a+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const iv=(start,end)=>({start,end});
const levels=(cognitive,physical)=>({cognitive,physical});
function makeDay(date,demo=false){return {date,windows:[iv(540,1200)],rest:[iv(780,840)],fixed:[],reserve:[],levels:demo?levels(40,40):levels(null,null)};}
function fresh(demo=true){
  const from=demo?'2026-12-09':isoToday(),to=demo?'2026-12-31':plusDays(from,6);
  const x={demo,from:{date:from,time:demo?960:0},to,resources:clone(resources),days:dates(from,to).map(d=>makeDay(d,demo)),tasks:[],sessions:[],facts:[],history:[],rejected:[],issues:[]};
  if(demo){
    x.tasks.push({id:'a',title:'Подготовить отчёт',status:'active',remaining:60,min:60,max:60,rate:levels(12,4),due:{date:'2026-12-15',time:1140},windows:[{date:'2026-12-10',start:1080,end:1140},{date:'2026-12-14',start:1080,end:1140}],movable:true,urgent:false});
    x.sessions.push({taskId:'a',date:'2026-12-10',start:1080,end:1140});
    x.days.find(d=>d.date==='2026-12-10').fixed.push({id:'e-demo',title:'Встреча',start:900,end:960,cost:levels(0,0)});
    x.days.find(d=>d.date==='2026-12-11').reserve.push(iv(1140,1170));
  }
  return x;
}
function slotId(s){return [s.taskId,s.date,s.start,s.end].join('/');}
const taskBy=id=>state.tasks.find(t=>t.id===id);
const slotLabel=s=>dstr(s.date)+' · '+fmt(s.start)+'–'+fmt(s.end);
const round=x=>x==null?'?':Number(x.toFixed(2));
const obj=k=>state.days.find(d=>d.date===k);
let state=fresh(),proposal=null,currentTab='plan',editing=null,serial=0,local=true;
const launchDemo=LaunchDemo.active&&!globalThis.WeekExample;
const planStorage=launchDemo?LaunchDemo.storage:{getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)};
try{const p=JSON.parse(planStorage.getItem(KEY)||'null');if(p?.resources?.length&&p?.history&&Array.isArray(p.tasks))state=p;}catch{local=false;}
if(globalThis.WeekExample)state=WeekExample.seed();
let undoState=null;
function store(){
  undoState=null;$('undo-panel').hidden=true;
  state.pending=!!proposal;
  globalThis.Reminders?.refresh();
  try{planStorage.setItem(KEY,JSON.stringify(state));local=true;}catch{local=false;}
}
function uid(){return 't'+Date.now().toString(36)+(++serial).toString(36);}
function say(message){const notice=$('notice');notice.textContent=message+(local?'':' Сохранение на устройстве недоступно.');notice.hidden=!notice.textContent;}
function tab(name,scroll=true){
  const changed=currentTab!==name;
  $('saved-result').hidden=true;currentTab=name;document.body.dataset.view=name;for(const t of ['plan','calendar','tasks','settings','facts','analytics']){
    $(t+'-section').hidden=t!==name;
    $('tab-'+t).setAttribute('aria-current',t===name?'page':'false');
  }
  if(name==='analytics'){renderAnalytics();if(changed)AndroidMetrics.event('analytics_opened');}
  if(name==='calendar')ScheduleTimeline.render($('visual-schedule'),state,proposal);
  if(name==='plan')Today.paint();
  if(name!=='plan'&&name!=='facts')say('');
  if(scroll)window.scrollTo(0,0);
}
function rangeText(r){return fmt(r.start)+'–'+fmt(r.end);}
const info=f=>'<p class="muted">'+esc(f)+'</p>';
function same(a,b){return a.date===b.date&&a.start===b.start&&a.end===b.end&&a.taskId===b.taskId;}
function future(s){return point(s.date,s.end)>point(state.from.date,state.from.time)&&s.date<=state.to;}
function changeList(p){
  const all=[];
  for(const t of state.tasks.filter(x=>x.status==='active')){
    const before=state.sessions.filter(s=>s.taskId===t.id&&future(s));
    const after=p.sessions.filter(s=>s.taskId===t.id&&future(s));
    if(before.length===after.length&&before.every(a=>after.some(b=>same(a,b))))continue;
    const c=p.conflicts.find(k=>k.taskId===t.id);
    const reason=c?.reason??(before.length?'Прежнее размещение изменено, чтобы учесть новое ограничение или более срочную задачу.':'Найдены окна до срока с учётом времени, отдыха и ресурсов.');
    all.push({taskId:t.id,title:t.title,before:before.map(slotLabel),after:after.map(slotLabel),reason});
  }
  return all;
}
function renderNext(){
  const target=$('next-session');
  target.hidden=!!proposal;
  if(proposal)return;
  const next=state.sessions.find(s=>future(s)&&taskBy(s.taskId)?.status==='active'&&taskBy(s.taskId)?.remaining>0);
  const total=state.tasks.filter(t=>t.status==='active').reduce((n,t)=>n+(t.remaining||0),0);
  const task=taskBy(next?.taskId);
  target.innerHTML=next?
    '<div class="next-meta">Ближайшее занятие · '+slotLabel(next)+'</div><strong>'+esc(task.title)+'</strong>'+
    '<p>'+esc(task.goal||'Осталось по задаче '+task.remaining+' мин')+' · Всего в работе '+total+' мин</p>'+
    '<div class="row"><button id="record-next" class="finish-now">✓ Готово</button>'+
    (point(next.date,next.start)>=cutoff()?'<button id="change-next" data-slot="'+esc(slotId(next))+'">Перенести</button><button class="cancel-link" data-cancel data-slot="'+esc(slotId(next))+'">Отменить</button>':'')+'</div>':
    '<strong>Нет запланированных занятий</strong><p>'+(total?'Осталось распределить '+total+' мин. Проверь условия дня.':'Напиши список дел или нажми «Добавить задачу».')+'</p>';
  if(next)$('record-next').onclick=()=>PlannerTools.openDone(slotId(next));
}
function problemCard(c){
  const task=taskBy(c.taskId);
  const cause={
    time:task?.due?'До '+dstr(task.due.date)+' нет подходящего времени.':'Нет свободного промежутка нужной длины.',
    resource:'По твоим оценкам, может не хватить сил.',
    unknown:'Проверь время и нагрузку. Не все оценки заполнены.',
    locked:'Это занятие закреплено. Разреши перенос в настройках задачи.',
    expired:'Срок уже прошёл. Выбери новый день.',
    fixed:'Встреча и перерыв совпали. Выбери другое время.'
  }[c.code]||'Попробуй разделить дело на короткие части.';
  return '<div class="fix-card"><b>'+esc(task?.title)+' · '+c.missingMinutes+' мин без места</b><p>Запланировано '+c.scheduledMinutes+' из '+(c.scheduledMinutes+c.missingMinutes)+' мин. '+cause+'</p>'+
    '<button data-edit="'+esc(c.taskId)+'">Изменить срок или части</button><button data-day-settings>Часы и перерывы</button></div>';
}
function renderPlan(){
  document.body.classList.toggle('personal',!state.demo);
  renderFlow();EnergyUI.render();
  renderNext();
  $('subtitle').textContent=state.demo?'Демо · декабрь 2026 · Москва':'Мои задачи и личные ограничения';
  $('range').textContent=dstr(state.from.date)+' '+fmt(state.from.time)+' — '+dstr(state.to);
  Today.paint();
  globalThis.ScheduleTimeline?.render($('visual-schedule'),state,proposal);
  const p=proposal, box=$('proposal');
  box.hidden=!p;Alternatives.sync(p);
  $('accept-plan').disabled=!!p?.unstable||!!p?.days.some(d=>d.fixedConflicts.length);
  if(p){
    const changes=changeList(p).filter(c=>!p.conflicts.some(x=>x.taskId===c.taskId&&!x.scheduledMinutes));
    $('proposal-title').textContent=p.complete?'Всё помещается':p.conflicts.length?'Не для всех дел есть время':'Проверь время встреч';
    $('accept-plan').textContent=p.complete?'Принять план':'Сохранить то, что поместилось';
    const available=p.days.reduce((n,d)=>n+d.availableMinutes,0),reserve=p.days.reduce((n,d)=>n+d.reserveMinutes,0),used=p.days.reduce((n,d)=>n+d.reserveUsed,0);
    const diagnostics=p.warnings;
    const hard=p.days.some(d=>d.fixedConflicts.length);
    $('proposal-list').innerHTML='<p><b>'+p.proposedMinutes+' из '+p.requiredMinutes+' мин</b> размещено.</p><details'+(used?' open':'')+'><summary>Свободное время и резерв</summary><p>'+available+' мин доступно после ограничений.</p>'+
      '<p><b>'+ (reserve?'Резерв: использовано '+used+' мин, осталось '+(reserve-used)+' мин':'Резерв не задан')+'</b></p></details>'+
      (changes.length?'<ul class="compact">'+changes.map(c=>Alternatives.card(c,p)).join('')+'</ul>':(p.conflicts.length?'':info('Расписание не изменится.')))+
      p.conflicts.map(problemCard).join('')+
      (hard?'<div class="alert"><b>План нельзя принять:</b> встречи или перерывы совпали. Проверь их в настройках.</div>':'')+
      (diagnostics.length?'<details><summary>Предупреждения · '+diagnostics.length+'</summary><ul class="compact">'+diagnostics.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></details>':'')+
      '<details><summary>Расход и остаток по дням</summary><ul class="compact">'+p.days.filter(d=>Object.values(d.spent).some(Boolean)||d.reserveMinutes||d.fixedConflicts.length).map(d=>'<li>'+dstr(d.date)+': '+state.resources.map(r=>esc(r.title)+' '+round(d.spent[r.id])+' израсх., '+round(d.remaining[r.id])+' осталось (мин. '+r.min+')').join('; ')+(d.reserveMinutes?'; резерв '+d.reserveRemaining+' мин':'')+'</li>').join('')+'</ul></details>';
  }
  $('rejected').hidden=!!p;
  $('rejected').innerHTML=state.rejected?.length?'<div class="alert"><b>Задачи, которые требуют решения</b><ul class="compact">'+state.rejected.map(x=>x.missingMinutes?'<li>'+problemCard(x)+'</li>':'<li>'+esc(taskBy(x.taskId)?.title)+' · '+esc(x.reason)+'</li>').join('')+'</ul></div>':'';
  if(state.issues?.length){$('rejected').innerHTML+='<details class="alert"><summary>Ограничения, требующие проверки</summary><ul class="compact">'+state.issues.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></details>';}
  const selected=new Set([...state.sessions.map(s=>s.date),...state.days.filter(d=>d.fixed.length||d.reserve.length).map(d=>d.date)]);
  const visible=state.days.filter(d=>selected.has(d.date)||dates(state.from.date,plusDays(state.from.date,6)).includes(d.date));
  $('calendar').innerHTML=visible.map(d=>{
    const blocks=[
      ...d.fixed.map(r=>({...r,label:r.title,cls:'fixed'})),
      ...ScheduleTimeline.dayInfo(state,d.date,state.sessions).reserved.map(r=>({...r,label:'Резерв гибкости',cls:'reserve'})),
      ...state.sessions.filter(s=>s.date===d.date).map(s=>({...s,label:taskBy(s.taskId)?.title??'Задача',cls:'task'}))].sort((a,b)=>a.start-b.start);
    return '<div class="day"><b>'+dstr(d.date)+'</b>'+(d.date<state.from.date?' <small> · прошедший день</small>':'')+blocks.map(r=>{
      const title=rangeText(r)+' · '+esc(r.label);
      return r.cls==='task'&&point(r.date,r.start)>=cutoff()
        ?'<button class="block task" data-slot="'+esc(slotId(r))+'">'+title+' ···</button>'
        :'<div class="block '+r.cls+'">'+title+'</div>';
    }).join('')+'</div>';
  }).join('')||info('Нет дней в плане.');
}
function taskAction(t){
  const next=state.sessions.find(s=>s.taskId===t.id&&point(s.date,s.start)>=cutoff());
  if(!next||t.status!=='active'||!t.remaining)return '';
  const key=esc(slotId(next));
  return '<small>'+esc(slotLabel(next))+'</small><div class="slot-tools"><button class="finish-now" data-done="'+key+'">✓ Готово</button><button data-slot="'+key+'">Перенести</button><button class="cancel-link" data-cancel data-slot="'+key+'">Отменить</button></div>';
}
function renderTasks(){
  const done=t=>t.status==='active'&&t.remaining===0;
  const card=t=>{
    const label=done(t)?'✓ Выполнено':t.status==='cancelled'?'Отменена · осталось '+t.remaining+' мин':t.status==='draft'?'Черновик · не занимает время':t.remaining+' мин осталось'+(t.due?' · до '+dstr(t.due.date)+' '+fmt(t.due.time):'');
    return '<div class="task-row"><div><b>'+esc(t.title)+'</b><button id="edit-'+esc(t.id)+'" data-edit="'+esc(t.id)+'">'+(t.status==='cancelled'?'Вернуть в работу':done(t)?'Открыть заново':'Править')+'</button></div>'+(t.goal?info(t.goal):'')+'<p>'+esc(label)+'</p>'+taskAction(t)+'</div>';
  };
  const finished=state.tasks.filter(done);
  $('tasks-list').innerHTML=state.tasks.filter(t=>!done(t)).map(card).join('')+(finished.length?'<details open><summary>Выполнено · '+finished.length+'</summary>'+finished.map(card).join('')+'</details>':'')||info('Задач пока нет.');
}
function renderFacts(){
  const old=$('fact-session').value,cur=$('fact-date').value;
  const pending=state.sessions.filter(s=>taskBy(s.taskId)?.remaining>0&&taskBy(s.taskId)?.status==='active'&&!state.facts.some(f=>f.key===slotId(s)));
  $('fact-session').innerHTML='<option disabled value="">Выбрать сессию</option>'+pending.map(s=>'<option value="'+esc(slotId(s))+'">'+esc(taskBy(s.taskId)?.title)+' · '+slotLabel(s)+'</option>').join('');
  if(pending.some(s=>slotId(s)===old))$('fact-session').value=old;
  if(!cur)$('fact-date').value=state.from.date;
  const waiting=pending.filter(s=>point(s.date,s.end)<=cutoff());
  $('waiting').hidden=!waiting.length;
  if(waiting.length){
    const last=waiting.at(-1);
    $('waiting').textContent='✓ Готово · '+taskBy(last.taskId).title+' · '+dstr(last.date);
    $('waiting').onclick=()=>PlannerTools.openDone(slotId(last));
  }
  $('save-fact').disabled=!pending.length;
  $('fact-section').hidden=!pending.length;
  $('result-empty').hidden=!!pending.length;
  if(pending.length&&!pending.some(s=>slotId(s)===old)){
    put('fact-session',slotId(waiting.at(-1)||pending[0]));
    $('fact-session').onchange();
  }
  if(!pending.length)ResultUI.reset(null);
  $('facts-list').innerHTML=state.tasks.filter(t=>t.status==='active').map(t=>'<p><b>'+esc(t.title)+'</b> · осталось '+esc(t.remaining)+' мин</p>').join('')+
    (state.facts.length?'<ul class="compact">'+[...state.facts].reverse().map(f=>'<li><b>'+esc(taskBy(f.taskId)?.title??'Задача')+'</b> · '+dstr(f.date)+' '+fmt(f.time)+' · факт '+f.minutes+' мин из '+f.planned+' мин плана.<br><small>Состояние: умственный '+f.levels.cognitive+', физический '+f.levels.physical+'.</small></li>').join('')+'</ul>':info('Нет подтверждённых фактов.'))+
    (state.history.length?'<details><summary>История переносов и решений</summary><ul class="compact">'+[...state.history].reverse().map(h=>'<li>'+dstr(h.date)+' · '+(h.action?esc(h.action):h.accepted?'План принят':'Предложение отклонено')+(h.changes.length?'<ul class="compact">'+h.changes.map(c=>'<li>'+esc(c.title)+': '+esc(c.reason)+'</li>').join('')+'</ul>':'')+'</li>').join('')+'</ul></details>':'');
}
function renderFixed(){
  globalThis.EventUI?.paint();
  $('fixed-list').innerHTML=state.days.flatMap(d=>d.fixed.map(f=>'<div class="entry"><span>'+dstr(d.date)+' · '+rangeText(f)+' · '+esc(f.title)+'</span>'+(point(d.date,f.start)>=point(state.from.date,state.from.time)?'<button data-drop-fixed="'+f.id+'">Убрать</button>':'')+'</div>')).join('');
}
function renderAnalytics(){EnergyUI.report();renderRhythm(); globalThis.PlanAnalytics?.render($('analytics-content'),state); }
function render(){$('saved-result').hidden=true;globalThis.Reminders?.refresh();renderPlan();renderTasks();renderFacts();renderFixed();if(currentTab==='analytics')renderAnalytics();}
function propose(message){advance();proposal=Engine.plan(state);store();render();tab('plan');LaunchDemo.reach('proposal_shown');say(message||'Предложение обновилось. Прежний план пока не менялся.');}
function saveClear(message){proposal=null;store();render();say(message);}
function parts(s,withDate=false){
  if(!s.trim())return {ranges:[],errors:[]};
  const ranges=[],errors=[];
  s.trim().split('\n').forEach((line,i)=>{
    const re=withDate?/^\s*(\d{4}-\d\d-\d\d)\s+(\d\d:\d\d)\s*[-–—]\s*(\d\d:\d\d)\s*$/:/^\s*(\d\d:\d\d)\s*[-–—]\s*(\d\d:\d\d)\s*$/;
    const m=line.match(re),a=m?minute(m[withDate?2:1]):null,b=m?minute(m[withDate?3:2]):null;
    const date=withDate&&m?m[1]:null;
    if(a==null||b==null||a>=b||(withDate&&(!date||!validIso(date))))errors.push('Проверь окно в строке '+(i+1)+'.');
    else ranges.push({...iv(a,b),...(withDate?{date}: {})});
  });
  return {ranges,errors};
}
function validIso(d){const t=new Date(d+'T00:00:00Z');return !isNaN(+t)&&t.toISOString().slice(0,10)===d;}
const dayText=a=>a.map(rangeText).join('\n');
function put(id,v){$(id).value=v??'';}
function editTask(t=null){
  put('activity',t?.activity);
  $('activity-list').replaceChildren(...[...new Set(state.tasks.map(x=>x.activity).filter(Boolean))].map(x=>new Option(x,x)));
  $('task-form').dataset.manualRate=String(t?.manualRate??(!!t&&!t.activity));
  $('list-editor').hidden=!!t;
  editing=t?.id??null;tab('tasks');say('');$('task-more').open=false;$('task-form').hidden=false;
  $('editor-title').textContent=t?'Параметры задачи':'Новая задача';
  put('task-title',t?.title);put('task-goal',t?.goal);put('task-remaining',t?.remaining);put('task-due-date',t?.due?.date);
  put('task-due-time',t?.due?.time!=null&&t.due.time!==1439?fmt(t.due.time):'');put('task-min',t?.min);put('task-max',t?.max);
  put('task-cognitive',t?.rate?.cognitive);put('task-physical',t?.rate?.physical);
  put('task-windows',t?.rawWindows??t?.windows?.map(w=>w.date+' '+rangeText(w)).join('\n'));
  $('task-urgent').checked=!!t?.urgent;$('task-movable').checked=t?.movable!==false;
  $('save-draft').hidden=t?.status==='active';$('task-sample').hidden=!state.demo;
  $('activate-task').textContent=t?.status==='active'?'Сохранить и пересчитать':'Подобрать время';
  $('task-errors').textContent='';TaskEditor.init();TaskFlow.reset();loadSummary();
}
function collectTask(status,id=TaskFlow.id()){
  const prev=taskBy(editing), date=$('task-due-date').value,time=minute($('task-due-time').value)??(date?1439:null), rawWindows=$('task-windows').value;
  const w=parts(rawWindows,true);
  const value={id:prev?.id??id??uid(),guided:TaskFlow.guided(),title:$('task-title').value.trim(),goal:$('task-goal').value.trim(),status,remaining:TaskEditor.minutes(),min:numeric('task-min'),max:numeric('task-max'),rate:levels(numeric('task-cognitive'),numeric('task-physical')),due:date||$('task-due-time').value?{date,time}:null,windows:w.ranges,rawWindows,movable:$('task-movable').checked,urgent:$('task-urgent').checked};
  value.activity=$('activity').value.trim().toLowerCase()||EnergyUI.activity(value.rate)||value.title.toLowerCase();
  value.manualRate=$('task-form').dataset.manualRate==='true';
  return {value, windowErrors:w.errors};
}
function replaceTask(t){const i=state.tasks.findIndex(x=>x.id===t.id);if(i<0)state.tasks.push(t);else state.tasks[i]=t;editing=t.id;}
function cutoff(){return point(state.from.date,state.from.time);}
function fillSettings(){
  put('from-date',state.from.date);put('from-time',fmt(state.from.time));put('to-date',state.to);
  put('day-date',state.from.date);put('fixed-date',state.from.date);globalThis.EventUI?.reset();fillDay();
}
function fillDay(){
  const date=$('day-date').value;if(!date)return;
  const d=obj(date)??makeDay(date);
  put('day-cognitive',d.levels.cognitive);put('day-physical',d.levels.physical);
  for(const r of state.resources)put('min-'+r.id,r.min);
  for(const k of ['windows','rest','reserve'])put('day-'+k,dayText(d[k]));
  globalThis.FriendlyConditions?.render($('friendly-conditions'),state);
}
function replaceDay(d){const i=state.days.findIndex(x=>x.date===d.date);if(i<0)state.days.push(d);else state.days[i]=d;state.days.sort((a,b)=>a.date.localeCompare(b.date));}


document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
$('new-task').onclick=$('add-urgent').onclick=()=>editTask();
$('close-task').onclick=()=>{$('task-form').hidden=true;editing=null;};
$('task-form').onsubmit=e=>e.preventDefault();
$('save-draft').onclick=()=>{
  const {value}=collectTask('draft');if(!value.title){$('task-errors').textContent='Для черновика укажи название.';return;}
  replaceTask(value);store();renderTasks();$('editor-title').textContent='Черновик сохранён';say('Черновик не изменил расписание.');
};
$('task-sample').onclick=()=>{
  if(!$('task-title').value.trim())put('task-title','Срочно: исправить презентацию');
  if(!$('task-goal').value.trim())put('task-goal','Отправить готовую версию');
  put('task-remaining',90);put('task-min',30);put('task-max',60);put('task-due-date','2026-12-11');put('task-due-time','19:00');
  put('task-cognitive',10);put('task-physical',4);
  put('task-windows','2026-12-10 18:00–19:00\n2026-12-11 18:00–19:00');
  $('task-urgent').checked=true;$('task-movable').checked=true;$('task-more').open=false;
  $('task-errors').textContent='';TaskEditor.init();TaskFlow.reset();loadSummary();
};
$('activate-task').onclick=()=>{
  const {value:t,windowErrors}=collectTask('active');
  if(!t.title){$('task-errors').textContent='Укажи название задачи.';$('task-title').focus();return;}
  t.inputIssues=windowErrors;
  const hadActive=taskBy(editing)?.status==='active';
  const errs=Engine.validateTask(t,state);
  if(t.remaining===0)t.inputIssues.push('Нулевой остаток возможен только после отметки факта.');
  if(errs.length){
    TaskEditor.showErrors(t,windowErrors);
    if(hadActive&&t.remaining===0)t.remaining=taskBy(editing).remaining;
    t.status=hadActive?'active':'draft';replaceTask(t);store();renderTasks();
    if(hadActive){proposal=Engine.plan(state);store();renderPlan();}
    $('task-errors').textContent=TaskEditor.errorText(t,errs);$('task-errors').scrollIntoView({block:'center'});
    say(hadActive?'Обязательство не удалено; план не подтверждён.':'Неполная задача сохранена как черновик.');
    return;
  }
  const isNew=!editing;
  replaceTask(t);$('task-form').hidden=true;editing=null;
  propose('Задача учтена. Проверь переносы и сохрани решение.');say('');
  if(isNew&&local)AndroidMetrics.event('personal_task_created');
};
$('suggest-plan').onclick=()=>propose();
$('accept-plan').onclick=()=>{
  if(proposal&&state.timer&&!proposal.sessions.some(s=>slotId(s)===state.timer.key)){say('Сначала заверши занятие по таймеру.');return;}
  if(!proposal||proposal.unstable||proposal.days.some(d=>d.fixedConflicts.length))return;
  const changes=changeList(proposal);
  const recommendation=!!state.profile&&!state.demo&&state.learnEnergy===true&&proposal.forecast&&changes.length>0&&state.pendingEnergyRecommendation===true;
  if(recommendation){
    const previous=state.sessions;
    const retained=(state.recommendedSessions||[]).filter(key=>proposal.sessions.some(s=>slotId(s)===key));
    state.recommendedSessions=[...new Set([...retained,...proposal.sessions.filter(s=>!previous.some(old=>same(old,s))).map(slotId)])];
  }
  delete state.pendingEnergyRecommendation;
  state.history.push({date:state.from.date,accepted:true,changes,energy:proposal.forecast?{forecast:proposal.forecast,adjustments:proposal.adjustments}:null});
  state.sessions=clone(proposal.sessions);
  const added=state.sessions.find(s=>future(s)&&state.history.at(-1).changes.some(c=>c.taskId===s.taskId));
  if(added)ScheduleTimeline.select($('visual-schedule'),added.date);
  state.rejected=clone(proposal.conflicts);
  state.issues=[...proposal.warnings,...proposal.days.flatMap(d=>d.fixedConflicts.map(x=>dstr(d.date)+': '+x))];
  window.scrollTo(0,0);
  LaunchDemo.reach('plan_accepted');
  saveClear('План сохранён.'+(state.rejected.length||state.issues.length?' Проверь ограничения.':''));
  if(recommendation&&local)AndroidMetrics.event('recommendation_accepted');
};
$('reject-plan').onclick=()=>{
  if(!proposal)return;
  const rejected=[...proposal.conflicts];
  for(const t of state.tasks.filter(x=>x.status==='active'&&x.remaining>0&&!state.sessions.some(s=>s.taskId===x.id&&future(s)))){
    if(!rejected.some(c=>c.taskId===t.id))rejected.push({taskId:t.id,reason:'Вне ранее принятого плана; предложение отклонено.'});
  }
  state.history.push({date:state.from.date,accepted:false,changes:changeList(proposal)});
  state.rejected=rejected;
  state.issues=[...proposal.warnings,...proposal.days.flatMap(d=>d.fixedConflicts.map(x=>dstr(d.date)+': '+x))];
  window.scrollTo(0,0);
  const recommendation=state.pendingEnergyRecommendation===true;
  delete state.pendingEnergyRecommendation;
  saveClear('Предложение отклонено. Прежний план и резерв сохранены.');
  if(recommendation&&local)AndroidMetrics.event('recommendation_declined');
};
$('period-form').onsubmit=e=>{
  e.preventDefault();const d=$('from-date').value,t=minute($('from-time').value),end=$('to-date').value;
  if(!validIso(d)||!validIso(end)||t==null||end<d||plusDays(d,61)<end){say('Укажи корректный период: максимум 62 дня.');return;}
  const old=state.from;
  const advancing=point(d,t)>point(old.date,old.time);
  if(advancing){
    const checked=Engine.plan(state);
    const invalid=state.sessions.some(s=>point(s.date,s.start)>=point(old.date,old.time)&&point(s.date,s.start)<point(d,t)&&!checked.sessions.some(x=>same(x,s)));
    if(invalid){say('Сначала устрани конфликты в прежних днях: пересчитай и прими переносы. Дата не изменена.');return;}
  }
  state.from={date:d,time:t};state.to=end;state.rolling=false;
  for(const day of dates(d,end))if(!obj(day))replaceDay(state.profile?templateDay(day,state.profile):makeDay(day));
  fillSettings();propose('Период обновлён. Факты и прошлые сессии сохранены.');
};
$('day-date').onchange=fillDay;
$('day-form').onsubmit=e=>{
  e.preventDefault();const date=$('day-date').value;
  if(!validIso(date)||date<state.from.date||date>state.to){say('Выбери дату внутри текущего горизонта.');return;}
  const d=clone(obj(date)??makeDay(date)),configs=['windows','rest','reserve'].map(k=>[k,parts($('day-'+k).value)]);
  const errs=configs.flatMap(([,w])=>w.errors),mins=[numeric('min-cognitive'),numeric('min-physical')];
  if(errs.length||mins.some(v=>!Number.isFinite(v)||v<0)){say(errs.join(' ')||'Каждому ресурсу нужен неотрицательный минимум.');return;}
  if(state.profile&&date===state.from.date){d.measuredAt=state.from.time;d.measureKind='manual';}
  d.manualLevels=true;
  configs.forEach(([k,w])=>d[k]=w.ranges);d.levels=levels(numeric('day-cognitive'),numeric('day-physical'));
  state.resources.forEach((r,i)=>r.min=mins[i]);replaceDay(d);propose('Условия сохранены; план пересчитан без изменения сроков.');
};
$('fixed-form').onsubmit=e=>{
  e.preventDefault();const date=$('fixed-date').value,start=minute($('fixed-start').value),end=minute($('fixed-end').value),title=$('fixed-title').value.trim();
  if(!validIso(date)||date<state.from.date||date>state.to||start==null||end==null||end<=start||point(date,start)<cutoff()||!title){say('Проверь название, дату и интервал в доступном будущем.');return;}
  const day=clone(obj(date)??makeDay(date));day.fixed.push({id:uid(),title,start,end,cost:levels(numeric('fixed-cognitive'),numeric('fixed-physical'))});
  replaceDay(day);put('fixed-title','');globalThis.EventUI?.reset();propose('Событие сохранено. Проверь дефицит и последствия для остальных задач.');
};
$('fact-session').onchange=()=>{
  const s=state.sessions.find(x=>slotId(x)===$('fact-session').value);
  $('before-box').open=false;
  ResultUI.reset(s);
  for(const id of ['pre-cognitive','pre-physical','elapsed'])put(id,'');
  $('before-type').textContent=s?'Вид занятия: '+(taskBy(s.taskId)?.activity||taskBy(s.taskId)?.title):'';
  if(s&&state.profile)EnergyUI.useBefore(s);
  if(s){put('fact-date',s.end===1440?plusDays(s.date,1):s.date);put('fact-time',s.end===1440?'00:00':fmt(s.end));put('fact-minutes','');Today.fill(s);}
};
$('fact-section').onsubmit=e=>{
  e.preventDefault();const error=$('fact-error');error.textContent='';
  const key=$('fact-session').value,s=state.sessions.find(x=>slotId(x)===key),t=taskBy(s?.taskId);
  const date=$('fact-date').value,time=minute($('fact-time').value),minutes=numeric('fact-minutes');
  const actual=levels(numeric('fact-cognitive'),numeric('fact-physical'));
  if(!s||!t||state.facts.some(f=>f.key===key)){error.textContent='Выбери сессию без фактической отметки.';return;}
  const plannedEnd=s.end===1440?point(plusDays(s.date,1),0):point(s.date,s.end);
  const quick=$('done-dialog').open&&$('done-dialog').dataset.key===key;
  const earlier=quick&&state.profile&&date===isoToday()&&time!=null&&point(date,time)<plannedEnd;
  if(!validIso(date)||time==null||(point(date,time)<plannedEnd&&!earlier&&!Today.early(key,date,time))){error.textContent='Фактическая отметка должна быть не раньше конца сессии.';return;}
  if(!Number.isInteger(t.remaining)||t.remaining<0||!Number.isInteger(minutes)||minutes<0||minutes>t.remaining){error.textContent='Укажи целое число минут от 0 до остатка. Если объём работы изменился, сначала явно уточни остаток задачи.';return;}
  if(Object.values(actual).some(v=>!Number.isFinite(v)||v<0)){error.textContent='Укажи фактическое состояние по двум шкалам.';return;}
  if(state.profile){
    const now=new Date();
    if(point(date,time)>point(isoToday(),now.getHours()*60+now.getMinutes())){
      error.textContent='Занятие ещё не закончилось. Отметь результат после него.';return;
    }
  }
  const before=levels(numeric('pre-cognitive'),numeric('pre-physical'));
  if(quick&&PersonalEnergy.valid(before)&&numeric('elapsed')==null&&minutes>0&&minutes<=240)put('elapsed',minutes);
  const elapsed=numeric('elapsed');
  const paired=!!state.profile&&!(quick&&minutes===0)&&(elapsed!=null||Object.values(before).some(v=>v!=null));
  if(paired&&(!PersonalEnergy.valid(before)||!Number.isInteger(elapsed)||elapsed<1||elapsed>240||!PersonalEnergy.valid(actual))){
    $('before-box').open=true;error.textContent='Укажи обе оценки до и после от 0 до 100 и длительность 1–240 минут или очисти дополнительные поля.';return;
  }
  state.facts.push({key,taskId:t.id,date,time,minutes,planned:s.end-s.start,levels:actual,excluded:$('exclude-fact').checked,
    ...(paired?{before,elapsed,activity:t.activity||t.title.toLowerCase()}: {})});
  for(const id of ['pre-cognitive','pre-physical','elapsed'])put(id,'');
  $('before-box').open=false;$('before-type').textContent='';
  $('exclude-fact').checked=false;
  const finished=$('finish-task').checked&&minutes>0;
  t.remaining=finished?0:t.remaining-minutes;
  if(finished)state.facts.at(-1).finished=true;
  if(t.remaining>0&&(t.guided||t.min===Math.min(t.remaining+minutes,15)&&t.max===Math.min(t.remaining+minutes,60))){
    t.min=Math.min(t.min,t.remaining,15);
    t.max=Math.min(t.max,t.remaining);
    t.guided=true;
  }
  if(point(date,time)>cutoff())state.from={date,time};
  if(state.profile){
    advance();
    const day=obj(state.from.date);
    if(day&&date===state.from.date&&(!day.measuredAt||day.measuredAt<=time)){
      day.originalLevels??=clone(day.levels);
      day.levels=clone(actual);day.measuredAt=time;day.measureKind='fact';
    }
  }
  Today.complete(key,s,date,time);
  if(earlier&&state.sessions.includes(s)){
    state.sessions=state.sessions.filter(x=>x!==s);
    state.facts.at(-1).key=key+'/ended/'+Date.now();
  }
  if(quick)$('done-dialog').close();
  let removed=0;
  if(t.remaining===0){
    state.sessions=state.sessions.filter(x=>{
      if(x.taskId!==t.id||x===s||point(x.date,x.end)<=cutoff())return true;
      removed++;return false;
    });
    state.rejected=state.rejected.filter(r=>r.taskId!==t.id);
  }
  if(date>state.to){state.to=date;if(!obj(date))replaceDay(makeDay(date));}
  $('fact-session').value='';put('fact-minutes','');put('fact-cognitive','');put('fact-physical','');
  proposal=Engine.plan(state);
  if(state.profile&&proposal.complete&&!proposal.warnings.length&&!changeList(proposal).length&&!proposal.days.some(d=>d.fixedConflicts.length))proposal=null;
  store();render();say('');tab(state.profile?'plan':'facts');TaskFlow.receipt(t,minutes,removed);
  if(local&&minutes>0)AndroidMetrics.event((state.recommendedSessions||[]).includes(key)?'planned_session_done_recommended':'planned_session_done');
};
// Personal onboarding and feedback. Keep the two schedules isolated on this device.
const profileKey=demo=>KEY+(demo?'-example':'-personal');
function templateDay(date,profile){
  const day=makeDay(date);
  const weekend=[0,6].includes(new Date(date+'T00:00:00Z').getUTCDay());
  day.windows=profile.weekends&&weekend?[]:[iv(profile.start,profile.end)];
  day.rest=clone(profile.rest);
  day.template=true;day.levels=levels(profile.energy,profile.energy);
  return day;
}
function advance(){
  if(!state.profile||state.demo)return false;
  const now=new Date(),date=isoToday(),time=now.getHours()*60+now.getMinutes();
  if(point(date,time)<=cutoff())return false;
  const changed=date!==state.from.date;
  state.from={date,time};
  if(state.rolling!==false||state.to<date)state.to=plusDays(date,13);
  for(const d of dates(date,state.to))if(!obj(d))replaceDay(templateDay(d,state.profile));
  return changed;
}
function switchProfile(demo,created){
  if(launchDemo&&!demo){location.assign(location.pathname);return;}
  if(!created&&demo===state.demo){
    if(!demo){tab('plan');return;}
    if(!confirm('Начать учебный пример заново? Удалятся только учебные записи.'))return;
    created=fresh(true);
  }
  let other;
  try{
    other=created||JSON.parse(planStorage.getItem(profileKey(demo))||'null');
    if(!other&&!demo){$('setup').showModal();return;}
    planStorage.setItem(profileKey(state.demo),JSON.stringify(state));
  }catch{say('Не удалось сохранить текущий план. Проверь доступ к хранилищу браузера.');return;}
  state=other||fresh(demo);CalendarImport.normalize(state);editing=null;AndroidMetrics.sync(state);
  document.querySelectorAll('form').forEach(f=>f.reset());$('task-form').hidden=true;
  const changed=advance();
  proposal=state.pending||changed?Engine.plan(state):null;
  store();fillSettings();render();tab('plan');say('');
  if(created&&!demo)editTask();
}
$('setup-close').onclick=()=>$('setup').close();
$('setup-form').onsubmit=e=>{
  e.preventDefault();
  const start=minute($('work-start').value),end=minute($('work-end').value),pause=parts($('work-break').value);
  if(start==null||end==null||start>=end||pause.errors.length||!pause.ranges.length){
    $('setup-error').textContent='Проверь часы работы и перерыв, например 13:00–14:00.';return;
  }
  const personal=fresh(false);
  personal.profile={start,end,weekends:$('weekends').checked,energy:numeric('base-energy'),rest:pause.ranges};
  personal.adapt=$('allow-rhythm').checked;personal.learnEnergy=$('allow-energy').checked;
  personal.to=plusDays(personal.from.date,13);
  personal.days=dates(personal.from.date,personal.to).map(d=>templateDay(d,personal.profile));
  CalendarImport.take(personal);
  $('setup').close();switchProfile(false,personal);
};
$('reset-demo').onclick=()=>switchProfile(true);
$('blank-week').onclick=()=>switchProfile(false);
$('review-plan').onclick=()=>tab('plan');
function renderFlow(){
  const initial=state.demo&&!state.history.length&&!state.facts.length&&!proposal;
  const personal=!state.demo;
  const rhythm=Engine.rhythm(state);
  $('review-plan').hidden=!proposal;
  $('plan-heading').textContent=proposal?'Проверь изменения':personal?'Мой план':'Учебный план';
  const add=$('add-urgent');
  $('plan-heading').parentElement.parentElement.append(add);
  add.hidden=!!proposal;
  add.textContent=initial?'Добавить задачу в пример':'Добавить задачу';
  add.classList.toggle('primary',!initial);
  $('suggest-plan').hidden=!!proposal||initial;
  $('flow').innerHTML=proposal?'':initial?
    '<h3>Составь свой первый план</h3><p>Задай рабочие часы и добавь дело. Я предложу время с учётом перерывов и нагрузки.</p><button class="primary" id="start-own">Перейти к своему плану →</button>':
    '<button id="show-rhythm">'+(personal?(rhythm.enabled?(rhythm.best?'Подбор по истории · '+rhythm.best.name:'Подбор по истории · дней с итогами: '+rhythm.days):'Настроить подбор по истории'):'Открыть личный план')+' →</button>';
  if($('start-own'))$('start-own').onclick=()=>switchProfile(false);
  if(initial)add.classList.add('primary');
  if($('show-rhythm'))$('show-rhythm').onclick=()=>personal?tab('analytics'):switchProfile(false);
  $('why-plan').textContent=proposal?.preferred&&proposal.matched?
    'По твоим итогам лучшее время — '+proposal.preferred.name.toLowerCase()+' ('+proposal.preferred.percent+'% плана за '+proposal.preferred.days+' дн.). На это время приходится '+proposal.matched+' мин новых занятий.':
    proposal?'Выбери удобное время. План изменится после подтверждения.':'';
}
function renderRhythm(){
  const r=Engine.rhythm(state);
  const text=state.demo?'Учебные отметки не влияют на личное расписание.':
    !r.comparable?'Отмечай итоги в разное время дня. Через неделю сможем сравнить.':
    !r.best?'Пока ты справляешься примерно одинаково в любое время.':
    r.best.name+' — выполнено в среднем '+r.best.percent+'% плана.'+(r.enabled?' Будем чаще предлагать это время.':' Подбор по истории выключен.');
  $('rhythm').innerHTML='<h2>Когда тебе легче работать?</h2><p>'+text+'</p>'+
    (state.demo?'<button id="own-rhythm">Перейти к своему плану</button>':
    '<div><small>Выполнение плана за 90 дней</small>'+r.rows.map(b=>'<div class="band"><span>'+b.name+'<small> '+b.days+' дн.</small></span><progress aria-label="'+b.name+'" value="'+(b.percent??0)+'" max="100"></progress><b>'+(b.percent==null?'—':b.percent+'%')+'</b></div>').join('')+'</div>'+
    '<label class="check"><input type="checkbox" id="use-history" '+(r.enabled?'checked':'')+'> Учитывать мой ритм при подборе времени</label>'+
    (r.enabled&&r.best?'<button id="apply-rhythm" class="primary">Проверить план с учётом ритма</button>':'')+
    '<details><summary>Как это считается?</summary><p>За 90 дней смотрим, когда ты чаще успеваешь сделать всё. Утро до 12, день до 17, потом вечер.</p><p>Сначала учитываем сроки и перерывы.</p></details>');
  if($('apply-rhythm'))$('apply-rhythm').onclick=()=>{
    if(!state.tasks.some(t=>t.status==='active'&&t.remaining>0)){editTask();return;}
    propose('Учтён твой ритм. Сроки и отдых остаются в приоритете.');
  };
  if($('own-rhythm'))$('own-rhythm').onclick=()=>switchProfile(false);
  if($('use-history'))$('use-history').onchange=e=>{
    state.adapt=e.target.checked;propose(state.adapt?'Подбор по истории включён.':'Подбор по истории выключен.');
  };
}
function loadSummary(){
  const a=numeric('task-cognitive'),b=numeric('task-physical');
  TaskEditor.paint();TaskFlow.queue();
  for(const el of document.querySelectorAll('[data-load]'))el.setAttribute('aria-pressed',String(el.dataset.load===a+','+b));
}
function autoLengths(){
  const n=TaskEditor.minutes();
  if(n>0&&TaskEditor.mode()!=='custom'){
    const full=TaskEditor.mode()==='full';
    put('task-min',full?n:Math.min(n,15));put('task-max',full?n:Math.min(n,60));
  }
  loadSummary();
}
$('task-remaining').oninput=autoLengths;
for(const el of document.querySelectorAll('[data-load]'))el.onclick=()=>{
  $('task-form').dataset.manualRate='false';
  const [a,b]=el.dataset.load.split(',');
  put('task-cognitive',a);put('task-physical',b);autoLengths();
};
for(const id of ['task-min','task-max','task-cognitive','task-physical'])$(id).oninput=()=>{
  if(id==='task-min'||id==='task-max')TaskEditor.custom();
  if(id==='task-cognitive'||id==='task-physical')$('task-form').dataset.manualRate='true';
  loadSummary();
};
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-day-settings'))tab('settings');
  if(b.dataset.done)return PlannerTools.openDone(b.dataset.done);
  if(b.dataset.slot)openSession(b.dataset.slot,b.hasAttribute('data-cancel'));
  const edit=b.dataset.edit;
  if(edit){
    const t=taskBy(edit);
    if(t.status==='cancelled'){
      t.status='active';
      propose('Задача снова в работе. Проверь предложенное время.');
    }else editTask(t);
  }
  const drop=b.dataset.dropFixed;
  if(drop){
    for(const d of state.days)d.fixed=d.fixed.filter(f=>f.id!==drop);
    propose('Фиксированное событие убрано. Проверь новый вариант.');
  }
});
$('reload').onclick=()=>location.reload();
$('stale').oncancel=e=>e.preventDefault();
window.addEventListener('storage',e=>{
  if((e.key===KEY||e.key===null)&&!$('stale').open)$('stale').showModal();
});
function openSession(key,cancelOnly=false,preferred=null){
  if(state.timer?.key===key){tab('plan');say('Сначала заверши занятие в разделе «Сегодня».');return;}
  const s=state.sessions.find(x=>slotId(x)===key);
  const t=taskBy(s?.taskId);
  if(!s||!t||t.status!=='active'||point(s.date,s.start)<cutoff())return;
  const dialog=$('session-menu'),auto=Engine.replacement(state,s);
  const label=r=>slotLabel(r.next)+(r.reserve?' · резерв '+r.reserve+' мин':'');
  $('session-name').textContent=t.title;
  $('session-time').textContent=slotLabel(s);
  $('other-parts').replaceChildren();
  const parts=state.sessions.filter(x=>x.taskId===s.taskId&&point(x.date,x.start)>=cutoff());
  if(parts.length>1){
    const select=document.createElement('select');
    select.setAttribute('aria-label','Выбрать часть задачи');
    parts.forEach((part,i)=>select.add(new Option('Часть '+(i+1)+' · '+slotLabel(part),slotId(part))));
    select.value=key;
    select.onchange=()=>openSession(select.value,cancelOnly);
    $('other-parts').append(select);
  }
  $('move-options').hidden=cancelOnly||t.movable===false;
  $('move-note').hidden=cancelOnly;
  $('move-auto').hidden=!auto;
  $('move-auto').textContent=auto?'Перенести на '+label(auto):'';
  $('move-note').textContent=t.movable===false?'Перенос запрещён в условиях задачи.':
    auto?'Другие занятия останутся на своих местах.':'Позже до срока нет подходящего окна. Можно проверить более раннее время.';
  $('manual-move').open=!cancelOnly&&t.movable!==false;
  $('move-error').textContent='';
  put('move-date',s.date);put('move-time',fmt(s.start));
  if($('manual-move').open)PlannerTools.calendar(s,preferred);
  $('session-result').hidden=cancelOnly;
  $('session-result').onclick=()=>PlannerTools.openDone(key);
  $('session-close').onclick=()=>dialog.close();
  if(!dialog.open)dialog.showModal();
  $('move-auto').onclick=()=>{if(auto)apply('move',auto);};
  $('move-picked').onclick=()=>{
    const start=minute($('move-time').value);
    const choice=start==null?null:Engine.replacement(state,s,{date:$('move-date').value,start});
    if(!choice){$('move-error').textContent='Время не подходит. Проверь окно задачи, срок, занятость и запас сил.';return;}
    if(choice.reserve&&!confirm('Использовать '+choice.reserve+' мин резерва?'))return;
    apply('move',choice);
  };
  $('skip-session').onclick=()=>apply('skip');
  $('cancel-task').onclick=()=>apply('cancel');
  function apply(mode,choice){
    const saved=clone(state),cancel=mode==='cancel';
    if(cancel&&state.sessions.some(x=>x.taskId===t.id&&slotId(x)===state.timer?.key)){$('move-error').textContent='Сначала заверши занятие по таймеру.';return;}
    const removed=state.sessions.filter(x=>cancel?x.taskId===t.id&&point(x.date,x.start)>=cutoff():same(x,s));
    state.sessions=state.sessions.filter(x=>!removed.includes(x));
    if(choice){
      state.sessions.push(choice.next);
      state.sessions.sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start);
    }
    if(cancel){
      t.status='cancelled';
      state.rejected=state.rejected.filter(x=>x.taskId!==t.id);
    }else if(!choice){
      state.rejected=state.rejected.filter(x=>x.taskId!==t.id);
      state.rejected.push({taskId:t.id,reason:'Снято с плана '+(s.end-s.start)+' мин. Пересчитай план, чтобы найти другое время.'});
    }
    const action=cancel?'Задача отменена':choice?'Занятие перенесено':'Занятие снято с плана';
    const reason=removed.map(slotLabel).join(', ')+(choice?' → '+label(choice):'');
    state.history.push({action,date:state.from.date,accepted:true,changes:[{title:t.title,reason}]});
    if(editing===t.id){$('task-form').hidden=true;editing=null;}
    dialog.close();
    ScheduleTimeline.select($('visual-schedule'),choice?.next.date??s.date);
    if(proposal)proposal=Engine.plan(state);
    store();render();say('');
    undoState=saved;
    $('undo-text').textContent=choice?'Перенесено на '+label(choice):action;
    $('undo-panel').hidden=false;
  }
}
$('dismiss-undo').onclick=()=>{undoState=null;$('undo-panel').hidden=true;};
$('undo-session').onclick=()=>{
  if(!undoState)return;
  state=undoState;
  proposal=state.pending?Engine.plan(state):null;
  store();render();say('Изменение отменено.');
};
ResultUI.init();
EnergyUI.init();
const importAdjusted=CalendarImport.normalize(state);
const rolled=advance();
if(state.pending||rolled||importAdjusted)proposal=Engine.plan(state);
if(rolled||importAdjusted)store();
setInterval(()=>{
  if(!state.profile||document.hidden||$('stale').open||document.querySelector('dialog[open]'))return;
  const now=new Date(),when=point(isoToday(),now.getHours()*60+now.getMinutes());
  if(isoToday()>state.from.date||state.sessions.some(s=>future(s)&&point(s.date,s.end)<=when)){
    advance();renderPlan();renderFacts();
    if(!state.timer&&state.tasks.some(t=>t.status==='active'&&t.remaining>0)){
      proposal=Engine.plan(state);store();renderPlan();
    }
  }
},60000);
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&!$('stale').open&&state.profile&&isoToday()>state.from.date){
    advance();propose('Новый день. Проверь обновлённое расписание.');fillSettings();
  }
});
Alternatives.init();CalendarImport.init();Today.init();AndroidMetrics.init(state);fillSettings();render();tab('plan',false);
if(!local)say('Не удалось восстановить локальные данные.');
if(launchDemo||LaunchDemo.native)LaunchDemo.init({
  personal:location.pathname,
  hasWork:()=>!!(proposal||state.history.length||state.tasks.some(t=>t.urgent)),
  suggest:()=>{
    if(proposal)return;
    editTask();
    $('task-sample').click();
    $('activate-task').click();
  }
});
globalThis.WeekExample?.start();

