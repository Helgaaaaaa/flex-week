'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs/promises');
const path = require('node:path');
const {startBrowser} = require('./browser-harness.cjs');

// The landing's native controls must work even when scripts and motion are disabled.
test('Landing: before/after, partial completion and narrow layouts', {timeout:30000}, async () => {
  const {browser,page,errors,unexpected} = await startBrowser(true,async (route,url) => {
    if(url.origin!=='https://planner.offline.invalid'||!/^\/landing-[a-z-]+\.jpg$/.test(url.pathname))return false;
    await route.fulfill({contentType:'image/jpeg',body:await fs.readFile(path.join(__dirname,'../www',url.pathname.slice(1)))});
    return true;
  });
  try {
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto('https://planner.offline.invalid/landing.html');
    const report=page.locator('.report');
    const days=page.locator('.day');
    for (const width of [320,390,768,1440]) {
      await page.setViewportSize({width,height:900});
      await page.locator('label[for="before"]').click();
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('.report')).transform==='matrix(1, 0, 0, 1, 0, 0)');
      let task=await report.boundingBox(), day=await days.nth(0).boundingBox();
      assert(task.x>=day.x && task.x+task.width<=day.x+day.width+1,`Original task fits first day at ${width}px: ${JSON.stringify({task,day})}`);
      assert.equal(await page.locator('.urgent').first().isVisible(),false);
      await page.locator('label[for="after"]').click();
      await page.waitForFunction(()=>{const a=document.querySelector('.report').getBoundingClientRect(),b=document.querySelectorAll('.day')[2]?.getBoundingClientRect();return b&&a.x>=b.x&&a.right<=b.right+1});
      task=await report.boundingBox();day=await days.nth(2).boundingBox();
      assert(task.x>=day.x && task.x+task.width<=day.x+day.width+1,`Moved task fits last day at ${width}px`);
      assert.equal(await page.locator('.urgent').first().isVisible(),true);
      await page.locator('label[for="full"]').click();
      assert.equal(await page.locator('.fact-result .full').isVisible(),true);
      assert.equal(await page.locator('.fact-result .full').innerText(),'30 мин');
      await page.locator('label[for="partial"]').click();
      assert.equal(await page.locator('.fact-result .partial').isVisible(),true);
      assert.equal(await page.locator('.fact-result .partial').innerText(),'70 мин');
      await page.locator('label[for="chart-tue"]').click();
      assert.match(await page.locator('.chart-data.tue').innerText(),/Внимание 66/);
      assert.equal(await page.locator('.chart-data.wed').isVisible(),false);
      await page.locator('label[for="chart-wed"]').click();
      assert.equal(await page.locator('.chart-data.wed').isVisible(),true);
      await page.locator('label[for="chart-thu"]').click();
      assert.match(await page.locator('.chart-data.thu').innerText(),/Внимание 35/);
      await page.locator('label[for="chart-fri"]').click();
      assert.match(await page.locator('.chart-data.fri').innerText(),/Силы 43/);
      assert.equal(await page.locator('.chart-data.thu').isVisible(),false);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`No horizontal overflow at ${width}px`);
      if(process.env.FLEX_LANDING_QA_DIR){
        await page.locator('.nav').scrollIntoViewIfNeeded();
        await page.screenshot({path:path.join(process.env.FLEX_LANDING_QA_DIR,`visual-${width}.png`),fullPage:true});
      }
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(unexpected,[]);
  } finally { await browser.close(); }
});
