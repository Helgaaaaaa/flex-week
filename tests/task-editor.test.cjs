const {test}=require('node:test');
const assert=require('node:assert/strict');
const {startBrowser}=require('./browser-harness.cjs');

test('Задача — без срока, к концу дня или к точному времени',async()=>{
  const {browser,page,errors}=await startBrowser();
  try{
    page.setDefaultTimeout(5000);
    await page.tap('#add-urgent');
    await page.fill('#task-title','Прочитать статью');
    await page.tap('#task-lengths button:nth-child(2)');
    await page.tap('[data-load="5,5"]');
    const read=()=>page.evaluate(()=>collectTask('active').value);
    assert.equal((await read()).due,null);
    await page.tap('#due-next');
    assert.equal(await page.isVisible('#task-due-time'),false);
    assert.deepEqual((await read()).due,{date:'2026-12-10',time:1439});
    await page.tap('#due-clock');
    await page.fill('#task-due-time','17:25');
    assert.deepEqual((await read()).due,{date:'2026-12-10',time:1045});
    await page.tap('#no-due');
    assert.equal((await read()).due,null);
    await page.tap('#due-next');
    await page.tap('#activate-task');
    await page.reload();
    const t=await page.evaluate(()=>state.tasks.find(t=>t.title==='Прочитать статью'));
    assert.equal(t.due.time,1439);
    assert.equal(t.status,'active');
    assert.equal(t.remaining,30);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});

test('Отдельные настройки — за один раз, своё время, изменение нагрузки',async()=>{
  const {browser,page,errors}=await startBrowser();
  try{
    page.setDefaultTimeout(5000);
    await page.tap('#add-urgent');
    await page.tap('#task-more > summary');
    await page.tap('#task-split summary');
    await page.tap('#length-full');
    await page.fill('#task-remaining','45');
    await page.tap('[data-load="4,12"]');
    await page.tap('#task-slots summary');
    await page.tap('#slot-add');
    await page.fill('#slot-items input[type=date]','2026-12-12');
    await page.locator('#slot-items input[type=time]').first().fill('11:30');
    await page.tap('#task-rates summary');
    await page.locator('#rate-physical').press('ArrowRight');
    const t=await page.evaluate(()=>collectTask('active').value);
    assert.deepEqual([t.min,t.max,t.rate.physical],[45,45,13]);
    assert.deepEqual(t.windows,[{date:'2026-12-12',start:690,end:1200}]);
    await page.tap('#slot-items button');
    assert.equal(await page.inputValue('#task-windows'),'');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
test('Время задачи — часы, десятичная запятая, минуты и разбиение',async()=>{
  const {browser,page,errors}=await startBrowser();
  try{
    page.setDefaultTimeout(5000);
    await page.click('#add-urgent');
    await page.fill('#task-title','Презентация');
    const unit=value=>page.click('#duration-units [value='+value+']');
    await unit('h');
    await page.fill('#task-remaining','1,5');
    await page.click('[data-load="10,4"]');
    assert.match(await page.innerText('#duration-hint'),/90 мин/);
    await page.locator('#split-list button').first().waitFor();
    await unit('min');
    assert.equal(await page.inputValue('#task-remaining'),'90');
    await page.fill('#task-remaining','37');
    await unit('h');await unit('min');
    assert.equal(await page.inputValue('#task-remaining'),'37');
    await unit('h');
    await page.fill('#task-remaining','1.5');
    await page.click('#activate-task');
    assert.equal(await page.evaluate(()=>state.tasks.at(-1).remaining),90);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
