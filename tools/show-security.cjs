'use strict';
// Separate temporary Chromium profile. All app requests stay inside Playwright.
const {chromium}=require('playwright');
const {browserPath}=require('../tests/browser-harness.cjs');
const {readFile}=require('node:fs/promises');
const {join,extname}=require('node:path');
const assert=require('node:assert/strict');
const check=process.argv.includes('--check');
const shell=`<!doctype html><html lang="ru"><meta charset="utf-8"><title>Планы? · Проверка сохранения</title>
<style>body{margin:0;background:linear-gradient(120deg,#f0f9df,#e5f5f6);font:17px system-ui;color:#173b32}main{max-width:970px;margin:auto;padding:16px}h1{font-size:26px;margin:0}p{min-height:45px}section{display:flex;gap:22px}article{width:48%}iframe{width:100%;height:65vh;border:1px solid #c5dcd5;border-radius:20px;margin-top:8px}button{background:#365e53;color:white;font:inherit;border:none;border-radius:18px;padding:12px 24px;float:right;cursor:pointer}button:disabled{opacity:.55}</style>
<main><button id="next">Показать</button><h1>Как защитить план от перезаписи</h1>
<p id="info">В двух окнах открыт один учебный план. Раньше старая версия могла затереть новые задачи.</p>
<section><article><b>1 · Добавляем задачу</b><iframe name="first" src="/index.html"></iframe></article>
<article><b>2 · Проверяем старую копию</b><iframe name="second" src="/index.html"></iframe></article></section></main></html>`;
(async()=>{
  const browser=await chromium.launch({executablePath:browserPath(chromium),headless:check});
  try{
    const p=await browser.newPage({viewport:{width:1080,height:800},locale:'ru-RU'});
    p.setDefaultTimeout(7500);
    await p.route('**/*',async r=>{
      const u=new URL(r.request().url());
      if(u.origin!=='https://demo.invalid')return r.abort();
      if(u.pathname==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:shell});
      if(!/^\/[\w.-]+\.(js|css|html)$/.test(u.pathname))return r.abort();
      const type={'.html':'text/html','.js':'application/javascript','.css':'text/css'}[extname(u.pathname)];
      return r.fulfill({contentType:type+'; charset=utf-8',body:await readFile(join(__dirname,'../www',u.pathname.slice(1)))});
    });
    await p.goto('https://demo.invalid/');
    const a=p.frame({name:'first'}),b=p.frame({name:'second'});
    const next=async(label,explanation)=>{
      await p.evaluate(([l,e])=>{const btn=document.querySelector('button');btn.textContent=l;btn.disabled=false;btn.onclick=()=>btn.disabled=true;document.querySelector('p').textContent=e;},[label,explanation]);
      if(check)await p.click('button');
      await p.locator('button:disabled').waitFor({timeout:0});
    };
    await a.click('#welcome-demo');if(await b.isVisible('#welcome-demo'))await b.click('#welcome-demo');
    await a.click('#add-urgent');await a.fill('#task-title','Сдать проект');
    await next('Сохранить задачу','В двух окнах открыт один учебный план. Раньше старая версия могла затереть новые задачи. Сохраним «Сдать проект» слева.');
    await a.click('#save-draft');await b.locator('#stale[open]').waitFor();
    await b.locator('#reload').press('Escape');
    assert(await b.isVisible('#stale'));
    await next('Обновить справа','Второе окно заметило изменение и заблокировало старую копию. Даже после Escape предупреждение осталось. Теперь обновим план.');
    await b.click('#reload');await b.click('#tab-tasks');
    assert.match(await b.innerText('#tasks-list'),/Сдать проект/);
    await next('Завершить','Проверка пройдена. В правом окне есть задача «Сдать проект». Устаревшая вкладка не затёрла новую запись.');
    console.log('PASS: stale copy blocked; Escape retained warning; task survived reload');
  }finally{await browser.close();}
})().catch(e=>{if(!/has been closed|Target closed/.test(e.message)){console.error(e);process.exitCode=1;}});
