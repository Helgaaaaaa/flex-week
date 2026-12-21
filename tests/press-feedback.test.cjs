'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const {startBrowser}=require('./browser-harness.cjs');

const readStyle=el=>{
  const s=getComputedStyle(el);
  return {background:s.backgroundColor,shadow:s.boxShadow,scale:s.scale};
};

async function withinTouch(page,button,check){
  await button.scrollIntoViewIfNeeded();
  const b=await button.boundingBox();
  const client=await page.context().newCDPSession(page);
  try{
    await client.send('Input.dispatchTouchEvent',{
      type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]
    });
    try {
      await page.waitForFunction(e=>getComputedStyle(e).filter!=='none',await button.elementHandle(),{timeout:3000});
      await check();
    } finally {await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  }finally{await client.detach();}
}

test('standalone example: touch lights a step, release leaves a quiet selection, reduced motion keeps feedback',async()=>{
  const {browser,page,errors}=await startBrowser(true);
  const dir=await fs.mkdtemp(join(tmpdir(),'flex-week-press-'));
  try{
    execFileSync(process.execPath,[require.resolve('../tools/build-html.cjs'),join(dir,'week.html')]);
    await page.context().unrouteAll();
    await page.goto(pathToFileURL(join(dir,'example-week.html')).href);
    const previous=page.locator('.example-tabs button[data-step="0"]');
    const next=page.locator('.example-tabs button[data-step="2"]');
    assert.equal(await previous.getAttribute('aria-pressed'),'true');
    const selected=await previous.evaluate(readStyle);
    assert.equal(selected.background,'rgb(232, 245, 242)');
    const initial=await next.evaluate(readStyle);
    assert.notEqual(selected.background,initial.background);
    await withinTouch(page,next,async()=>{
      const pressed=await next.evaluate(readStyle);
      assert.notEqual(pressed.shadow,initial.shadow);
      assert.equal(pressed.scale,'0.98');
    });
    assert.equal(await next.getAttribute('aria-pressed'),'true');
    assert.equal(await previous.getAttribute('aria-pressed'),'false');
    await page.waitForFunction(e=>getComputedStyle(e).filter==='none',await next.elementHandle(),{timeout:3000});
    assert.deepEqual(await next.evaluate(readStyle),selected);

    await page.emulateMedia({reducedMotion:'reduce'});
    await withinTouch(page,previous,async()=>{
      const pressed=await previous.evaluate(readStyle);
      assert.notEqual(pressed.shadow,initial.shadow);
      assert.equal(pressed.scale,'none');
    });
    assert.equal(await previous.getAttribute('aria-pressed'),'true');
    assert.deepEqual(errors,[]);
  }finally{
    await browser.close();
    for(const name of ['week.html','landing.html','example-week.html','privacy.html','consent.html','privacy.css'])
      await fs.unlink(join(dir,name)).catch(e=>{if(e.code!=='ENOENT')throw e;});
    await fs.rmdir(dir);
  }
});
