const {test}=require('node:test');
const assert=require('node:assert/strict');
const {startBrowser}=require('./browser-harness.cjs');
async function openDay(page){
  await page.evaluate(()=>{
    const d='2026-12-10';
    state.tasks=['Зачёт','Письмо','Презентация'].map((title,i)=>({...state.tasks[0],id:'abc'[i],title,remaining:[30,10,60][i],min:5,max:120,windows:[],rate:levels(2,2)}));
    state.sessions=[540,570,580].map((start,i)=>({taskId:state.tasks[i].id,date:d,start,end:start+state.tasks[i].remaining}));
    state.days[1].meals=clone(Meals.defaults);
    store();render();
  });
  await page.click('#tab-calendar');
  await page.click('[data-vst-focus="2026-12-10"]');
  await page.locator('.rail-box').evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
}
test('Шкала — обмен разными блоками, сдвиг соседей и возврат',async()=>{
  const {browser,page,errors}=await startBrowser();
  try{
    page.setDefaultTimeout(5000);
    await openDay(page);
    const read=()=>page.evaluate(()=>state.sessions.map(s=>[s.taskId,s.start,s.end]));
    const original=await read();
    await page.locator('.rail-job').first().click();
    await page.click('[data-op=next]');await page.click('[data-op=save]');
    assert.deepEqual(await read(),[['b',540,550],['a',550,580],['c',580,640]]);
    await page.click('#undo-session');
    assert.deepEqual(await read(),original);
    await page.locator('.rail-job').first().click();
    await page.click('[data-op=long]');await page.click('[data-op=save]');
    assert.deepEqual(await read(),[['a',540,575],['b',575,585],['c',585,645]]);
    await page.reload();
    assert.equal(await page.evaluate(()=>state.tasks[0].remaining),35);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
test('Части — 120 минут на три занятия, завершение всей задачи',async()=>{
  const {browser,page,errors}=await startBrowser();
  try{
    page.setDefaultTimeout(5000);
    await page.click('#add-urgent');await page.fill('#task-title','Презентация');
    await page.click('#task-lengths button[value="120"]');await page.click('[data-load="10,4"]');
    await page.locator('#split-list button').filter({hasText:'3 × 40'}).click();
    await page.click('#activate-task');await page.click('#accept-plan');
    assert.deepEqual(await page.evaluate(()=>state.sessions.filter(s=>s.taskId!=='a').map(s=>s.end-s.start)),[40,40,40]);
    await page.click('#tab-facts');
    await page.selectOption('#fact-session',{index:1});
    await page.click('[data-zone=full]');await page.check('#finish-task');
    await page.tap('#slide-cognitive');await page.tap('#slide-physical');await page.click('#save-fact');
    assert.match(await page.innerText('#saved-result'),/Задача выполнена/);
    assert.equal(await page.evaluate(()=>state.sessions.filter(s=>s.taskId!=='a').length),1);
    assert.equal(await page.evaluate(()=>state.facts[0].minutes),40);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
test('Чат, перерывы на еду и понятная нехватка времени',async()=>{
  const {browser,page,errors}=await startBrowser();
  try{
    page.setDefaultTimeout(5000);
    await page.click('#tab-calendar');await page.click('#meals-open');await page.check('#meal-days');await page.click('#meal-save');
    assert.equal(await page.evaluate(()=>state.days[1].meals.length),3);
    await page.click('#accept-plan');
    await page.click('#chat-open');await page.fill('#transcript','Я хочу сегодня утром написать письмо');
    await page.press('#transcript','Enter');
    assert.match(await page.innerText('#voice-chat'),/Сколько времени/);
    await page.fill('#transcript','час');await page.press('#transcript','Enter');
    assert.equal(await page.inputValue('.v-title'),'написать письмо');
    await page.click('#voice-apply');
    assert.match(await page.innerText('.fix-card'),/60 мин без места/);
    await page.click('.fix-card [data-edit]');
    assert.equal(await page.inputValue('#task-title'),'написать письмо');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
test('Мышь и касание — перенос, растяжение края, защита обеда',async()=>{
  const {browser,page,context,errors}=await startBrowser();
  try{
    page.setDefaultTimeout(5000);
    await openDay(page);
    const line=page.locator('.rail-line'),job=page.locator('.rail-job').last();
    const scale=(await line.boundingBox()).width/720;
    let r=await job.boundingBox();
    const touch=await context.newCDPSession(page);
    const send=(type,x)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:r.y+22}]:[]});
    const center=r.x+r.width/2;
    await send('touchStart',center);await send('touchMove',center+scale*15);await send('touchEnd');
    assert.match(await page.innerText('.rail-controls strong'),/09:55/);
    await page.click('[data-op=save]');
    assert.equal(await page.evaluate(()=>state.sessions[2].start),595);
    await page.waitForTimeout(100);
    r=await job.boundingBox();
    await page.mouse.move(r.x+r.width-4,r.y+25);await page.mouse.down();
    await page.mouse.move(r.x+r.width-4+scale*10,r.y+25,{steps:5});await page.mouse.up();
    assert.match(await page.innerText('.rail-controls strong'),/70 мин/);
    await page.click('[data-op=save]');
    assert.equal(await page.evaluate(()=>state.tasks[2].remaining),70);
    await page.evaluate(()=>{state.sessions[2].start=710;state.sessions[2].end=780;render();});
    await job.click();
    await page.click('[data-op=long]');
    assert.ok(await page.isDisabled('[data-op=save]'));
    assert.match(await page.innerText('.rail-note'),/перерыв/);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
