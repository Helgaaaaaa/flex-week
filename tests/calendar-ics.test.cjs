'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parse}=require('../www/calendar-ics.js');
const {startBrowser}=require('./browser-harness.cjs');
const ics=(...lines)=>['BEGIN:VCALENDAR','VERSION:2.0',...lines,'END:VCALENDAR',''].join('\r\n');
const event=(uid,...lines)=>['BEGIN:VEVENT','UID:'+uid,...lines,'END:VEVENT'];
const tz=['BEGIN:VTIMEZONE','TZID:Europe/Moscow','BEGIN:STANDARD','DTSTART:19700101T000000','TZOFFSETFROM:+0300','TZOFFSETTO:+0300','END:STANDARD','END:VTIMEZONE'];
const window={from:'2026-12-21',to:'2027-01-03',minute:0};
test('ICS: recurrence exceptions, transparency, cancellation, a duplicate, a folded title, and timezone',()=>{
 const text=ics(...tz,
   ...event('series','DTSTART;TZID=Europe/Moscow:20261221T100000','DTEND;TZID=Europe/Moscow:20261221T110000','RRULE:FREQ=WEEKLY;COUNT=3','SUMMARY:Weekly'),
   ...event('series','RECURRENCE-ID;TZID=Europe/Moscow:20261228T100000','DTSTART;TZID=Europe/Moscow:20261228T140000','DTEND;TZID=Europe/Moscow:20261228T150000','SUMMARY:Moved'),
   ...event('series','RECURRENCE-ID;TZID=Europe/Moscow:20270104T100000','STATUS:CANCELLED'),
   ...event('free','DTSTART:20261221T100000','DTEND:20261221T110000','TRANSP:TRANSPARENT','SUMMARY:Free'),
   ...event('one','DTSTART:20261221T130000','DTEND:20261221T133000','SUMMARY:Long ti',' tle'),
   ...event('one','DTSTART:20261221T130000','DTEND:20261221T133000','SUMMARY:Long title'),
   ...event('cancel','DTSTART:20261221T090000','DTEND:20261221T093000','STATUS:CANCELLED'),
   ...event('unknown','DTSTART;TZID=Unknown/Invalid:20261221T110000','DTEND;TZID=Unknown/Invalid:20261221T120000','SUMMARY:Unknown zone'));
 const result=parse(text,{...window,to:'2027-01-04'});
 assert.deepEqual(result.rows.map(r=>[r.date,r.title]),[['2026-12-21','Weekly'],['2026-12-21','Long title'],['2026-12-28','Moved']]);
 assert.equal(result.stats.invalid,1);
 assert.ok(!JSON.stringify(result.rows).includes('series'));
});
test('ICS: floating multi-day event, all-day exclusive DTEND, invalid calendar',()=>{
 const file=ics(...event('night','DTSTART:20261221T233000','DTEND:20261222T001500','SUMMARY:Night'),
   ...event('holiday','DTSTART;VALUE=DATE:20261223','DTEND;VALUE=DATE:20261224','SUMMARY:Day'));
 const rows=parse(file,window).rows;
 assert.deepEqual(rows.map(x=>[x.date,x.start,x.end,x.allDay]),[['2026-12-21',1410,1440,false],['2026-12-22',0,15,false],['2026-12-23',0,1440,true]]);
 assert.throws(()=>parse('not a calendar',window),/format/);
});
test('setup import previews, leaves the demo untouched, and avoids duplicates after reload',async()=>{
 const {browser,page,errors,unexpected}=await startBrowser(true);
 try{
  await page.clock.setFixedTime(new Date('2026-12-21T06:00:00Z'));
  const file={name:'fixture.ics',mimeType:'text/calendar',buffer:Buffer.from(ics(
   ...event('private@example.test','DTSTART:20261221T070000Z','DTEND:20261221T080000Z','SUMMARY:<script>','DESCRIPTION:SECRET_TEST_DESCRIPTION'),
   ...event('rest-overlap','DTSTART:20261221T130000','DTEND:20261221T143000','SUMMARY:Review'),
   ...event('ignored','DTSTART:20261221T100000','DTEND:20261221T110000','TRANSP:TRANSPARENT','SUMMARY:Free')
  ))};
  await page.click('#welcome-start');
  await page.click('#setup-ics');
  await page.locator('#ics-file').setInputFiles(file);
  await page.locator('#ics-list .ics-item').first().waitFor();
  assert.equal(await page.locator('#ics-list .ics-item').count(),2);
  assert.equal(await page.locator('#ics-list script').count(),0);
  assert.equal(await page.locator('#ics-list .ics-item small').first().innerText(),'21.12 · 10:00–11:00');
  assert.equal(await page.evaluate(()=>state.days.flatMap(d=>d.fixed).some(f=>f.importKey)),false);
  await page.click('#ics-apply');
  await page.click('#setup-form .primary');
  await page.locator('#welcome').waitFor({state:'hidden',timeout:5000});
  assert.equal(await page.evaluate(()=>state.demo),false);
  const fixed=await page.evaluate(()=>obj('2026-12-21').fixed);
  assert.deepEqual(fixed.map(f=>[f.title,f.start,f.end,Object.values(f.cost)]),[['<script>',600,660,[null,null]],['Review',780,870,[null,null]]]);
  assert.ok(!JSON.stringify(fixed).includes('private@example.test'));
  assert.ok(!JSON.stringify(fixed).includes('SECRET_TEST_DESCRIPTION'));
  const schedule=await page.evaluate(()=>{
    const d=obj('2026-12-21');
    const result=Engine.plan(state).days[0];return [result.fixedConflicts,ScheduleTimeline.dayInfo(state,d.date,[]).open,result.unknown,result.remaining];
  });
  assert.deepEqual(schedule[0],[]);
  assert.equal(schedule[2].length,2);
  assert.deepEqual(schedule[3],{cognitive:null,physical:null});
  assert.equal(schedule[1].some(w=>w.start<660&&w.end>600),false);
  await page.reload();
  await page.click('#tab-settings');
  await page.locator('#settings-section [data-import-calendar]').click();
  await page.locator('#ics-file').setInputFiles(file);
  await page.locator('#ics-list .ics-item').first().waitFor();
  assert.match(await page.locator('#ics-status').innerText(),/Уже есть: 2/);
  assert.equal(await page.isDisabled('#ics-apply'),true);
  await page.click('#ics-review-load');
  assert.equal(await page.locator('#ics-list .ics-item').count(),2);
  assert.equal(await page.isDisabled('#ics-apply'),true);
  await page.selectOption('#ics-rate-mode','normal');
  await page.click('#ics-apply');
  await page.reload();
  const rated=await page.evaluate(()=>[obj('2026-12-21').fixed.map(f=>[f.importLoad,...Object.values(f.cost)]),Engine.plan(state).days[0].unknown]);
  assert.deepEqual(rated,[[['rated',10,4],['rated',15,6]],[]]);
  assert.deepEqual(errors,[]);
  assert.deepEqual(unexpected,[]);
 }finally{await browser.close();}
});

