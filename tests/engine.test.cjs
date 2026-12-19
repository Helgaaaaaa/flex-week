const assert = require('node:assert/strict');
const test = require('node:test');
const {plan,validateTask,formatTime}=require('../www/engine.js');
const R=[{id:'focus',title:'Когнитивный',min:20},{id:'body',title:'Физический',min:20}];
const work=(start=1080,end=1140)=>({start,end});
const D=(n,opts={})=>({date:'2026-12-'+n,windows:[work()],fixed:[],rest:[],reserve:[],levels:{focus:40,body:40},...opts});
const S=(days,tasks=[],sessions=[])=>({resources:R,days,tasks,sessions,facts:[],from:{date:days[0].date,time:960},to:'2026-12-31'});
const w=(n,start=1080,end=1140)=>({date:'2026-12-'+n,start,end});
const task=(id,remaining,min,max,due,rate,windows,extra={})=>({id,title:id,remaining,min,max,status:'active',movable:true,
  due:{date:'2026-12-'+due,time:1140},rate,windows,urgent:false,...extra});
const U=()=>task('U',90,30,60,11,{focus:10,body:4},[w(10),w(11)],{urgent:true});
const A=()=>task('A',60,60,60,15,{focus:12,body:4},[w(10),w(14)]);
const Aold={taskId:'A',date:'2026-12-10',start:1080,end:1140};
const count=(p,id)=>p.sessions.filter(s=>s.taskId===id).reduce((n,s)=>n+s.end-s.start,0);
const ac1=()=>S([D('09',{windows:[]}),D(10),D(11),D(14)],[A(),U()],[Aold]);

