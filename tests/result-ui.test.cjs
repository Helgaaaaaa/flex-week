const {test}=require('node:test');
const assert=require('node:assert/strict');
const {startBrowser}=require('./browser-harness.cjs');
test('Итоги: жест пальцем, границы шкал и сохранение только по кнопке',async()=>{
 const {browser,page,context,errors}=await startBrowser();
 try{
  page.setDefaultTimeout(5000);
  await page.click('#tab-facts');
  assert.equal(await page.inputValue('#fact-physical'),'');
  const cdp=await context.newCDPSession(page);
  const a=await page.locator('#result-grip').boundingBox(),b=await page.locator('[data-zone=part]').boundingBox();
  async function touch(type,x,y){
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
  }
  await touch('touchStart',a.x+5,a.y+10);
  await touch('touchMove',b.x+10,b.y+12);
  await touch('touchEnd');
  assert.equal(await page.inputValue('#fact-minutes'),'30');
  assert.equal(await page.evaluate(()=>state.facts.length),0);
  await page.locator('#slide-minutes').press('ArrowRight');
  assert.match(await page.innerText('#drop-guide'),/29 мин/);
  await page.locator('#slide-cognitive').press('End');
  await page.locator('#slide-physical').press('Home');
  await page.click('#save-fact');
  assert.deepEqual(await page.evaluate(()=>state.facts[0].levels),{cognitive:100,physical:0});
  await page.reload();await page.click('#tab-facts');
  assert.match(await page.innerText('#facts-list'),/осталось 29 мин/);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
test('Итоги: выбор кнопкой и мышью, сброс при смене занятия',async()=>{
 const {browser,page,errors}=await startBrowser();
 try{
  page.setDefaultTimeout(5000);
  await page.click('#add-urgent');await page.click('#task-sample');await page.click('#activate-task');await page.click('#accept-plan');
  await page.click('#tab-facts');await page.click('[data-zone=skip]');
  assert.equal(await page.inputValue('#fact-minutes'),'0');
  await page.dragAndDrop('#result-grip','[data-zone=full]');
  assert.equal(await page.inputValue('#fact-minutes'),'60');
  await page.fill('#fact-physical','31');
  await page.selectOption('#fact-session',{index:2});
  assert.equal(await page.inputValue('#fact-minutes'),'');
  assert.equal(await page.inputValue('#fact-physical'),'');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