test('native picker may dismiss the modal; a matching result restores preview without auto-import',async()=>{
 const {browser,page,errors}=await startBrowser(true);
 try{
  await page.addInitScript(()=>Object.defineProperty(navigator,'userAgent',{get:()=> 'Test FlexWeekAndroid/1'}));
  await page.clock.setFixedTime(new Date('2026-12-21T06:00:00Z'));
  await page.reload();
  await page.click('#welcome-start');await page.click('#setup-ics');
  assert.equal(await page.locator('#ics-file').isVisible(),false);
  assert.equal(await page.locator('#ics-native-file').isVisible(),true);
  // Simulate the OS briefly hiding the modal; no browser attempts the custom protocol.
  await page.evaluate(()=>{
    const link=document.querySelector('#ics-native-file');
    link.addEventListener('click',event=>event.preventDefault(),{once:true});
    link.click();document.querySelector('#calendar-import').close();
  });
  await page.waitForTimeout(100);
  const bytes=Buffer.from(ics(...event('native-test','DTSTART:20261221T100000','DTEND:20261221T110000','SUMMARY:Контрольная встреча'))).toString('base64');
  await page.evaluate(data=>{CalendarImport.nativeChunk(data);CalendarImport.finishNative('ok');},bytes);
  await page.locator('#ics-list .ics-item b').first().waitFor();
  assert.equal(await page.locator('#ics-list .ics-item b').first().innerText(),'Контрольная встреча');
  assert.equal(await page.evaluate(()=>state.days.flatMap(d=>d.fixed).some(f=>f.importKey)),false);
  await page.click('#ics-close');
  await page.click('#setup-close');
  await page.evaluate(data=>{CalendarImport.nativeChunk(data);CalendarImport.finishNative('ok');},bytes);
  assert.equal(await page.locator('#calendar-import').isVisible(),false);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
