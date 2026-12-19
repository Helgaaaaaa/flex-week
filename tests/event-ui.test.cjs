const {test}=require('node:test');
const assert=require('node:assert/strict');
const {startBrowser}=require('./browser-harness.cjs');

test('Событие — касание, перенос, пересечение, точный ввод и сохранение',async()=>{
  const {browser,page,context,errors}=await startBrowser();
  try{
    page.setDefaultTimeout(5000);
    await page.click('#tab-settings');
    await page.tap('#event-types button:last-child');
    await page.tap('#event-next');
    await page.tap('#event-length [value="30"]');
    const line=page.locator('#event-line');
    await line.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    const {x,y,width}=await line.boundingBox();
    const client=await context.newCDPSession(page);
    const touch=(type,h)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:h?[{x:x+width*h/24,y:y+20}]:[]});
    await touch('touchStart',16.25);
    await touch('touchMove',18.25);
    await touch('touchEnd');
    assert.equal(await page.inputValue('#fixed-start'),'18:00');
    assert.equal(await page.inputValue('#fixed-end'),'18:30');
    assert.match(await page.textContent('#event-note'),/отчёт/);
    await line.press('ArrowRight');
    assert.equal(await page.inputValue('#fixed-start'),'18:15');
    await page.fill('#fixed-end','18:52');
    await page.tap('#event-zero');
    assert.equal(await page.inputValue('#fixed-physical'),'0');
    await page.fill('#fixed-physical','');
    await page.locator('#load-cognitive').press('ArrowRight');
    assert.equal(await page.inputValue('#fixed-cognitive'),'1');
    await page.click('#fixed-form .primary');
    await page.reload();
    const data=await page.evaluate(()=>JSON.parse(localStorage.getItem('flex-android-p1-v1')));
    const event=data.days.find(d=>d.date==='2026-12-10').fixed.at(-1);
    assert.equal(event.title,'Форс-мажор');
    assert.equal(event.start,1095);
    assert.equal(event.end,1132);
    assert.deepEqual(event.cost,{cognitive:1,physical:null});
    assert.ok(data.pending);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
