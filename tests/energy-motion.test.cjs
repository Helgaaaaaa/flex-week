const assert=require('node:assert/strict');
const test=require('node:test');
const model=require('../www/energy-motion.js');
test('Ресурсная шкала: неизвестность не становится нулём; точные и высокие оценки не теряются',()=>{
 assert.equal(model.valueOf(''),null);
 assert.equal(model.valueOf('0'),0);
 assert.equal(model.valueOf('24.6'),24.6);
 assert.equal(model.scaleMax(20,40),100);
 assert.equal(model.scaleMax(20,147.2),150);
 assert.equal(model.scaleMax(90,95),170);
 assert.equal(model.quality(null,20,100).tone,'unknown');
 assert.equal(model.quality(0,20,100).tone,'under');
 assert.equal(model.quality(20,20,100).tone,'low');
 assert.equal(model.quality(40,20,100).tone,'steady');
 assert.equal(model.quality(84,20,100).tone,'high');
});

const {startBrowser}=require('./browser-harness.cjs');
test('Ресурсный ползунок с клавиатуры меняет действительное поле; неизвестность обратима',async()=>{
 const b=await startBrowser();const p=b.page;
 try{
  await p.locator('#tab-settings').click();
  const helper=p.locator('#friendly-conditions');
  const cognitive=helper.getByRole('slider',{name:'Умственный ресурс',exact:true});
  assert.equal(await cognitive.count(),1);
  assert.equal(await helper.getByRole('slider',{name:'Физический ресурс',exact:true}).count(),1);
  const card=cognitive.locator('xpath=../..');
  assert.match(await cognitive.getAttribute('aria-valuetext'),/Умеренный запас/);
  await card.getByRole('button',{name:'Не указывать',exact:true}).click();
  assert.equal(await p.locator('#day-cognitive').inputValue(),'');
  assert.match(await cognitive.getAttribute('aria-valuetext'),/Без оценки/);
  await card.getByRole('button',{name:'Вернуть оценку',exact:true}).click();
  assert.equal(await p.locator('#day-cognitive').inputValue(),'40');
  await cognitive.press('Home');
  assert.equal(await p.locator('#day-cognitive').inputValue(),'0');
  assert.match(await cognitive.getAttribute('aria-valuetext'),/Ниже минимума/);
  await cognitive.press('ArrowRight');
  assert.ok(Number(await p.locator('#day-cognitive').inputValue())>0);
  assert.ok(Number(await card.locator('.em-value-fill').getAttribute('width'))>0);
  await p.getByText('Точная настройка',{exact:true}).click();
  await p.locator('#day-cognitive').fill('147.2');
  assert.match(await cognitive.getAttribute('aria-valuetext'),/147,2/);
  assert.equal(await cognitive.inputValue(),'147.2');
  assert.equal(await cognitive.getAttribute('max'),'150');
  assert.deepEqual(b.errors,[]);assert.deepEqual(b.unexpected,[]);
 }finally{await b.browser.close();}
});
