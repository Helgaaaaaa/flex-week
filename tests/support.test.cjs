'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {startBrowser}=require('./browser-harness.cjs');

async function mockEmail(page,value){
  let script=await fs.readFile(require.resolve('../www/support.js'),'utf8');
  script=script.replace(/^  const SUPPORT_EMAIL = .*;$/m,'  const SUPPORT_EMAIL = '+JSON.stringify(value)+';');
  await page.route('**/support.js',route=>route.fulfill({contentType:'application/javascript',body:script}));
  await page.reload();
}

test('Поддержка: кнопка в настройках и безопасная заглушка без контакта',async()=>{
  const {browser,page,unexpected,errors}=await startBrowser();
  try{
    await mockEmail(page,'help@example.test?bcc=other@example.test');
    await page.click('#tab-settings');
    await page.locator('#settings-section [data-open-support]').click();
    assert.equal(await page.locator('#support-dialog').isVisible(),true);
    assert.equal(await page.locator('#support-unavailable').isVisible(),true);
    assert.equal(await page.locator('#support-email').getAttribute('href'),null);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#support-dialog').isVisible(),false);
    assert.deepEqual(unexpected,[]);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});

test('Поддержка: контакт и черновик письма без данных о плане',async()=>{
  const {browser,page,unexpected,errors}=await startBrowser();
  try{
    await mockEmail(page,'support@example.test');
    await page.click('#tab-settings');
    await page.locator('#settings-section [data-open-support]').click();
    assert.equal(await page.locator('#support-address').inputValue(),'support@example.test');
    assert.equal(await page.locator('#support-email').getAttribute('href'),'mailto:support@example.test');
    assert.equal(await page.locator('#support-unavailable').isVisible(),false);
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true}));
    await page.click('#support-copy');
    assert.match(await page.locator('#support-status').innerText(),/Адрес выделен/);
    assert.equal(await page.locator('#support-address').evaluate(e=>e.selectionEnd-e.selectionStart),'support@example.test'.length);
    assert.deepEqual(unexpected,[]);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
