const {test}=require('node:test');
const assert=require('node:assert/strict');
const {plan,rhythm}=require('../www/engine.js');
const {startBrowser}=require('./browser-harness.cjs');
function history(){
 return ['2026-12-01','2026-12-04','2026-12-08'].flatMap(date=>
 [540,1020].map(start=>({date,key:['t',date,start,start+60].join('/'),minutes:start===540?15:60,planned:60})));
}
function model(){
 const date='2026-12-09';
 return {adapt:true,from:{date,time:480},to:date,resources:[{id:'energy',min:20}],
 days:[{date,windows:[{start:540,end:1080}],levels:{energy:70}}],
 tasks:[{id:'a',status:'active',title:'Проект',remaining:60,min:60,max:60,rate:{energy:10}}],
 sessions:[],facts:history()};
}
test('Профиль: 25% утром и 100% вечером меняют время, без согласия и в демо — нет',()=>{
 const state=model();
 assert.equal(rhythm(state).best.name,'Вечер');
 assert.equal(plan(state).sessions[0].start,1020);
 assert.equal(plan({...state,adapt:false}).sessions[0].start,540);
 assert.equal(plan({...state,demo:true}).sessions[0].start,540);
});
test('Окно 90 дней, исключения, дубли и недостаточное различие',()=>{
 const state=model();
 for(const f of state.facts)if(f.minutes===15)f.minutes=55;
 assert.equal(rhythm(state).best,null);
 state.facts=history();state.facts[0].excluded=true;
 assert.equal(rhythm(state).best,null);
 state.facts=history().slice(0,4);state.facts.push(...state.facts);
 assert.equal(rhythm(state).best,null);
 state.facts=history();state.from.date='2027-04-10';
 assert.equal(rhythm(state).days,0);
});
test('Принятые занятия, отдых, минимумы и дедлайны сильнее предпочтений',()=>{
 const state=model();
 state.sessions=plan({...state,adapt:false}).sessions;
 assert.equal(plan(state).sessions[0].start,540);
 state.sessions=[];state.days[0].rest=[{start:1020,end:1080}];
 assert.equal(plan(state).sessions[0].start,540);
 state.days[0].rest=[];state.tasks[0].due={date:state.to,time:720};
 assert.equal(plan(state).sessions[0].start,540);
 state.days[0].levels.energy=25;
 assert.equal(plan(state).sessions.length,0);
});
test('Первый вход: личный план, задача по шаблону, принятие и отдельный пример',{timeout:45000},async()=>{
 const {browser,page,errors}=await startBrowser();
 try{
  page.setDefaultTimeout(6000);
  const click=id=>page.click('#'+id);
  await click('start-own');await page.click('#setup-form details summary');await click('allow-rhythm');
  await page.click('#setup-form .primary');
  await page.fill('#task-title','Мой проект');await page.fill('#task-remaining','60');
  await page.click('[data-load="10,4"]');await click('activate-task');
  assert.match(await page.innerText('#proposal-list'),/60 из 60/);
  await click('accept-plan');await page.reload();
  assert.match(await page.innerText('#next-session'),/Мой проект/);
  await click('tab-analytics');assert.equal(await page.isChecked('#use-history'),true);
  await click('tab-settings');await click('reset-demo');
  assert.match(await page.innerText('#next-session'),/Подготовить отчёт/);
  await click('tab-settings');await click('blank-week');
  assert.match(await page.innerText('#next-session'),/Мой проект/);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
