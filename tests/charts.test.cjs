const {test}=require('node:test');
const assert=require('node:assert/strict');
const {startBrowser}=require('./browser-harness.cjs');
const {seriesFor,periodDates}=require('../www/analytics.js');

test('Графики — отдельные наблюдения, пропуски и граница года',()=>{
  const period=periodDates('2027-01-03','recent');
  assert.equal(period.start,'2026-12-28');
  assert.equal(period.series.length,7);
  const rows=seriesFor({observations:[{date:'2027-01-02',time:840,after:{physical:0,cognitive:30}}],sessions:[{date:'2027-01-01',start:650,end:680}]},[{date:'2027-01-02',time:800,minutes:0,planned:60,levels:{physical:42}}],'2027-01-03',period);
  assert.equal(rows[4].actual,null);
  assert.equal(rows[4].schedule,30);
  assert.equal(rows[5].physical,0);
  assert.equal(rows[5].actual,0);
  assert.equal(rows[5].plan,60);
  assert.equal(rows[6].cognitive,null);
});

test('Аналитика — синхронный выбор дня, месяц, переход назад и скрытие примера',async()=>{
  const {browser,page,errors}=await startBrowser();
  try{
    page.setDefaultTimeout(5000);
    await page.tap('#tab-analytics');
    assert.deepEqual(await page.locator('.pa-segments button').allTextContents(),['Неделя','Месяц']);
    assert.match(await page.innerText('.pa-range strong'),/7 декабря – 13 декабря/);
    await page.selectOption('.pa-range select','recent');
    assert.match(await page.innerText('.pa-range strong'),/3 декабря – 9 декабря/);
    assert.equal(await page.locator('.pa-graph').count(),2);
    assert.match(await page.innerText('.pa-score'),/93%/);
    await page.tap('.pa-energy [data-pa-value="2026-12-08"]');
    assert.match(await page.locator('.pa-read').first().innerText(),/62 мин|1 ч 2 мин/);
    assert.match(await page.innerText('.pa-energy .pa-read'),/66/);
    await page.tap('[data-pa-value="month"]');
    assert.equal(await page.locator('.pa-heat button').count(),31);
    await page.tap('[data-pa-value="-1"]');
    assert.equal(await page.locator('.pa-heat button').count(),30);
    await page.tap('[data-pa-value="1"]');
    await page.tap('[data-pa-action="example"]');
    assert.equal(await page.locator('.pa-energy svg').count(),0);
    assert.match(await page.innerText('.pa-summary'),/1 ч/);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
