const {test}=require('node:test');
const assert=require('node:assert/strict');
const {startBrowser}=require('./browser-harness.cjs');
const {costs}=require('../www/analytics.js');
test('Расход по видам дел за неделю и месяц, пропуски и исключения',()=>{
 const sample={activity:'дизайн',minutes:30,before:{cognitive:60,physical:45},levels:{cognitive:40,physical:50},date:'2026-12-10'};
 const facts=[sample,{...sample,date:'2026-12-01'}, {...sample,excluded:true},{...sample,before:null}];
 assert.deepEqual(costs(facts,'2026-12-07','2026-12-14','2026-12-20'),[{activity:'дизайн',count:1,cognitive:20,physical:0}]);
 assert.equal(costs(facts,'2026-12-01','2027-01-01','2026-12-20')[0].cognitive,40);
});
async function setup(page){
 page.setDefaultTimeout(4500);
 await page.setViewportSize({width:390,height:844});
 await page.clock.setFixedTime(new Date('2026-12-21T07:00:00Z'));
 await page.evaluate(()=>{
   const s=fresh(false),today=isoToday(),date=plusDays(today,1);
   s.profile={start:540,end:1080,weekends:false,rest:[],energy:70};
   s.learnEnergy=true;
   s.days=s.days.map(d=>templateDay(d.date,s.profile));
   s.tasks=['Проект','Рисунок'].map((title,i)=>({id:String(i),title,status:'active',activity:'дизайн',remaining:60,min:10,max:120,rate:levels(10,4)}));
   s.sessions=s.tasks.map((t,i)=>({taskId:t.id,date,start:600+i*60,end:660+i*60}));
   s.facts=[1,2,3].map(n=>({key:'past/'+plusDays(today,-n)+'/540/600',date:plusDays(today,-n),taskId:'0',time:600,
      minutes:60,planned:60,elapsed:60,activity:'дизайн',before:levels(70,50),levels:levels(50,45)}));
   s.energyChoices={'work:дизайн':{accepted:levels(20,5)}};
   localStorage.setItem(KEY,JSON.stringify(s));
 });
 await page.reload();
}
test('Досрочное завершение из календаря, остаток сил и сохранение факта',async()=>{
 const {browser,page,errors}=await startBrowser();
 try{
   await setup(page);
   await page.click('#tab-calendar');
   await page.click('[data-vst-focus="2026-12-22"]');
   await page.locator('.event-tools .finish-now').first().click();
   await page.fill('#fact-cognitive','40');await page.fill('#fact-physical','65');
   await page.fill('#pre-cognitive','70');await page.fill('#pre-physical','75');
   await page.click('#save-fact');
   assert.equal(await page.isVisible('#done-dialog'),false);
   await page.reload();
   assert.deepEqual(await page.evaluate(()=>[state.tasks[0].remaining,state.sessions.length,state.facts.at(-1).elapsed]),[0,1,60]);
   await page.click('#tab-analytics');
   assert.match(await page.innerText('.cost-chart'),/дизайн.*1 зан/);
   await page.click('[data-pa-value="month"]');
   assert.match(await page.innerText('.cost-chart'),/дизайн.*4 зан/);
   assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
test('Свободный день по прогнозу, календарь и ручки шкалы',async()=>{
 const {browser,page,errors}=await startBrowser();
 try{
   await setup(page);
   assert.equal(await page.locator('.lighter').count(),1);
   await page.click('.lighter button');
   assert.equal(await page.locator('.move-days button').count(),14);
   await page.click('[data-date="2026-12-23"]');
   await page.locator('.move-times button').first().click();
   await page.click('#move-picked');
   assert.equal(await page.evaluate(()=>state.sessions.filter(s=>s.date==='2026-12-23').length),1);
   await page.click('#tab-calendar');
   await page.click('[data-vst-focus="2026-12-23"]');
   await page.click('.rail-job');
   await page.locator('.rail-handle.right').press('ArrowLeft');
   assert.match(await page.innerText('.rail-controls strong'),/55 мин/);
   await page.click('[data-op=save]');
   assert.equal(await page.evaluate(()=>state.sessions.at(-1).end-state.sessions.at(-1).start),55);
   assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
