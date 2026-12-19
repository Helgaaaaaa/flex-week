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
