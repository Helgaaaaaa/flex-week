
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {collect,periodDates,sampleFacts}=require('../www/analytics.js');
test('аналитика: без отметки день не считается нулём, а явные 0 минут сохраняются',()=>{
 const rows=collect([{date:'2026-12-07',minutes:0,planned:25},{date:'2026-12-09',minutes:42,planned:45}], '2026-12-08');
 assert.equal(rows.get('2026-12-07').minutes,0);
 assert.equal(rows.has('2026-12-08'),false);
 assert.equal(rows.has('2026-12-09'),false);
});
test('аналитика: сравнивает только отметки с известным планом, последние ресурсы раздельно',()=>{
 const rows=collect([{date:'2026-12-08',time:1200,minutes:20,levels:{physical:31}},{date:'2026-12-08',time:900,minutes:22,planned:40,levels:{cognitive:30,physical:55}}], '2026-12-09');
 const d=rows.get('2026-12-08');
 assert.equal(d.minutes,42);
 assert.equal(d.matched,40);
 assert.equal(d.matchedActual,22);
 assert.deepEqual(d.levels,{cognitive:30,physical:31});
});
test('аналитика: полная неделя / календарный месяц, пример отмечен как пример',()=>{
 assert.equal(periodDates('2026-12-09','week').start,'2026-12-07');
 assert.equal(periodDates('2028-02-11','month').series.length,29);
 const example=sampleFacts('2026-12-09');
 assert(example.every(x=>x.sample&&x.date<='2026-12-09'));
});

