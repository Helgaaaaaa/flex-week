'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {startBrowser}=require('./browser-harness.cjs');

const paint=element=>[getComputedStyle(element).color,getComputedStyle(element).backgroundColor];
const rgb=value=>value.match(/[\d.]+/g).slice(0,3).map(Number);
function ratio(a,b){
  const light=rgb=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
    .reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
  const x=light(rgb(a)),y=light(rgb(b));
  return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
test('theme preferences: dark and light, reload, legible controls, no changes to the plan',async()=>{
  const {browser,page,errors,unexpected}=await startBrowser();
  try{
    await page.click('#tab-settings');
    const original=await page.evaluate(()=>JSON.stringify(state));
    const appearance=page.locator('html');
    const dark=page.locator('[data-appearance=dark]');
    const light=page.locator('[data-appearance=light]');
    assert.equal(await appearance.getAttribute('data-theme'),'light');
    for (const [tab,selector] of [
      ['settings','[data-appearance=light]'],
      ['calendar','.vst .vst-day[aria-pressed=true]'],
      ['tasks','#tasks-section .card'],
      ['analytics','.pa-heat button[aria-pressed=true]'],
      ['facts','.result-history']
    ]){
      await page.click('#tab-'+tab);
      const lightColors=await page.locator(selector).first().evaluate(paint);
      await page.click('#tab-settings');
      await dark.click();
      assert.equal(await dark.getAttribute('aria-pressed'),'true');
      await page.click('#tab-'+tab);
      const darkColors=await page.locator(selector).first().evaluate(paint);
      assert.notEqual(darkColors[1],lightColors[1],selector);
      assert.ok(ratio(...darkColors)>=4.5,selector+' '+darkColors.join(' / '));
      await page.click('#tab-settings');
      await light.click();
    }
    await dark.click();
    assert.equal(await page.evaluate(()=>JSON.stringify(state)),original);
    await page.reload();
    assert.equal(await appearance.getAttribute('data-theme'),'dark');
    await page.click('#tab-settings');
    assert.equal(await dark.getAttribute('aria-pressed'),'true');
    await light.click();
    await page.reload();
    assert.equal(await appearance.getAttribute('data-theme'),'light');
    assert.deepEqual(errors,[]);
    assert.deepEqual(unexpected,[]);
  }finally{await browser.close();}
});
