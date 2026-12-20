'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {dayInfo,monday}=require('../www/timeline.js');
test('Week starts Monday across a year boundary',()=>{
  assert.equal(monday('2027-01-01'),'2026-12-28');
});
test('Occupancy counts overlapping blocks once and keeps rest and reserve apart',()=>{
 const state={days:[{date:'2026-12-10',windows:[{start:540,end:600},{start:570,end:660}],rest:[{start:600,end:615}],fixed:[{start:570,end:600,title:'Встреча'}],reserve:[{start:620,end:650}]}],tasks:[{id:'a',title:'Отчёт'}]};
 const info=dayInfo(state,'2026-12-10',[{taskId:'a',date:'2026-12-10',start:595,end:630}]);
 assert.deepEqual(info.working,[{start:540,end:600},{start:615,end:660}]);
 assert.equal(info.total,105);
 assert.equal(info.busy,45);
 assert.equal(info.held,20);
 assert.equal(info.available,40);
 assert.equal(info.conflict,true);
});
test('No forecast is manufactured for a day with no conditions',()=>{
 const info=dayInfo({days:[],tasks:[]},'2026-12-11',[]);
 assert.equal(info.day,undefined);
 assert.equal(info.total,0);
 assert.equal(info.available,0);
});

test('Месяц: конец года и последний день февраля',()=>{
 const {monthStep}=require('../www/timeline.js');
 assert.equal(monthStep('2026-12-31',1),'2027-01-31');
 assert.equal(monthStep('2027-01-31',1),'2027-02-28');
 assert.equal(monthStep('2028-03-31',-1),'2028-02-29');
});
