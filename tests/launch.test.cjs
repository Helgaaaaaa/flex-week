'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const {startBrowser}=require('./browser-harness.cjs');
const origin='https://planner.offline.invalid';
const counter='plany-fixture.goatcounter.com';
async function setup(configured){
  const hits=[];
  const h=await startBrowser(true,async(route,url)=>{
    if(url.hostname===counter){
      hits.push({event:url.searchParams.get('p'),keys:[...url.searchParams.keys()],headers:await route.request().allHeaders()});
      await route.fulfill({status:200,body:''});
      return true;
    }
    if(configured&&url.origin===origin&&url.pathname==='/index.html'){
      let html=fs.readFileSync(path.join(__dirname,'../www/index.html'),'utf8')
        .replace("connect-src 'none';","connect-src https://"+counter+"/count;")
        .replace('<title>','<meta name="plany-counter" content="'+counter+'"><title>');
      await route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html});
      return true;
    }
  });
  return {...h,hits};
}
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
    await second.locator('#launch-allow').click();
    assert.deepEqual(hits,[]);
    await second.locator('#launch-run').click();
    await second.locator('#reject-plan').click();
    await second.locator('#suggest-plan').click();
    const accepted=second.waitForRequest(r=>r.url().includes('p=plan_accepted'),{timeout:4000});
    await second.locator('#accept-plan').click();
    await accepted;
    await second.reload();
    assert.deepEqual(hits.map(x=>x.event),['demo_started','proposal_shown','plan_accepted']);
    for(const h of hits){assert.deepEqual(h.keys,['p','e']);assert.equal(h.headers.referer,undefined);assert.equal(h.headers.cookie,undefined);}
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
test('Launch analytics: withdrawal suppresses plan acceptance', {timeout:30000}, async()=>{
  const {browser,page,hits}=await setup(true);
  try{
    await page.goto(origin+'/index.html?demo=1');
    await page.locator('#launch-analytics summary').click();
    await page.locator('#launch-allow').click();
    const shown=page.waitForRequest(r=>r.url().includes('p=proposal_shown'),{timeout:4000});
    await page.locator('#launch-run').click();
    await shown;
    await page.locator('#launch-deny').click();
    await page.locator('#accept-plan').click();
    await page.reload();
    assert.deepEqual(hits.map(x=>x.event),['demo_started','proposal_shown']);
  }finally{await browser.close();}
});
