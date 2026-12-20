'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {startBrowser}=require('./browser-harness.cjs');

test('first-run tour: full mobile screen, three steps, cancel setup and skip without altering the plan',async()=>{
  const {browser,page,errors,unexpected}=await startBrowser(true);
  try{
    await page.setViewportSize({width:320,height:480});
    const welcome=page.locator('#welcome');
    const heading=welcome.getByRole('heading');
    const plan=await page.evaluate(()=>JSON.stringify(state));
    assert.equal(await welcome.isVisible(),true);
    assert.deepEqual(await welcome.evaluate(el=>[el.clientWidth,el.clientHeight]),[320,480]);
    assert.match(await heading.innerText(),/У тебя есть планы/);
    assert.doesNotMatch(await welcome.innerText(),/01 \/ ЗНАКОМСТВО|Пауза на обед/);
    await page.tap('#welcome-next');
    assert.match(await heading.innerText(),/Сколько сил/);
    assert.equal(await page.locator('#welcome-steps').getAttribute('aria-label'),'Шаг 2 из 3');
    await page.tap('#welcome-next');
    assert.match(await heading.innerText(),/Появилось срочное дело/);
    assert.equal(await page.locator('#welcome-next').innerText(),'Создать мой план');
    await page.tap('#welcome-prev');
    await page.tap('#welcome-next');
    await page.tap('#welcome-next');
    assert.equal(await page.isVisible('#setup'),true);
    await page.tap('#setup-close');
    assert.equal(await welcome.isVisible(),true);
    assert.match(await heading.innerText(),/Появилось срочное дело/);
    await page.tap('#welcome-skip');
    assert.equal(await welcome.isVisible(),false);
    assert.equal(await page.evaluate(()=>JSON.stringify(state)),plan);
    await page.reload();
    assert.equal(await welcome.isVisible(),false);
    assert.deepEqual(errors,[]);
    assert.deepEqual(unexpected,[]);
  }finally{await browser.close();}
});

test('returning user: reopen training from settings without saving or changing a personal plan',async()=>{
  const {browser,page,errors,unexpected}=await startBrowser(true);
  try{
    await page.tap('#welcome-start');
    await page.tap('#setup-form .primary');
    await page.locator('#welcome').waitFor({state:'hidden',timeout:5000});
    await page.reload();
    assert.equal(await page.isVisible('#welcome'),false);
    await page.tap('#tab-settings');
    const before=await page.evaluate(()=>[state.demo,JSON.stringify(state),localStorage.getItem(KEY)]);
    assert.equal(before[0],false);
    await page.tap('#onboarding-help');
    assert.equal(await page.isVisible('#welcome'),true);
    assert.equal(await page.isVisible('#welcome-start'),false);
    await page.tap('#welcome-next');
    await page.tap('#welcome-next');
    assert.equal(await page.locator('#welcome-next').innerText(),'Готово');
    await page.tap('#welcome-next');
    assert.equal(await page.isVisible('#welcome'),false);
    assert.equal(await page.locator('#tab-settings').getAttribute('aria-current'),'page');
    assert.deepEqual(await page.evaluate(()=>[state.demo,JSON.stringify(state),localStorage.getItem(KEY)]),before);
    assert.deepEqual(errors,[]);
    assert.deepEqual(unexpected,[]);
  }finally{await browser.close();}
});
