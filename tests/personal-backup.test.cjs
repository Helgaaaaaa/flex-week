'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {startBrowser}=require('./browser-harness.cjs');
test('Личная копия возвращает профиль и утреннюю отметку после очистки данных', {timeout:50000},async()=>{
 const {browser,page,errors,unexpected}=await startBrowser();
 try{
  page.setDefaultTimeout(9000);
  const click=id=>page.click('#'+id);
  await click('start-own');await page.click('#setup-form .primary');await click('close-task');
  await click('tab-plan');await click('log-energy');
  await page.selectOption('#moment','morning');await page.fill('#check-cognitive','44');await page.fill('#check-physical','65');
  await page.click('#checkin-form .primary');
  const panel=async()=>{await click('tab-settings');await page.click('#plan-backup summary');await page.fill('#copy-password','тестовая копия плана');};
  await panel();const [f]=await Promise.all([page.waitForEvent('download'),click('copy-save')]);
  await page.evaluate(()=>localStorage.clear());await page.reload();await click('welcome-demo');
  await panel();await page.setInputFiles('#copy-file',await f.path());
  page.once('dialog',d=>d.accept());await Promise.all([page.waitForEvent('load'),click('copy-load')]);
  assert.equal(await page.evaluate(()=>state.demo),false);
  assert.match(await page.innerText('#energy-now'),/44.*65/);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 }finally{await browser.close();}
});
