const {test}=require('node:test');
const assert=require('node:assert/strict');
const {startBrowser}=require('./browser-harness.cjs');
async function firstTask(page,learn){
  page.setDefaultTimeout(5000);
  await page.clock.setFixedTime(new Date('2026-12-21T07:00:00Z'));
  assert.ok(await page.isVisible('#welcome'));
  await page.tap('#welcome-start');
  if(learn){
    await page.tap('#setup-form details summary');
    await page.tap('#allow-energy');
    await page.tap('#allow-rhythm');
  }
  await page.tap('#setup-form .primary');
  await page.fill('#task-title','Написать статью');
  await page.tap('#task-lengths button:nth-child(2)');
  await page.tap('[data-load="10,4"]');
  await page.tap('#activate-task');
  await page.tap('#accept-plan');
  assert.equal(await page.locator('.nav button').count(),4);
  await page.tap('#start-clock');
}
test('Сегодня — первый запуск, таймер через перезагрузку и досрочный итог',async()=>{
  const {browser,page,errors}=await startBrowser(true);
  try{
    await firstTask(page,true);
    await page.tap('#before-0');await page.tap('#before-1');await page.tap('#begin-rated');
    await page.clock.setFixedTime(new Date('2026-12-21T07:12:00Z'));
    await page.reload();
    assert.equal(await page.innerText('#elapsed-clock'),'00:12:00');
    await page.tap('#stop-clock');
    assert.equal(await page.inputValue('#fact-minutes'),'12');
    await page.tap('#slide-cognitive');await page.tap('#slide-physical');
    await page.tap('#save-fact');
    const data=await page.evaluate(()=>({facts:state.facts,remaining:state.tasks[0].remaining,minutes:proposal.requiredMinutes,timer:state.timer}));
    assert.equal(data.timer,undefined);
    assert.equal(data.remaining,18);assert.equal(data.minutes,18);
    assert.equal(data.facts[0].planned,30);assert.equal(data.facts[0].elapsed,12);
    assert.equal(data.facts[0].before.cognitive,50);
    await page.tap('#accept-plan');
    await page.tap('#tomorrow');
    assert.equal(await page.innerText('.vst-day-title'),'22 декабря');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
test('Сегодня — обычный таймер без персонализации и итог дня',async()=>{
  const {browser,page,errors}=await startBrowser(true);
  try{
    await firstTask(page,false);
    await page.clock.setFixedTime(new Date('2026-12-21T07:30:00Z'));
    await page.tap('#stop-clock');
    await page.tap('#slide-cognitive');await page.tap('#slide-physical');
    await page.tap('#save-fact');
    assert.match(await page.innerText('#daily-summary'),/30 мин/);
    await page.reload();
    assert.ok(!await page.isVisible('#welcome'));
    assert.equal(await page.evaluate(()=>state.tasks[0].remaining),0);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});

test('Личная рекомендация открывает предложение без автопринятия',async()=>{
  const {browser,page,errors}=await startBrowser(true);
  try{
    await firstTask(page,true);
    await page.tap('#begin-close');
    await page.evaluate(()=>{
      for(const date of ['2026-12-10','2026-12-14','2026-12-18']){
        for(const hour of [540,1080])state.facts.push({key:'past/'+date+'/'+hour+'/'+(hour+30),date,time:hour+30,planned:30,minutes:hour===540?30:10,levels:{physical:50,cognitive:50}});
      }
      store();
    });
    await page.reload();
    if(await page.isVisible('#reminder-toast'))await page.tap('#reminder-toast button:last-child');
    await page.tap('#daily-insight');
    assert.match(await page.innerText('#rhythm'),/Утро.*100%/);
    const old=await page.evaluate(()=>state.sessions);
    await page.tap('#apply-rhythm');
    assert.ok(await page.isVisible('#proposal'));
    assert.deepEqual(await page.evaluate(()=>state.sessions),old);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
