'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {startBrowser,firstDemo}=require('./browser-harness.cjs');
test('Резервная копия — восстановление в чистом профиле, неверный пароль и отмена', {timeout:90000},async()=>{
  const {browser,page,errors,unexpected}=await startBrowser();
  try{
    await firstDemo(page);
    const pass='учебный пароль 2026';
    const panel=async()=>{
      await page.click('#tab-settings');
      await page.click('#plan-backup summary',{timeout:5000});
    };
    await panel();
    await page.fill('#copy-password',pass);
    const [download]=await Promise.all([page.waitForEvent('download',{timeout:8000}),page.click('#copy-save')]);
    const file=await download.path();
    assert.equal((await fs.readFile(file)).includes('Подготовить отчёт'),false);
    const before=await page.evaluate(()=>JSON.stringify([state.tasks,state.facts,state.history,state.sessions]));
    await page.evaluate(()=>{localStorage.clear();sessionStorage.clear();});
    await page.reload();await page.click('#welcome-demo');await panel();
    const clean=await page.evaluate(()=>localStorage.getItem(KEY));
    await page.setInputFiles('#copy-file',file);
    await page.fill('#copy-password','другой пароль 2026');
    await page.click('#copy-load');await page.getByText('План не заменён',{exact:false}).waitFor({timeout:5000});
    assert.equal(await page.evaluate(()=>localStorage.getItem(KEY)),clean);
    page.once('dialog',d=>d.dismiss());
    await page.fill('#copy-password',pass);await page.click('#copy-load');
    await page.getByText('Восстановление отменено.').waitFor({timeout:5000});
    assert.equal(await page.evaluate(()=>localStorage.getItem(KEY)),clean);
    page.once('dialog',d=>d.accept());
    await page.fill('#copy-password',pass);
    await Promise.all([page.waitForEvent('load',{timeout:8000}),page.click('#copy-load')]);
    await page.click('#tab-tasks');assert.match(await page.innerText('#tasks-list'),/70\s*(мин|м)/);
    assert.equal(await page.evaluate(()=>JSON.stringify([state.tasks,state.facts,state.history,state.sessions])),before);
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  }finally{await browser.close();}
});
