'use strict';
const {chromium}=require('playwright');
const {readFileSync}=require('node:fs');
const {join,resolve,extname}=require('node:path');
const assert=require('node:assert/strict');
const dir=resolve(process.argv[2]);
const site='https://plany-app.ru';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.FLEX_BROWSER||'/usr/bin/google-chrome',headless:true});
 try {
  const context=await browser.newContext({viewport:{width:390,height:740}});
  const calls=[], choices=[], external=[];
  const page=await context.newPage();
  await context.exposeBinding('captureMetrica',(_,args)=>calls.push(args));
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.hostname==='mc.yandex.ru'){
    external.push(url.pathname);
    // Synthetic vendor implementation: replay queue and acknowledge goal callbacks.
    return route.fulfill({contentType:'application/javascript',body:`const old=window.ym;window.ym=(...a)=>{captureMetrica(a.slice(0,4));if(typeof a[4]==='function')a[4]();};for(const a of old.a||[])window.ym(...a);`,headers:{'Access-Control-Allow-Origin':'*'}});
   }
   if(url.origin!==site)return route.abort();
   if(url.pathname==='/landing-consent.php'){
    const body=route.request().postDataJSON();choices.push(body.action);
    return route.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,id:body.id,revision:body.revision,time:Math.floor(Date.now()/1000)})});
   }
   if(url.pathname==='/app.html'||url.pathname==='/download.php')return route.fulfill({contentType:'text/html',body:'Destination'});
   const file=join(dir,url.pathname==='/'?'index.html':url.pathname);
   try{return route.fulfill({contentType:({'.html':'text/html','.js':'application/javascript','.css':'text/css'})[extname(file)]||'application/octet-stream',body:readFileSync(file),headers:{'X-Frame-Options':url.pathname==='/landing-meter-frame.html'?'SAMEORIGIN':'DENY'}});}catch{return route.fulfill({status:404,body:''});}
  });
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto(site+'/?utm_source=vk&utm_medium=community&utm_campaign=pilot_launch&email=private@example.test');
  await page.locator('#landing-allow').waitFor();assert.equal(external.length,0);
  await page.click('#landing-deny');assert.equal(external.length,0);
  await page.locator('a[data-landing-goal="web_app_open"]').last().click();await page.waitForURL('**/app.html');assert.equal(external.length,0);
  await page.goto(site+'/?utm_source=vk&utm_medium=community&utm_campaign=pilot_launch&email=private@example.test');
  await page.click('#landing-choice');await page.click('#landing-allow');
  await page.waitForFunction(()=>!!document.querySelector('iframe'));
  // Wait on actual mock tag calls, then exercise all three destinations.
  for(let i=0;i<80&&calls.length<2;i++)await new Promise(r=>setTimeout(r,25));
  assert.equal(calls.filter(a=>a[1]==='hit').length,1);assert(!JSON.stringify(calls).includes('private@example.test'));
  assert.equal(calls[0][2].webvisor,false);assert.equal(calls[0][2].clickmap,false);
  for(const [name,dest] of [['apk_download','download.php'],['demo_open','app.html?demo=1'],['web_app_open','app.html']]){
   await page.locator(`a[data-landing-goal="${name}"]`).last().click();await page.waitForURL(site+'/'+dest);assert.equal(calls.filter(a=>a[1]==='reachGoal'&&a[2]===name).length,1);
   await page.goto(site+'/');
  }
  await page.click('#landing-choice');await page.click('#landing-deny');assert.equal(await page.locator('iframe').count(),0);assert.deepEqual(choices,['grant','revoke']);
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS: no vendor before consent/refusal, pageview, sanitized UTM, three goals, destination navigation, revoke. Vendor API mocked.');
 } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
