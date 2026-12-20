'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {startBrowser,firstDemo} = require('./browser-harness.cjs');

test('P1: черновик → пересчёт → отказ → принятие → факт → повторное открытие', {timeout:60000}, async () => {
  const {browser,page,unexpected,errors}=await startBrowser();
  try {
    await firstDemo(page);
    assert.deepEqual(unexpected, [], 'Приложение не запрашивает внешние ресурсы');
    assert.deepEqual(errors, [], 'В браузере нет ошибок JavaScript');
  } finally { await browser.close(); }
});

test('безопасность: тег script в названии остаётся обычным текстом', {timeout:60000}, async () => {
  const {browser,page,unexpected,errors}=await startBrowser();
  try {
    const literal='<script>';
    const baseline=await page.locator('script').count();
    await page.locator('#add-urgent').click();
    await page.locator('#task-title').fill(literal);
    await page.locator('#save-draft').click();
    const list=page.locator('#tasks-list');
    assert.match(await list.innerText(), /<script>/);
    assert.equal(await list.locator('script').count(),0);
    assert.equal(await page.locator('script').count(),baseline);
    await page.reload();
    await page.locator('#tab-tasks').click();
    assert.match(await list.innerText(), /<script>/);
    assert.equal(await list.locator('script').count(),0);
    assert.deepEqual(unexpected,[]);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});

test('Перезагрузка сохраняет предложение, отказ и повторное принятие резерва (AC-05)', {timeout:60000},async()=>{
 const {browser,page}=await startBrowser();
 try{
  await page.evaluate(()=>{
    const d='2026-12-11',s=fresh(true);
    s.from={date:d,time:1080};s.to=d;s.tasks=[];s.sessions=[];
    s.days=[{date:d,windows:[iv(1080,1140)],rest:[iv(1110,1140)],reserve:[iv(1080,1110)],fixed:[],levels:levels(40,40)}];
    localStorage.setItem(KEY,JSON.stringify(s));
  });
  await page.reload();
  await page.click('#add-urgent');await page.click('#task-sample');
  await page.fill('#task-title','Звонок');
  await page.fill('#task-remaining','30');await page.fill('#task-due-time','18:30');
  await page.click('#activate-task');await page.reload();
  assert.equal(await page.isVisible('#proposal'),true);
  assert.match(await page.textContent('#proposal-list'),/использовано 30 мин, осталось 0/);
  await page.click('#reject-plan');await page.reload();
  assert.match(await page.textContent('#rejected'),/Звонок/);
  assert.match(await page.textContent('#calendar'),/18:00–18:30 · Резерв/);
  await page.click('#suggest-plan');await page.click('#accept-plan');
  assert.doesNotMatch(await page.textContent('#calendar'),/18:00–18:30 · Резерв/);
  await page.click('#tab-facts');await page.selectOption('#fact-session',{index:1});
  for(const [id,n] of Object.entries({minutes:30,cognitive:35,physical:38}))await page.fill('#fact-'+id,String(n));
  await page.click('#save-fact');await page.reload();
  assert.doesNotMatch(await page.textContent('#calendar'),/18:30–19:00 · Отдых/);
  assert.deepEqual(await page.evaluate(()=>state.days[0].rest),[{start:1110,end:1140}]);
  assert.equal(await page.evaluate(()=>state.tasks[0].remaining),0);
 }finally{await browser.close()}
});

test('Другая вкладка не может затереть новый черновик устаревшей копией', {timeout:60000},async()=>{
 const {browser,page,context}=await startBrowser();
 try{
  const second=await context.newPage();await second.goto(page.url());
  await page.click('#add-urgent');await page.fill('#task-title','Новые данные');await page.click('#save-draft');
  await second.locator('#stale[open]').waitFor({timeout:8000});
  await second.keyboard.press('Escape');
  assert.equal(await second.isVisible('#stale'),true);
  await second.click('#reload');await second.click('#tab-tasks');
  assert.match(await second.innerText('#tasks-list'),/Новые данные/);
 }finally{await browser.close()}
});

test('AC-04: вчерашняя сессия без отметки, факт 20 из 120 и повторный вход', {timeout:60000},async()=>{
 const {browser,page}=await startBrowser();
 try{
  await page.evaluate(()=>{
    const s=fresh(true);s.from={date:'2026-12-11',time:540};
    s.tasks[0].remaining=120;s.tasks[0].min=20;s.sessions[0].end=1110;
    s.history.push({date:'2026-12-10',accepted:true,changes:[{title:'Отчёт',reason:'Срочная встреча'}]});
    localStorage.setItem(KEY,JSON.stringify(s));
  });
  await page.reload();await page.click('#tab-facts');
  assert.match(await page.textContent('#facts-list'),/120 мин/);
  await page.selectOption('#fact-session',{index:1});
  await page.click('#result-more summary');
  await page.fill('#fact-date','2026-12-11');
  for(const [id,n] of Object.entries({minutes:20,cognitive:27,physical:39}))await page.fill('#fact-'+id,String(n));
  await page.click('#save-fact');await page.reload();
  const facts=await page.textContent('#facts-list');
  for(const r of [/100 мин/,/Срочная встреча/,/20 мин из 30/,/умственный 27/])assert.match(facts,r);
  assert.equal(await page.locator('#fact-session option').count(),1);
 }finally{await browser.close()}
});

test('Календарь: месяц при открытии, выбор дня, неделя и переход через Новый год', {timeout:60000},async()=>{
 const {browser,page,errors}=await startBrowser();
 try{
  await page.click("#tab-calendar");
  const pick=key=>page.click('[data-vst-focus="'+key+'"]');
  assert.equal(await page.locator('.vst-month .vst-day:not(.adjacent)').count(),31);
  assert.equal(await page.locator('.vst-day[aria-pressed=true] .mark-fixed').count(),1);
  await pick('2026-12-11');
  assert.match(await page.innerText('.vst-detail'),/Свободный резерв/);
  await pick('week');
  assert.equal(await page.locator('.vst-day').count(),7);
  assert.equal(await page.innerText('.vst-day-title'),'11 декабря');
  await pick('month');await pick('next');
  assert.equal(await page.innerText('.vst-range'),'Январь 2027');
  await pick('anchor');
  assert.equal(await page.innerText('.vst-day-title'),'9 декабря');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
test('Два нажатия: перенос, возврат, снятие занятия и отмена задачи с восстановлением', {timeout:60000},async()=>{
 const {browser,page,errors}=await startBrowser();
 try{
  await page.click("#tab-calendar");
  page.setDefaultTimeout(5000);
  const click=id=>page.click('#'+id);
  await page.click('.vst-event-task .vst-event-title');
  assert.match(await page.innerText('#move-auto'),/14.12/);
  await click('move-auto');
  assert.match(await page.innerText('#next-session'),/14.12/);
  await click('undo-session');
  assert.match(await page.innerText('#next-session'),/10.12/);
  await click('tab-plan');await click('change-next');await click('skip-session');
  assert.match(await page.innerText('#rejected'),/Снято с плана/);
  await click('undo-session');
  await click('tab-plan');await click('change-next');await click('cancel-task');
  await page.reload();await click('suggest-plan');
  assert.match(await page.innerText('#proposal-list'),/0 из 0/);
  await click('tab-tasks');assert.match(await page.innerText('#tasks-list'),/Отменена/);
  await click('edit-a');
  assert.match(await page.innerText('#proposal-list'),/60 из 60/);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});