test('AC-01: черновик не планируется, включение U размещает все 90 минут и переносит A',()=>{
  let model=ac1();
  const draft={id:'U',title:'U',status:'draft'};
  model.tasks[1]=draft;
  assert.deepEqual(validateTask(draft,model),[]);
  assert.deepEqual(plan(model).sessions,[Aold]);
  assert.equal(model.tasks[1].rate,undefined);
  model.tasks[1]=U();
  const untouched=JSON.stringify(model), p=plan(model);
  assert.equal(JSON.stringify(model),untouched,'предложение не записывает факт, сессии и сроки');
  assert.equal(p.complete,true);
  assert.equal(count(p,'U'),90);
  assert.equal(count(p,'A'),60);
  assert.equal(p.sessions.find(s=>s.taskId==='A').date,'2026-12-14');
  assert(p.sessions.filter(s=>s.taskId==='U').every(s=>[10,11].includes(+s.date.slice(-2))&&s.end<=1140));
  assert(p.days.every(d=>d.remaining.focus>=20&&d.remaining.body>=20));
});
test('AC-02: форс-мажор на пятничное окно оставляет дефицит 30 минут',()=>{
  const model=ac1();
  model.sessions=plan(model).sessions;
  model.days.find(d=>d.date==='2026-12-11').fixed.push({id:'F',title:'Форс-мажор',...work(),cost:{focus:0,body:0}});
  const p=plan(model);
  assert.equal(p.complete,false);
  assert.equal(count(p,'U'),60);
  assert.equal(count(p,'A'),60);
  assert.equal(p.conflicts.find(x=>x.taskId==='U').missingMinutes,30);
  assert.equal(p.sessions.find(s=>s.taskId==='A').date,'2026-12-14');
  assert(p.sessions.every(s=>s.date!=='2026-12-11'));
  assert.equal(model.tasks.find(t=>t.id==='U').remaining,90);
  assert.deepEqual(model.tasks.find(t=>t.id==='U').due,{date:'2026-12-11',time:1140});
});
test('AC-03: время есть, когнитивного ресурса нет; равенство минимуму допустимо',()=>{
  const model=S([D(10,{levels:{focus:25,body:80}})],[task('B',60,60,60,10,{focus:15,body:5},[w(10)])]);
  let p=plan(model);
  assert.equal(count(p,'B'),0);
  assert.equal(p.conflicts[0].code,'resource');
  assert.match(p.conflicts[0].reason,/Когнитивный/);
  model.days[0].levels.focus=35;
  p=plan(model);
  assert.equal(count(p,'B'),60);
  assert.equal(p.days[0].remaining.focus,20);
  assert.equal(p.days[0].remaining.body,75);
});
test('AC-04: граница дня не превращает прошедший блок в факт или уменьшение остатка',()=>{
  const B=task('B',120,30,60,11,{focus:5,body:4},[w(10),w(11)]);
  const old={taskId:'B',...w(10,1080,1110)};
  const model=S([D(10),D(11)],[B],[old]);
  model.from={date:'2026-12-11',time:600};
  const p=plan(model);
  assert(p.sessions.some(s=>JSON.stringify(s)===JSON.stringify(old)));
  assert.equal(p.proposedMinutes,60);
  assert.equal(p.conflicts[0].missingMinutes,60);
  assert.equal(B.remaining,120);
  assert.deepEqual(model.facts,[]);
});
test('AC-05: предложенный резерв виден и не расходуется в сохранённом состоянии',()=>{
  const model=S([D(11,{reserve:[work(1080,1110)],rest:[work(1110,1140)]})],[
    task('C',30,30,30,11,{focus:10,body:4},[w(11,1080,1110)],{due:{date:'2026-12-11',time:1110}}),
  ]);
  const snapshot=JSON.stringify(model),first=plan(model);
  assert.equal(first.complete,true);
  assert.equal(first.days[0].reserveMinutes,30);
  assert.equal(first.days[0].reserveUsed,30);
  assert.equal(first.days[0].reserveRemaining,0);
  assert.deepEqual(first.days[0].remaining,{focus:35,body:38});
  assert.deepEqual(first.sessions,[{taskId:'C',...w(11,1080,1110)}]);
  assert.equal(JSON.stringify(model),snapshot);
  assert.deepEqual(plan(model),first);
  assert.equal(model.sessions.length,0);
});
test('Неизвестный расход и состояние не заменяются нулём/100',()=>{
  const model=S([D(10,{levels:{focus:35,body:80}})],[task('B',60,60,60,10,{focus:null,body:5},[])]);
  let p=plan(model);
  assert.equal(p.conflicts[0].code,'unknown');assert.equal(p.complete,false);
  model.tasks[0].rate.focus=0;
  model.days[0].levels.focus=null;
  p=plan(model);
  assert.equal(p.conflicts[0].code,'unknown');assert.equal(p.days[0].remaining.focus,null);
  assert.equal(formatTime(1440),'24:00');
});
test('Пересечение фиксированных событий остаётся явным, защищённый отдых не меняется',()=>{
  const fixed=[{id:'a',title:'Первое',...work(960,1120),cost:{focus:0,body:0}},{id:'b',title:'Второе',...work(1110,1140),cost:{focus:0,body:0}}];
  const model=S([D(10,{fixed,rest:[work(1130,1140)]})],[]);
  const p=plan(model);
  assert.equal(p.complete,false);
  assert(p.warnings.some(x=>x.includes('Пересечение фиксированных событий')));
  assert(p.warnings.some(x=>x.includes('пересекается с защищённым отдыхом')));
  assert.equal(model.days[0].rest[0].start,1130);
});
test('Фиксированная сессия сохраняется, невместившееся обязательство явно конфликтует',()=>{
  const B=task('B',60,60,60,10,{focus:1,body:1},[w(10)],{movable:false});
  const old={taskId:'B',...w(10)};
  const rest=work(1110,1140);
  const model=S([D(10,{rest:[rest]})],[B],[old]);
  const p=plan(model);
  assert.deepEqual(p.sessions,[old]);
  assert(p.warnings.some(x=>x.includes('Закреплённая сессия конфликтует')));
  assert.equal(p.complete,false);
});
test('Новую непереносимую задачу сначала можно разместить, а потом её время сохраняется',()=>{
  const B=task('B',60,60,60,10,{focus:1,body:1},[w(10)],{movable:false});
  const model=S([D(10)],[B]);
  model.sessions=plan(model).sessions;
  assert.equal(model.sessions.length,1);
  assert.deepEqual(plan(model).sessions,model.sessions);
});
test('Проверка инвариантов на разных сочетаниях длительности, окон и расхода',()=>{
  let seed=1057;
  const gen=n=>(seed=(1664525*seed+1013904223)>>>0)%n;
  for(let i=0;i<35;i++){
    const days=[10,11,12].map(j=>D(j,{windows:[work(960,1200)],rest:[work(1100,1130)],
      fixed:[{id:'fixed',title:'Встреча',start:980,end:1005,cost:{focus:3,body:1}}],
      reserve:[work(1130,1150)],levels:{focus:30+gen(20),body:30+gen(20)}}));
    const tasks=Array.from({length:5},(_,k)=>task('T'+k,20+gen(80),10+gen(20),40+gen(25),12,
      {focus:gen(30),body:gen(20)},[],{urgent:k===0}));
    const model=S(days,tasks),p=plan(model);
    for(const d of days){
      const matches=p.sessions.filter(s=>s.date===d.date);
      for(const s of matches){
        const t=tasks.find(t=>t.id===s.taskId);
        assert((s.date<t.due.date||(s.date===t.due.date&&s.end<=t.due.time))&&s.end-s.start>=t.min&&s.end-s.start<=t.max);
        assert(s.start>=960&&s.end<=1200);
        const busy=[...d.fixed,...d.rest,...matches.filter(v=>v!==s)];
        assert(busy.every(x=>s.end<=x.start||s.start>=x.end));
      }
      const totals=p.days.find(x=>x.date===d.date);
      assert(totals.remaining.focus>=20-1e-8&&totals.remaining.body>=20-1e-8);
      assert(totals.reserveUsed<=totals.reserveMinutes);
    }
    for(const t of tasks){
      assert(count(p,t.id)<=t.remaining);
      const conflict=p.conflicts.find(x=>x.taskId===t.id);
      if(conflict)assert.equal(conflict.missingMinutes,t.remaining-count(p,t.id));
    }
  }
});

