const {test}=require('node:test');
const assert=require('node:assert/strict');
const {startBrowser}=require('./browser-harness.cjs');
async function offer(page,n){
  page.setDefaultTimeout(5000);
  await page.click('#add-urgent');
  await page.fill('#task-title','Написать статью');
  await page.fill('#task-remaining',String(n));
  await page.click('[data-load="5,5"]');
  await page.click('#activate-task');
  await page.click('[data-alternative]');
}
test('Другое время — проверка обеда, возврат, выбор и принятие',async()=>{
  const {browser,page,errors}=await startBrowser();
  try{
    await offer(page,30);
    const read=()=>page.evaluate(()=>proposal.sessions);
    const before=await read();
    await page.fill('#alt-date','2026-12-10');
    await page.fill('#alt-time','13:00');
    await page.click('#alt-use');
    assert.match(await page.innerText('#alt-error'),/перерывы/);
    assert.deepEqual(await read(),before);
    await page.locator('#alt-list button').first().click();
    assert.notDeepEqual(await read(),before);
    assert.equal(await page.evaluate(()=>state.sessions.length),1);
    await page.click('#alt-reset');
    assert.deepEqual(await read(),before);
    await page.click('[data-alternative]');
    await page.fill('#alt-date','2026-12-10');
    await page.fill('#alt-time','11:25');
    await page.click('#alt-use');
    await page.click('#accept-plan');
    await page.reload();
    assert.equal(await page.evaluate(()=>state.sessions.find(s=>s.taskId!=='a').start),685);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
test('Замена одной части не сдвигает остальные, отказ сохраняет исходный календарь',async()=>{
  const {browser,page,errors}=await startBrowser();
  try{
    await offer(page,120);
    const first=await page.evaluate(()=>proposal.sessions[0]);
    await page.selectOption('#alt-part',{index:1});
    await page.locator('#alt-list button').first().click();
    assert.equal(await page.evaluate(s=>proposal.sessions.some(x=>same(x,s)),first),true);
    await page.click('#reject-plan');
    assert.equal(await page.evaluate(()=>state.sessions.length),1);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
