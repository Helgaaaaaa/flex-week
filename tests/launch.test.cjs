'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const {startBrowser}=require('./browser-harness.cjs');
const origin='https://planner.offline.invalid';
const counter='mc.yandex.ru';
async function setup(configured,offline=false){
  const hits=[];
  const records=[];
  const h=await startBrowser(true,async(route,url)=>{
    const send=(name,body)=>route.fulfill({status:200,contentType:name.endsWith('html')?'text/html; charset=utf-8':'application/javascript; charset=utf-8',body});
    if(url.hostname===counter&&url.pathname==='/metrika/tag.js'){
      hits.push('script');
      await send('tag.js',"const emit=args=>{if(args[1]==='reachGoal')fetch('https://mc.yandex.ru/'+args[2],{mode:'no-cors'});};for(const args of window.ym.a)emit(args);window.ym=(...args)=>emit(args);");
      return true;
    }
    if(url.hostname===counter){hits.push(url.pathname.slice(1));await send('ok','');return true;}
    if(configured&&url.origin===origin&&url.pathname==='/consent.php'){
      const body=route.request().postDataJSON();
      assert.deepEqual(Object.keys(body).sort(),['action','id','revision']);
      records.push(body);
      await route.fulfill({status:offline?503:200,json:{...body,ok:!offline,time:Math.floor(Date.now()/1000)}});
      return true;
    }
    if(configured&&url.origin===origin&&url.pathname==='/index.html'){
      let html=fs.readFileSync(path.join(__dirname,'../www/index.html'),'utf8')
        .replace("connect-src 'none';","connect-src 'self'; frame-src 'self';")
        .replace('<title>','<meta name="plany-metrica" content="12345678"><meta name="consent-revision" content="'+'a'.repeat(64)+'"><title>');
      await send('index.html',html);return true;
    }
    if(configured&&url.origin===origin&&['/metrics.html','/metrics.js'].includes(url.pathname)){
      await send(url.pathname,fs.readFileSync(path.join(__dirname,'../tools/metrica-frame'+path.extname(url.pathname)),'utf8').replace('__PLANY_COUNTER__','12345678'));return true;
    }
  });
  return {...h,hits,records};
}
test('Недоступный журнал согласий не включает Метрику и не блокирует план',async()=>{
  const {browser,page,hits}=await setup(true,true);
  try{
    await page.goto(origin+'/index.html?demo=1');
    await page.click('#launch-analytics summary');
    await page.check('#agree-stats');await page.click('#launch-allow');
    await page.getByText('Согласие не подтверждено',{exact:false}).waitFor({timeout:4000});
    await page.click('#launch-run');await page.click('#accept-plan');
    assert.deepEqual(hits,[]);
  }finally{await browser.close();}
});
test('Public landing: direct mobile demo, real reschedule and isolated stored plan', {timeout:30000}, async()=>{
  const {browser,page,errors,unexpected}=await setup(false);
  try{
    await page.evaluate(()=>localStorage.setItem('flex-android-p1-v1','{"test":"leave alone"}'));
    await page.goto(origin+'/landing.html');
    await page.locator('.cta').click();
    assert.match(page.url(),/demo=1/);
    await page.locator('#launch-run').click();
    assert.match(await page.locator('#proposal-list').innerText(),/150 из 150/);
    assert.match(await page.locator('#proposal-list').innerText(),/14\.12/);
    await page.locator('#accept-plan').click();
    await page.reload();
    assert.equal(await page.evaluate(()=>state.history.filter(x=>x.accepted).length),1);
    assert.equal(await page.evaluate(()=>localStorage.getItem('flex-android-p1-v1')),'{"test":"leave alone"}');
    assert.equal(await page.locator('#launch-analytics').isVisible(),false);
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  }finally{await browser.close();}
});
test('Launch analytics: refusal sends nothing; opt-in sends only ordered demo labels once', {timeout:35000}, async()=>{
  const {browser,page,context,hits,errors}=await setup(true);
  try{
    await page.goto(origin+'/index.html?demo=1');
    assert.deepEqual(hits,[]);
    await page.locator('#launch-analytics summary').click();
    await page.locator('#launch-deny').click();
    await page.locator('#launch-run').click();
    await page.locator('#accept-plan').click();
    await page.reload();
    assert.deepEqual(hits,[]);
    const second=await context.newPage();
    await second.goto(origin+'/index.html?demo=1');
    await second.locator('#launch-analytics summary').click();
    assert.equal(await second.isChecked('#agree-stats'),false);assert.equal(await second.isDisabled('#launch-allow'),true);await second.check('#agree-stats');await second.locator('#launch-allow').click();
    assert.deepEqual(hits,[]);
    await second.locator('#launch-run').click();
    await second.locator('#reject-plan').click();
    await second.locator('#suggest-plan').click();
    const accepted=second.waitForRequest(r=>r.url().includes('mc.yandex.ru/plan_accepted'),{timeout:4000});
    await second.locator('#accept-plan').click();
    await accepted;
    await second.reload();
    assert.deepEqual(hits,['script','demo_started','proposal_shown','plan_accepted']);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
test('Launch analytics: withdrawal suppresses plan acceptance', {timeout:30000}, async()=>{
  const {browser,page,hits,records}=await setup(true);
  try{
    await page.goto(origin+'/index.html?demo=1');
    await page.locator('#launch-analytics summary').click();
    await page.check('#agree-stats');await page.locator('#launch-allow').click();
    const shown=page.waitForRequest(r=>r.url().includes('mc.yandex.ru/proposal_shown'),{timeout:4000});
    await page.locator('#launch-run').click();
    await shown;
    await page.locator('#launch-deny').click();
    await page.getByText('Отзыв сохранён',{exact:false}).waitFor({timeout:4000});
    assert.deepEqual(records.map(r=>r.action),['grant','revoke']);
    assert.equal(records[0].id,records[1].id);
    await page.locator('#accept-plan').click();
    await page.reload();
    assert.deepEqual(hits,['script','demo_started','proposal_shown']);
  }finally{await browser.close();}
});
