'use strict';
const CalendarImport=(()=>{
  let mode='profile',staged=[],choices=[],revision=0,review=false;
  let scope='',source=null,nativeTicket=null,nativeChunks=[],nativeSize=0;
  const localHorizon=()=>mode==='setup'?{from:isoToday(),to:plusDays(isoToday(),13),minute:new Date().getHours()*60+new Date().getMinutes()}:{from:state.from.date,to:state.to,minute:state.from.time};
  const isMatching=(r,f)=>f.importKey===r.key||(f.start===r.start&&f.end===r.end&&f.title===r.title);
  function clean(){choices=[];source=null;$('ics-list').replaceChildren();$('ics-apply').disabled=true;$('ics-status').textContent='';$('ics-select-all').checked=false;$('ics-select-all').indeterminate=false;$('ics-select-all').disabled=true;}
  function id(){
    const h=localHorizon();return [mode,state.demo,h.from,h.to,mode==='setup'?'':h.minute].join('/');
  }
  const rates={light:[5,2],normal:[10,4],high:[18,8],zero:[0,0]};
  function chosenRate(){
    const mode=$('ics-rate-mode').value;
    if(mode==='unknown')return null;
    if(mode!=='custom')return rates[mode];
    const fields=['ics-rate-cognitive','ics-rate-physical'].map($);
    if(fields.some(input=>input.value.trim()===''||!input.validity.valid))return undefined;
    return fields.map(input=>Number(input.value));
  }
  function costFor(row,rate){return rate?levels(rate[0]*(row.end-row.start)/60,rate[1]*(row.end-row.start)/60):levels(null,null);}
  function normalize(target){
    let changed=false;
    for(const d of target.days||[])for(const f of d.fixed||[]){
      if(f.importKey&&!f.importLoad){
        f.cost=levels(null,null);f.importLoad='unknown';changed=true;
      }
    }
    return changed;
  }
  function count(){
    const eligible=choices.filter(x=>!x.input.disabled);
    const n=eligible.filter(x=>x.input.checked).length;
    const rate=chosenRate();
    $('ics-custom-rate').hidden=$('ics-rate-mode').value!=='custom';
    $('ics-rate-help').textContent=rate===undefined?'Укажи обе оценки от 0 до 100.':rate===null?'Без оценки этот день не участвует в автоматическом размещении дел. Время встречи всё равно занято.':'Оценка в баллах за час. Для каждого события она пересчитывается по длительности.';
    $('ics-apply').disabled=!n||rate===undefined||(review&&rate===null);
    const verb=review?'Сохранить оценки':'Добавить';
    $('ics-apply').textContent=n?verb+': '+n:verb;
    $('ics-select-all').checked=!!n&&n===eligible.length;
    $('ics-select-all').indeterminate=n>0&&n<eligible.length;
    $('ics-select-all').disabled=!eligible.length;
  }
  function show(found){
    const mount=$('ics-list');mount.replaceChildren();choices=[];
    let duplicate=0;
    const batch=document.createDocumentFragment();
    for(const row of found.rows){
      const existing=!review&&(mode==='profile'?(obj(row.date)?.fixed||[]).some(f=>isMatching(row,f)):staged.some(r=>r.key===row.key));
      const label=document.createElement('label'),input=document.createElement('input'),body=document.createElement('span');
      label.className='ics-item';
      input.type='checkbox';input.disabled=existing;input.checked=!existing;
      input.addEventListener('change',count);
      if(existing)duplicate++;
      const name=document.createElement('b'),time=document.createElement('small');
      name.textContent=row.title;
      time.textContent=dstr(row.date)+' · '+(row.allDay?'Весь день':fmt(row.start)+'–'+fmt(row.end))+(review?' · Нагрузка не оценена':existing?' · Уже есть':'');
      body.append(name,time);label.append(input,body);batch.append(label);
      choices.push({row,input});
    }
    mount.append(batch);
    const {skipped,invalid,capped}=found.stats;
    const details=['В этом периоде: '+found.rows.length+'.'];
    if(duplicate)details.push('Уже есть: '+duplicate+'.');
    if(skipped)details.push('Пропущены свободные или отменённые: '+skipped+'.');
    if(invalid)details.push('Не удалось прочитать или формат не поддержан: '+invalid+'.');
    if(capped)details.push('Достигнут лимит импорта. Используй файл с меньшим числом событий.');
    $('ics-status').textContent=details.join(' ');count();
  }
  function open(which){
    if(mode==='setup'&&which!=='setup')staged=[];
    mode=which;
    if(which==='profile'&&state.demo){switchProfile(false);if(state.demo)return;}
    if(which==='profile'&&!state.demo&&advance()){fillSettings();render();store();}
    if(which==='setup'&&!$('setup').open)return;
    const h=localHorizon();
    $('ics-range').textContent='Период: '+dstr(h.from)+'–'+dstr(h.to)+'. Время показывается в часовом поясе устройства.';
    nativeTicket=null;review=false;$('ics-rate-mode').value='unknown';$('ics-file').value='';clean();count();
    $('ics-review-load').hidden=which!=='profile'||!state.days.some(d=>d.date>=h.from&&d.date<=h.to&&d.fixed.some(f=>f.importKey&&f.importLoad==='unknown'));
    if(which==='setup'&&staged.length)$('ics-status').textContent='Уже выбрано для нового плана: '+staged.length+'. Можно загрузить ещё один файл.';
    $('ics-remove').hidden=which!=='profile'||!state.days.some(d=>d.date>=h.from&&d.date<=h.to&&d.fixed.some(f=>f.importKey));
    scope=id();
    if(!$('calendar-import').open)$('calendar-import').showModal();
  }
  async function loadText(getText,size){
    if(!$('calendar-import').open)return;
    review=false;const token=++revision;
    clean();
    try{
      if(size<1||size>CalendarICS.MAX_BYTES)throw Error('size');
      const text=await getText();
      if(token!==revision||!$('calendar-import').open)return;
      if(scope!==id())throw Error('changed');
      const parsed=CalendarICS.parse(text,localHorizon());
      source=parsed;
      show(parsed);
    }catch(error){
      if(token!==revision||!$('calendar-import').open)return;
      $('ics-status').textContent=error.message==='changed'?'Период изменился. Открой импорт снова.':
        error.message==='size'?'Выбери файл .ics размером до 4 МБ.':
        error.message==='events'?'Слишком много событий. Попробуй файл одного календаря.':
        'Не удалось прочитать календарь. Если Google скачал ZIP, распакуй его и выбери файл .ics.';
    }
  }
  function insert(target,rows){
    let n=0;
    for(const row of rows){
      const d=target.days.find(x=>x.date===row.date);
      if(!d||d.fixed.some(f=>isMatching(row,f)))continue;
      d.fixed.push({id:uid(),title:row.title,start:row.start,end:row.end,importKey:row.key,importLoad:row.rate?'rated':'unknown',cost:costFor(row,row.rate)});
      n++;
    }
    return n;
  }
  function apply(){
    if(!source||scope!==id()||$('stale').open){$('ics-status').textContent='План изменился. Открой импорт снова.';return;}
    const rate=chosenRate();
    const rows=choices.filter(x=>x.input.checked&&!x.input.disabled).map(x=>({...x.row,rate}));
    if(!rows.length||rate===undefined||(review&&rate===null))return;
    if(review){
      for(const row of rows){
        const f=obj(row.date)?.fixed.find(f=>f.id===row.id&&f.importKey===row.key);
        if(f&&f.importLoad==='unknown'){f.cost=costFor(f,rate);f.importLoad='rated';}
      }
      $('calendar-import').close();fillSettings();propose('Нагрузка встреч уточнена. Проверь обновлённый план.');return;
    }
    if(mode==='setup'){
      const inQueue=new Set(staged.map(r=>r.key));staged.push(...rows.filter(r=>!inQueue.has(r.key)));
      $('setup-ics-status').textContent='Выбрано событий: '+staged.length+'. Они добавятся при создании плана.';
      $('calendar-import').close();return;
    }
    const n=insert(state,rows);
    $('calendar-import').close();
    if(n){fillSettings();propose('Из календаря добавлено: '+n+'. Проверь предложение по своим задачам.');}
    else say('Эти события уже есть в плане.');
  }
  function take(target){
    const n=insert(target,staged);staged=[];$('setup-ics-status').textContent='';return n;
  }
  function init(){
    $('setup-ics').onclick=()=>open('setup');
    for(const b of document.querySelectorAll('[data-import-calendar]'))b.onclick=()=>open('profile');
    const native=navigator.userAgent.includes('FlexWeekAndroid/');
    $('ics-file').hidden=native;
    $('ics-file-label').hidden=native;
    $('ics-native-file').hidden=!native;
    $('ics-native-file').addEventListener('click',event=>{
      if(!native||!$('calendar-import').open||scope!==id()||$('stale').open){event.preventDefault();return;}
      nativeTicket={mode,scope};
      nativeChunks=[];nativeSize=0;
    });
    $('ics-file').onchange=()=>{
      const f=$('ics-file').files?.[0];
      if(f)loadText(()=>f.text(),f.size);
    };
    $('ics-close').onclick=()=>$('calendar-import').close();
    $('ics-select-all').onchange=e=>{for(const x of choices)if(!x.input.disabled)x.input.checked=e.target.checked;count();};
    $('ics-apply').onclick=apply;
    for(const field of ['ics-rate-mode','ics-rate-cognitive','ics-rate-physical'])$(field).addEventListener('input',count);
    $('ics-review-load').onclick=()=>{
      if(mode!=='profile'||scope!==id()||$('stale').open)return;
      const h=localHorizon();review=true;
      const rows=state.days.filter(d=>d.date>=h.from&&d.date<=h.to).flatMap(d=>d.fixed.filter(f=>f.importKey&&f.importLoad==='unknown').map(f=>({...f,date:d.date,key:f.importKey})));
      source={rows,stats:{skipped:0,invalid:0,capped:false}};
      show(source);
    };
    $('calendar-import').addEventListener('close',()=>{if(!$('calendar-import').open){revision++;clean();}});
    $('setup').addEventListener('close',()=>{staged=[];$('setup-ics-status').textContent='';});
    $('ics-remove').onclick=()=>{
      if(mode!=='profile'||scope!==id()||$('stale').open)return;
      if(!confirm('Убрать все импортированные события за текущий период? Дела и события, добавленные вручную, останутся.'))return;
      const h=localHorizon();
      for(const d of state.days)if(d.date>=h.from&&d.date<=h.to)d.fixed=d.fixed.filter(f=>!f.importKey);
      $('calendar-import').close();fillSettings();propose('Импортированные события из текущего периода убраны.');
    };
  }
  // Android's system picker passes only the chosen file's content, not a path or a raw URI.
  function receiveBase64(data){
    const payload=typeof data==='string'?data:'';
    if(payload.length>Math.ceil(CalendarICS.MAX_BYTES/3)*4){loadText(()=>'',CalendarICS.MAX_BYTES+1);return;}
    loadText(()=>new TextDecoder().decode(Uint8Array.from(atob(payload),c=>c.charCodeAt(0))),Math.floor(payload.length*3/4)-(payload.endsWith('==')?2:payload.endsWith('=')?1:0));
  }
  function nativeChunk(chunk){
    if(!nativeActive())return;
    if(typeof chunk!=='string'||chunk.length>48000||nativeSize+chunk.length>Math.ceil(CalendarICS.MAX_BYTES/3)*4){
      nativeChunks=[];nativeSize=0;loadText(()=>'',CalendarICS.MAX_BYTES+1);return;
    }
    nativeChunks.push(chunk);nativeSize+=chunk.length;
  }
  function nativeActive(){
    return !!nativeTicket&&nativeTicket.mode===mode&&nativeTicket.scope===id()&&!$('stale').open&&(mode!=='setup'||$('setup').open);
  }
  function finishNative(result){
    if(!nativeActive()){nativeTicket=null;nativeChunks=[];nativeSize=0;return;}
    const payload=nativeChunks.join('');nativeTicket=null;nativeChunks=[];nativeSize=0;
    if(!$('calendar-import').open)$('calendar-import').showModal();
    if(result==='size')loadText(()=>'',CalendarICS.MAX_BYTES+1);
    else if(result==='read')$('ics-status').textContent='Не удалось прочитать выбранный файл. Выбери другой файл .ics.';
    else if(result==='ok')receiveBase64(payload);
  }
  return {init,take,normalize,nativeChunk,finishNative};

})();
