'use strict';

const { accessSync, constants, existsSync } = require('node:fs');
const { readFile } = require('node:fs/promises');
const { resolve, extname, sep } = require('node:path');
const assert = require('node:assert/strict');

const origin = 'https://planner.offline.invalid';
const www = resolve(__dirname, '../www');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };

function browserPath(chromium, env=process.env) {
  const candidates = [
    env.FLEX_BROWSER,
    chromium.executablePath(),
    '/tmp/chromium',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ...[env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean).flatMap(dir => [
      resolve(dir, 'Google/Chrome/Application/chrome.exe'),
      resolve(dir, 'Microsoft/Edge/Application/msedge.exe')
    ])
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      accessSync(candidate, constants.X_OK);
      // A dangling Debian wrapper may be present even when Chromium isn't.
      if (candidate === '/usr/bin/chromium' && !existsSync('/usr/lib/chromium/chromium')) continue;
      return candidate;
    } catch {}
  }
}

async function startBrowser(welcome=false, customize) {
  let chromium;
  try { ({chromium}=require('playwright')); }
  catch { throw new Error('Для браузерных тестов нужен Playwright: npm install; npx playwright install chromium'); }
  const executablePath = browserPath(chromium);
  if (!executablePath) throw new Error('Нужен Chromium или Chrome/Edge. Запусти npx playwright install chromium либо задай FLEX_BROWSER.');
  const browser = await chromium.launch({executablePath, headless: true});
  let context;
  try {
    context = await browser.newContext({
      viewport: {width: 400,height: 660}, deviceScaleFactor: 1.5,
      isMobile: true, hasTouch: true, locale: 'ru-RU', timezoneId:'Europe/Moscow'
    });
    const unexpected = [];
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if(await customize?.(route,url))return;
      if (url.origin !== origin || route.request().method() !== 'GET') {
        unexpected.push(route.request().url());
        return route.abort();
      }
      const path = resolve(www, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
      const type = mime[extname(path)];
      if (!path.startsWith(www + sep) || !type) return route.fulfill({status:404, body:'Not found'});
      try {
        return await route.fulfill({status: 200, contentType:type, body:await readFile(path)});
      } catch {
        return route.fulfill({status: 404, body:'Not found'});
      }
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(origin+'/');
    if(!welcome)await page.click('#welcome-demo');
    return {browser, context, page, unexpected, errors};
  } catch (e) {
    await browser.close();
    throw e;
  }
}

async function hasText(locator, expected) {
  const text = await locator.innerText({timeout:5000});
  assert.match(text,expected);
  return text;
}

async function firstDemo(page, {title='Срочно: обновить расчёты', capture=async()=>{}}={}) {
  await page.locator('#tab-plan').waitFor();
  await page.click('#tab-calendar');
  const calendar = page.locator('#calendar');
  const list=page.locator('.calendar-list');
  if(await list.count() && !(await list.getAttribute('open')!==null)) await list.locator('summary').click();
  const originally = await hasText(calendar, /10\.12[\s\S]*18:00–19:00 · Подготовить отчёт/);
  const originallyProtected = await page.evaluate(()=>state.days.map(d=>d.rest));
  await capture('План до изменений', 'В существующем плане задача A уже занимает окно в четверг.', '#calendar');
  await page.click('#tab-plan');
  await page.locator('#add-urgent').click();
  await page.locator('#task-title').fill(title);
  await page.locator('#save-draft').click();
  await hasText(page.locator('#tasks-list'), /черновик/i);
  await page.locator('#tab-calendar').click();
  assert.equal(await calendar.innerText(),originally,'Черновик не меняет принятый план');
  await page.locator('#tab-tasks').click();
  await capture('Сохранён черновик', 'Чтобы не потерять дело, достаточно названия. Расписание ещё не изменилось.', '#tasks-list');
  await page.locator('#task-sample').click();
  await capture('Детали обязательства', '90 минут до пятницы. Допустимые сессии по 30–60 минут.', '#task-title');
  await page.locator('#activate-task').click();
  await page.locator('#accept-plan').waitFor();
  const proposal = await hasText(page.locator('#proposal-list'), /14\.12|14 декабря|2026-12-14/);
  assert.match(proposal,/150 из 150 мин размещено/);
  assert.match(proposal,/Подготовить отчёт\s+10\.12 · 18:00–19:00 → 14\.12 · 18:00–19:00/);
  assert.ok(proposal.includes(title),'Предложение перечисляет новое обязательство');
  await capture('Предложение переноса', 'Система размещает все 90 минут до пятницы и переносит задачу A на понедельник.', '#proposal-list');
  await page.locator('#reject-plan').click();
  await page.locator('#accept-plan').waitFor({state:'hidden'});
  await page.click('#tab-calendar');
  assert.equal(await calendar.innerText(),originally,'Отказ сохраняет прежний календарь');
  await page.click('#tab-plan');
  assert.ok((await hasText(page.locator('#rejected'), /предложение отклонено/i)).includes(title));
  await capture('План можно отклонить', 'После отказа старое расписание остаётся, срочная задача не исчезает.', '#suggest-plan');
  await page.locator('#suggest-plan').click();
  await page.locator('#accept-plan').click();
  await page.locator('#accept-plan').waitFor({state:'hidden'});
  await page.click('#tab-calendar');
  const committed = await calendar.innerText();
  assert.match(committed,/14\.12[\s\S]*18:00–19:00 · Подготовить отчёт/);
  assert.equal(committed.split(title).length-1,2,'Новое обязательство состоит из двух сессий');
  assert.doesNotMatch(committed,/ · Отдых/);
  assert.deepEqual(await page.evaluate(()=>state.days.map(d=>d.rest)),originallyProtected);
  assert.equal(await page.evaluate(()=>state.sessions.some(s=>obj(s.date)?.rest.some(r=>r.start<s.end&&r.end>s.start))),false);
  await capture('План применён', 'Только после подтверждения календарь меняется. Защищённый отдых остаётся.', '#calendar');

  await page.locator('#tab-facts').click();
  assert.equal(await page.locator('#facts-section h2').first().innerText(),'Итоги дела');
  const fact = page.locator('#fact-session');
  const label = (await fact.locator('option').allTextContents()).find(text=>text.includes(title));
  assert.ok(label, 'В списке занятий должна быть сессия принятой срочной задачи');
  await fact.selectOption({label});
  await page.locator('#fact-minutes').fill('20');
  await page.locator('#fact-cognitive').fill('35');
  await page.locator('#fact-physical').fill('40');
  await page.locator('#save-fact').click();
  await hasText(page.locator('#facts-list'), /20\s*(мин|м)/i);
  await capture('Сохранён факт выполнения', 'Записано 20 минут и фактическое состояние. Осталось 70 минут.', '#facts-list');
  await page.reload();
  await page.locator('#tab-facts').click();
  await hasText(page.locator('#facts-list'), /20\s*(мин|м)/i);
  await page.locator('#tab-tasks').click();
  await hasText(page.locator('#tasks-list'), /70\s*(мин|м)/i);
  await capture('При повторном открытии', 'История сохранена, остаток по задаче 70 минут. Ничего вводить заново не нужно.', '#tasks-list');
}

module.exports={browserPath,startBrowser,hasText,firstDemo};
