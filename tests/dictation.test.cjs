const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parse}=require('../www/dictation');
const {startBrowser}=require('./browser-harness.cjs');
test('Диктовка: числа словами, несколько дел, смена дня, конец года',()=>{
 const list=parse('Завтра отчёт на час, потом позвонить маме пятнадцать минут. Послезавтра вечером тренировка полтора часа','2026-12-31');
 assert.deepEqual(list.map(t=>[t.title,t.minutes,t.date]),[['отчёт',60,'2027-01-01'],['позвонить маме',15,'2027-01-01'],['тренировка',90,'2027-01-02']]);
 assert.equal(list[2].period,'evening');
 assert.equal(list[2].load,'4,12');
});
test('Диктовка: неполный ввод, часы и минуты, срочность',()=>{
 const list=parse('срочно расчёты час двадцать минут затем уборка полчаса потом чтение','2026-12-09');
 assert.deepEqual(list.map(t=>t.minutes),[80,30,null]);assert.equal(list[0].urgent,true);
});
test('Проверка голосового списка: редактирование и общее предложение до принятия',{timeout:30000},async()=>{
 const {browser,page,errors,unexpected}=await startBrowser();
 try{
  page.setDefaultTimeout(5000);
  const click=id=>page.click('#'+id);
  await click('speak-plan');await click('voice-example');await click('voice-parse');
  assert.equal(await page.locator('#voice-cards fieldset').count(),2);
  assert.equal(await page.evaluate(()=>state.tasks.length),1);
  await page.locator('.v-title').first().fill('Новая презентация');
  await click('voice-apply');
  assert.match(await page.innerText('#proposal-list'),/135 из 135/);
  assert.match(await page.innerText('#proposal-list'),/Новая презентация/);
  assert.equal(await page.evaluate(()=>state.sessions.length),1);
  await click('accept-plan');await page.reload();
  assert.equal(await page.evaluate(()=>state.sessions.filter(s=>s.taskId!=='a'&&s.date==='2026-12-10').length),2);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 }finally{await browser.close()}
});
test('События распознавателя: замена промежуточного текста, отмена и запрет микрофона',{timeout:30000},async()=>{
 const {browser,page,errors}=await startBrowser();
 try{
  page.setDefaultTimeout(5000);
  await page.addInitScript(()=>{
    window.SpeechRecognition=class {
      start(){window.testRecognizer=this;}
      stop(){this.onend();}
      abort(){window.aborted=true;}
    };
  });
  await page.reload();await page.click('#speak-plan');await page.click('#voice-start');
  await page.evaluate(()=>{
    testRecognizer.onresult({results:[[{transcript:'отч'}]]});
    testRecognizer.onresult({results:[[{transcript:'отчёт на час'}],[{transcript:'потом чтение 20 минут'}]]});
  });
  await page.click('#voice-start');
  assert.equal(await page.inputValue('#transcript'),'отчёт на час потом чтение 20 минут');
  await page.click('#voice-start');await page.evaluate(()=>testRecognizer.onerror({error:'not-allowed'}));
  assert.match(await page.innerText('#voice-status'),/разрешения/);
  await page.click('#voice-start');await page.click('#voice-close');await page.waitForFunction(()=>window.aborted);
  assert.equal(await page.evaluate(()=>state.tasks.length),1);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
