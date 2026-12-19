'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {shiftBlock,collides}=require('../www/brick-motion.js');

test('Drag snaps to the 15 minute grid without changing duration or id',()=>{
  const original={a:540,b:593,i:7};
  assert.deepEqual(shiftBlock(original,23),{a:570,b:623,i:7});
  assert.deepEqual(original,{a:540,b:593,i:7});
});
test('Drag stays within day boundaries, including off-grid duration',()=>{
  assert.deepEqual(shiftBlock({a:5,b:57,i:2},-340),{a:0,b:52,i:2});
  assert.deepEqual(shiftBlock({a:1100,b:1157,i:1},700),{a:1383,b:1440,i:1});
});
test('Blocks can touch, but not overlap another block in the same lane',()=>{
  const lane=[{a:540,b:600,i:1},{a:615,b:660,i:2}];
  assert.equal(collides({a:555,b:615,i:1},lane),false);
  assert.equal(collides({a:560,b:620,i:1},lane),true);
  assert.equal(collides(lane[0],lane),false);
});
