const {test}=require('node:test');
const assert=require('node:assert/strict');
const E=require('../www/personal-energy');
const {plan}=require('../www/engine');
const {startBrowser}=require('./browser-harness.cjs');
const v=(cognitive,physical)=>({cognitive,physical});
const date=i=>'2026-12-'+String(i).padStart(2,'0');
const observation=(day,kind,c,p)=>({date:date(day),kind,after:v(c,p)});
function model(){
 const days=[20,21,22].map(n=>({date:date(n),levels:v(55,55),template:true,windows:[{start:540,end:600}]}));
 const tasks=[{id:'a',title:'Проект',status:'active',remaining:60,min:60,max:60,rate:v(10,4),activity:'дизайн'}];
 return {from:{date:date(20),time:480},to:date(22),resources:[{id:'cognitive',min:20},{id:'physical',min:20}],
   learnEnergy:true,days,tasks,sessions:[],facts:[],observations:[]};
}
function work(i,n=20){return {key:'task/'+date(i)+'/540/600',date:date(i),minutes:40,elapsed:60,activity:'дизайн',before:v(75,70),levels:v(75-n,67)}}
test('Расход за реальный час, несколько записей за день, выбросы и сохранность исходных данных',()=>{
 const s=model();
 s.days[0].levels=v(35,55);s.days[0].measuredAt=470;
 s.facts=[work(12),work(13),work(14,65)];
 const [tip]=E.recommendations(s);
 assert.equal(tip.pending,true);
 assert.equal(plan(s).sessions[0].date,date(20));
 s.energyChoices=E.decide(s,tip,'accept');
 const original=JSON.stringify(s),p=plan(s);
 assert.deepEqual(p.adjustments[0].rate,v(20,3));
 assert.equal(p.sessions[0].date,date(21));
 assert.equal(plan({...s,learnEnergy:false}).sessions[0].date,date(20));
 assert.equal(JSON.stringify(s),original);
 s.tasks[0].manualRate=true;
 assert.equal(plan(s).sessions[0].date,date(20));
 s.facts[2].excluded=true;
 s.facts.push({...work(13),key:'another'});
 assert.equal(E.analyze(s).rates['work:дизайн'].value,null);
 assert.equal(plan({...s,demo:true}).forecast,undefined);
});
test('Восстановление за ночь ограничивает завтра после нагрузки, отдых не авансируется',()=>{
 const s=model();
 for(const i of [10,11,12]){
   s.observations.push(observation(i,'evening',45,30),observation(i+1,'morning',55,60),
     {...observation(i,'walk',55,53),before:v(45,55),minutes:20});
 }
 s.tasks[0].rate=v(30,5);
 const m=E.analyze(s);
 assert.deepEqual(m.nights.value,v(10,30));
 assert.deepEqual(m.rates.walk.value,v(15,-3));
 assert.deepEqual(plan(s).forecast[1].levels,v(35,55));
 s.days[1].manualLevels=true;s.days[1].levels=v(70,50);
 assert.deepEqual(plan(s).forecast[1].levels,v(70,50));
 s.observations[0].excluded=true;
 assert.equal(E.analyze(s).nights.value,null);
});
test('Три утра спада на фоне пяти прежних, пропуск, устаревшие данные и сохранение неизвестного',()=>{
 const s=model();
 for(const i of [5,6,7,8,9])s.observations.push(observation(i,'morning',75,65));
 for(const i of [18,19,20])s.observations.push(observation(i,'morning',55,65));
 assert.deepEqual(E.analyze(s).fatigue,v(20,0));
 const forecast=plan(s).forecast;
 assert.equal(forecast[1].levels.cognitive,62);
 assert.equal(forecast[1].levels.physical,65);
 s.observations.splice(6,1);
 assert.equal(E.analyze(s).fatigue,null);
 s.days[1].levels=v(null,60);
 assert.equal(plan(s).forecast[1].levels.cognitive,null);
 assert.equal(E.analyze({...s,from:{date:'2027-05-01',time:0}}).baseline.days,0);
});
test('День недели учитывается отдельно от общего ориентира',()=>{
 const s=model();
 s.observations=[1,8,15].map(i=>observation(i,'morning',42,51));
 assert.deepEqual(plan(s).forecast[2].levels,v(42,51));
 assert.deepEqual(plan(s).forecast[1].levels,v(55,55));
});
test('Личный план: самостоятельная отметка, повторный вход, исключение и отключение', {timeout:30000}, async()=>{
 const {browser,page,errors}=await startBrowser();
 try{
  page.setDefaultTimeout(5000);
  const click=id=>page.click('#'+id);
  await click('start-own');await page.click('#setup-form details summary');await click('allow-energy');await page.click('#setup-form .primary');
  await click('close-task');await click('tab-plan');await click('log-energy');
  await page.selectOption('#moment','now');
  await page.selectOption('#moment','break');
  assert.equal(await page.isVisible('#pause-time'),true);
  await page.selectOption('#moment','morning');await page.fill('#check-cognitive','44');await page.fill('#check-physical','65');
  await page.click('#checkin-form .primary');
  await page.reload();assert.match(await page.innerText('#energy-now'),/44.*65/);
  await click('view-energy');assert.equal(await page.isChecked('#learn-energy'),true);
  assert.match(await page.innerText('#energy-report'),/1 из 5 дн/);
  await page.locator('#energy-report summary').last().click();await page.click('[data-observation]');
  assert.match(await page.innerText('#energy-report'),/0 из 5 дн/);
  await click('learn-energy');await page.reload();
  assert.equal(await page.evaluate(()=>state.learnEnergy),false);
  assert.deepEqual(errors,[]);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
test('Итоги: оценка нагрузки меняется только с согласия, выбор сохраняется',{timeout:30000},async()=>{
 const {browser,page,errors}=await startBrowser();
 try{
  page.setDefaultTimeout(5000);
  await page.evaluate(()=>{
    const s=fresh(false),today=isoToday(),date=plusDays(today,-1);
    s.profile={start:540,end:1080,weekends:false,rest:[],energy:55};
    s.learnEnergy=true;
    s.days=s.days.map(d=>templateDay(d.date,s.profile));
    s.tasks=[{id:'p',title:'Проект',status:'active',activity:'дизайн',remaining:120,min:60,max:60,rate:levels(10,4)}];
    s.sessions=[{taskId:'p',date,start:540,end:600}];
    s.facts=[2,3].map(n=>({key:'p/'+plusDays(today,-n)+'/540/600',date:plusDays(today,-n),taskId:'p',time:600,
      minutes:60,planned:60,elapsed:60,activity:'дизайн',before:levels(70,50),levels:levels(50,45)}));
    localStorage.setItem(KEY,JSON.stringify(s));
  });
  await page.reload();await page.click('#tab-facts');
  await page.selectOption('#fact-session',{index:1});
  await page.click('#before-box summary');
  for(const [id,n] of Object.entries({'fact-minutes':60,'fact-cognitive':50,'fact-physical':45,'pre-cognitive':70,'pre-physical':50,elapsed:60})){
    await page.fill('#'+id,String(n));
  }
  await page.click('#save-fact');await page.reload();
  assert.deepEqual(await page.evaluate(()=>Engine.plan(state).adjustments),[]);
  await page.setViewportSize({width:375,height:812});
  await page.click('.energy-link:visible');
  await page.click('[data-impact]');
  assert.match(await page.textContent('#energy-tips'),/Календарь пока не меняется/);
  assert.deepEqual(await page.evaluate(()=>Engine.plan(state).adjustments),[]);
  await page.click('[data-choice="decline"]');
  await page.reload();await page.click('#tab-analytics');
  assert.equal(await page.locator('[data-choice="accept"]').count(),0);
  await page.click('[data-choice="review"]');
  await page.click('[data-choice="accept"]');
  await page.reload();
  assert.deepEqual(await page.evaluate(()=>Engine.plan(state).adjustments[0].rate),v(20,5));
  await page.click('#tab-analytics');
  await page.click('[data-choice="reset"]');
  assert.deepEqual(await page.evaluate(()=>Engine.plan(state).adjustments),[]);
  assert.deepEqual(await page.evaluate(()=>[state.facts.length,state.tasks[0].remaining,state.tasks[0].rate.cognitive]),[3,60,10]);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});

test('Поправки независимы, новые отметки не перезаписывают согласованное значение',()=>{
 const s=model();
 s.tasks.push({...s.tasks[0],id:'b',activity:'текст'});
 s.facts=[12,13,14].flatMap(i=>[work(i),{...work(i,15),activity:'текст',key:'other'+i}]);
 const [first,second]=E.recommendations(s);
 s.energyChoices=E.decide(s,first,'accept');
 s.energyChoices=E.decide(s,second,'decline');
 assert.equal(E.recommendations(s).some(i=>i.pending),false);
 s.facts.push(...[15,16,17,18].map(i=>work(i,30)));
 const [tip]=E.recommendations(s);
 assert.equal(tip.pending,true);
 assert.equal(tip.current.cognitive,20);
 assert.equal(tip.next.cognitive,30);
 assert.deepEqual(plan(s).adjustments.map(a=>a.rate),[v(20,3)]);
 s.energyChoices=E.decide(s,tip,'decline');
 assert.equal(E.recommendations(s).some(i=>i.pending),false);
 assert.equal(plan(s).adjustments[0].rate.cognitive,20);
});
