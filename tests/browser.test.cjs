'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {startBrowser,firstDemo} = require('./browser-harness.cjs');

test('P1: черновик → пересчёт → отказ → принятие → факт → повторное открытие', {timeout:30000}, async () => {
  const {browser,page,unexpected,errors}=await startBrowser();
  try {
    await firstDemo(page);
    assert.deepEqual(unexpected, [], 'Приложение не запрашивает внешние ресурсы');
    assert.deepEqual(errors, [], 'В браузере нет ошибок JavaScript');
  } finally { await browser.close(); }
});

test('безопасность: тег script в названии остаётся обычным текстом', {timeout:15000}, async () => {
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
  assert.match(await page.textContent('#calendar'),/18:30–19:00 · Отдых/);
  assert.equal(await page.evaluate(()=>state.tasks[0].remaining),0);
 }finally{await browser.close()}
});
