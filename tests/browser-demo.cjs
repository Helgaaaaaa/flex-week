'use strict';

const {mkdirSync,writeFileSync}=require('node:fs');
const {join,resolve}=require('node:path');
const {startBrowser,firstDemo}=require('./browser-harness.cjs');

const out=resolve(process.argv[2]||'/tmp/flex-p1-frames');
mkdirSync(out,{recursive:true});

(async()=>{
 const {browser,page,errors,unexpected}=await startBrowser();
 const frames=[];
 const started=performance.now();
 async function capture(title,note,target){
  await page.locator(target).evaluate(el=>el.scrollIntoView({block:'start'})).catch(()=>{});
  const name=String(frames.length).padStart(4,'0')+'.png';
  await page.screenshot({path:join(out,name),timeout:10000});
  frames.push({name,ms:Math.round(performance.now()-started),title,note});
 }
 try{
  await capture('Гибкое расписание · P1','Демонстрация на условных данных. Мобильное представление в Chromium.','header');
  await firstDemo(page,{capture});
  if(errors.length||unexpected.length)throw Error(JSON.stringify({errors,unexpected}));
  writeFileSync(join(out,'frames.json'), JSON.stringify(frames));
 }finally{
  await browser.close();
 }
 console.log('Recorded',frames.length,'app states to',out);
})().catch(err=>{console.error(err);process.exitCode=1;});
