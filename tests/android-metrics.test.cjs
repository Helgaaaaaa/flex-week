'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');
const code=fs.readFileSync(require.resolve('../www/android-metrics.js'),'utf8');
function context(native){
  const calls=[],elements=new Map();const get=id=>{if(!elements.has(id))elements.set(id,{hidden:true});return elements.get(id);};
  const box={location:{origin:native?'https://appassets.androidplatform.net':'https://plany-app.ru'},navigator:{userAgent:'FlexWeekAndroid/1'},document:{getElementById:get},LaunchDemo:{active:false},fetch:async p=>{calls.push(p);return {}},Date};
  vm.createContext(box);vm.runInContext(code,box);return {box,calls,get,m:box.AndroidMetrics};
}
const wait=()=>new Promise(r=>setImmediate(r));
test('Android analytics sends only allowlisted actions, respects consent and excludes demo/web',async()=>{
 const {m,calls,get}=context(true);m.init({profile:{},demo:false});await wait();assert.deepEqual(calls,['/__plany_personal/v1/personal','/__plany_personal/v1/status']);
 m.event('personal_task_created');await wait();assert.equal(calls.length,2);
 m.status(true,'receipt',false);m.event('personal_task_created');m.event('personal_task_created');m.event('arbitrary private text');m.recommendation('local-only');m.recommendation('local-only');await wait();assert.equal(calls.filter(x=>x.endsWith('/personal_task_created')).length,1);assert.equal(calls.filter(x=>x.endsWith('/recommendation_shown')).length,1);
 get('android-metrica-optin').onclick();await wait();assert(calls.includes('/__plany_personal/v1/appmetrica'));
 m.sync({profile:{},demo:true});m.event('resource_checkin');await wait();assert(!calls.some(x=>x.endsWith('/resource_checkin')));
 m.sync({profile:{},demo:false});get('android-metrics-deny').onclick();m.event('analytics_opened');await wait();assert(!calls.some(x=>x.endsWith('/analytics_opened')));
 const web=context(false);web.m.init({profile:{}});web.m.status(true,'fake',true);web.m.event('personal_task_created');await wait();assert.deepEqual(web.calls,[]);
});