test('Сокращение горизонта не дублирует принятую сессию за его границей',()=>{
  const model=S([D(10),D(14)],[A()],[{...Aold,date:'2026-12-14'}]);
  model.to='2026-12-10';
  const p=plan(model);
  assert.equal(count(p,'A'),60);
  assert.equal(p.complete,false);
  assert.match(p.warnings.join(' '),/за пределами/);
  assert.deepEqual(p.sessions,model.sessions);
});
test('Нулевая длительность новой задачи не засчитывается как выполнение',()=>{
  assert.ok(validateTask({...A(),remaining:0},ac1()).length);
});
test('Прямой перенос только внутри допустимых окон без изменения остальных сессий',()=>{
 const {replacement}=require('../www/engine.js');
 const m=ac1();m.tasks=[A()];
 assert.equal(replacement(m,Aold).next.date,'2026-12-14');
 assert.equal(replacement(m,Aold,{date:'2026-12-11',start:1080}),null);
 m.days.at(-1).levels.focus=21;
 assert.equal(replacement(m,Aold),null);
 m.days.at(-1).levels.focus=40;
 m.days.at(-1).rest=[work()];
 assert.equal(replacement(m,Aold),null);
 m.days.at(-1).rest=[];m.days.at(-1).reserve=[work()];
 assert.equal(replacement(m,Aold).reserve,60);
 m.tasks[0].movable=false;
 assert.equal(replacement(m,Aold),null);
 assert.deepEqual(m.sessions,[Aold]);
});
