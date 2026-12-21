const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {startBrowser}=require('./browser-harness.cjs');
async function setup(page){
  page.setDefaultTimeout(4000);
  await page.clock.setFixedTime(new Date('2026-12-21T07:00:00Z'));
  await page.click('#welcome-start');await page.click('#setup-form .primary');
  await page.click('#close-task');await page.click('#tab-plan');
  await page.evaluate(()=>{
    state.days[0].fixed.push({id:'f',start:615,end:660,title:'Встреча, отдел; <тест>',cost:levels(0,0)});
    store();render();
  });
}
test('Событие — напоминание, выбор интервала, файл календаря и скрытие',async()=>{
  const {browser,page,errors}=await startBrowser(true);
  try{
    await setup(page);
    const toast=page.locator('#reminder-toast');
    assert.match(await toast.innerText(),/10:15 · Встреча/);
    await toast.locator('button').last().click();
    await page.reload();
    assert.equal(await toast.isVisible(),false);
    await page.click('#bell');
    await page.selectOption('#reminder-lead','10');
    const dl=page.waitForEvent('download');
    await page.click('#reminder-upcoming button');
    const body=await fs.readFile(await (await dl).path(),'utf8');
    assert.ok(body.includes('TRIGGER:-PT10M'));
    assert.ok(body.includes('DTSTART:20261221T071500Z'));
    assert.ok(body.includes('SUMMARY:Встреча\\, отдел\\; <тест>'));
    await page.click('#reminder-close');
    await page.evaluate(()=>{state.days[0].fixed[0].start=610;store();});
    assert.match(await toast.innerText(),/10:10/);
    await page.evaluate(()=>{state.days[0].fixed=[];store();});
    assert.equal(await toast.isVisible(),false);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
test('Только принятые занятия, перенос, отключение и отмена',async()=>{
  const {browser,page,errors}=await startBrowser(true);
  try{
    await setup(page);
    await page.evaluate(()=>{
      state.days[0].fixed=[];
      state.tasks=[{id:'a',title:'Проект',status:'active',remaining:60}];
      proposal={sessions:[{date:isoToday(),taskId:'a',start:605,end:665}]};
      Reminders.refresh();
    });
    const toast=page.locator('#reminder-toast');
    assert.equal(await toast.isVisible(),false);
    await page.evaluate(()=>{state.sessions=proposal.sessions;proposal=null;store();});
    assert.match(await toast.innerText(),/Проект/);
    await page.evaluate(()=>{state.sessions[0].start=650;store();});
    assert.equal(await toast.isVisible(),false);
    await page.click('#bell');await page.uncheck('#reminder-tasks');await page.click('#reminder-close');
    await page.evaluate(()=>{state.sessions[0].start=610;store();});
    assert.equal(await toast.isVisible(),false);
    await page.click('#bell');await page.check('#reminder-tasks');await page.click('#reminder-close');
    assert.equal(await toast.isVisible(),true);
    await page.evaluate(()=>{state.tasks[0].status='cancelled';store();});
    assert.equal(await toast.isVisible(),false);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});

test('Разрешение браузера запрашивается по кнопке, повторного показа нет',async()=>{
  const {browser,page,errors}=await startBrowser(true);
  try{
    await page.evaluate(()=>{
      window.calls=[];
      window.Notification=class {
        static permission='default';
        static async requestPermission(){calls.push('permission');return this.permission='granted';}
        constructor(title,options){calls.push(options.body);}
        close(){calls.push('close');}
      };
    });
    await setup(page);
    assert.deepEqual(await page.evaluate(()=>calls),[]);
    await page.click('#bell');await page.click('#reminder-system');
    await page.evaluate(()=>{Reminders.refresh();Reminders.refresh();state.days[0].fixed=[];store();});
    assert.deepEqual(await page.evaluate(()=>calls),['permission','Встреча, отдел; <тест>','close']);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
test('Автономный HTML — код напоминаний запускается и срабатывает по часам',async()=>{
  const {browser,page,errors}=await startBrowser(true);
  const dir=await fs.mkdtemp(require('node:path').join(require('node:os').tmpdir(),'week-test-'));
  const file=require('node:path').join(dir,'week.html');
  try{
    require('node:child_process').execFileSync(process.execPath,[require.resolve('../tools/build-html.cjs'),file]);
    await page.context().unrouteAll();
    await page.clock.install({time:new Date('2026-12-21T06:58:00Z')});
    await page.clock.pauseAt(new Date('2026-12-21T06:59:00Z'));
    await page.goto(require('node:url').pathToFileURL(file).href);
    assert.equal(await page.evaluate(()=>typeof Reminders),'object');
    await page.evaluate(()=>{
      state=fresh(false);
      state.days[0].fixed.push({id:'m',title:'Встреча',start:615,end:660});
      store();
    });
    assert.equal(await page.isVisible('#reminder-toast'),false);
    await page.clock.fastForward(60000);
    assert.match(await page.innerText('#reminder-toast'),/10:15 · Встреча/);
    assert.deepEqual(errors,[]);
  }finally{
    await browser.close();
    for(const name of ['week.html','landing.html','example-week.html','privacy.html','consent.html','privacy.css']){
      await fs.unlink(require('node:path').join(dir,name)).catch(error=>{if(error.code!=='ENOENT')throw error;});
    }
    await fs.rmdir(dir);
  }
});
