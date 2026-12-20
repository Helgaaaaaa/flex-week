/* Deterministic local planner: no networks, accounts, API, or learned model. */
(function (root) {
  'use strict';
  const EPS = 1e-8;
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const number = value => finite(value) && value >= 0;
  const minute = value => Number.isInteger(value) && value >= 0 && value <= 1440;
  const iso = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const day = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(+day) && day.toISOString().slice(0, 10) === value;
  };
  const validInterval = x => x && minute(x.start) && minute(x.end) && x.end > x.start;
  const len = x => x.end - x.start;
  const overlap = (a,b) => Math.max(0, Math.min(a.end,b.end)-Math.max(a.start,b.start));
  const before = (s,p) => s.date < p.date || (s.date === p.date && s.end <= p.time);
  const started = (s,p) => s.date < p.date || (s.date === p.date && s.start < p.time);
  const bound = (x,y) => ({start:Math.max(x.start,y.start), end:Math.min(x.end,y.end)});
  function formatTime(n) {
    return minute(n) ? String(Math.floor(n/60)).padStart(2,'0') + ':' + String(n%60).padStart(2,'0') : '—';
  }
  function merge(ranges) {
    const out=[];
    for (const x of (ranges||[]).filter(validInterval).slice().sort((a,b)=>a.start-b.start||a.end-b.end)) {
      if (out.length && out[out.length-1].end >= x.start) out[out.length-1].end = Math.max(out[out.length-1].end,x.end);
      else out.push({start:x.start,end:x.end});
    }
    return out;
  }
  function subtract(inputs, blocks) {
    let ranges=merge(inputs);
    for(const block of merge(blocks)) {
      ranges=ranges.flatMap(x=>!overlap(x,block)?[x]:[
        {start:x.start,end:block.start},{start:block.end,end:x.end}
      ].filter(validInterval));
    }
    return ranges;
  }
  function intersections(a,b) { return merge(a.flatMap(x=>b.map(y=>bound(x,y)).filter(validInterval))); }
  const total = ranges => ranges.reduce((n,x)=>n+len(x),0);
  const equivalent = (a,b) => a.taskId===b.taskId && a.date===b.date && a.start===b.start && a.end===b.end;
  const orderSession = (a,b) => a.date.localeCompare(b.date)||a.start-b.start||a.end-b.end||a.taskId.localeCompare(b.taskId);
  function validateTask(t,state) {
    const errs=[];
    if(typeof t.title!=='string'||!t.title.trim()) errs.push('Укажи название задачи.');
    if(t.status==='draft') return errs;
    if(Array.isArray(t.inputIssues)) errs.push(...t.inputIssues);
    if(!Number.isInteger(t.remaining)||t.remaining<=0) errs.push('Укажи положительный остаток в целых минутах.');
    if(!Number.isInteger(t.min)||!Number.isInteger(t.max)||t.min<=0||t.max<t.min||t.max>1440) errs.push('Укажи длительность сессии: минимум больше нуля и не больше максимума.');
    if(t.due!=null&&(!iso(t.due.date)||!minute(t.due.time))) errs.push('Укажи корректную дату и время дедлайна.');
    if(Array.isArray(t.windows)&&t.windows.some(w=>!iso(w.date)||!validInterval(w))) errs.push('Проверь допустимые окна задачи: конец должен быть позже начала.');
    for(const r of state.resources || []) if(!number(t.rate?.[r.id])) errs.push('Не указан расход: '+r.title+'. Введи 0 только если расход действительно нулевой.');
    return errs;
  }
  // Compare completion in planned time slots. One vote per day and time band.
  const bands=[{name:'Утро',start:0,end:720},{name:'День',start:720,end:1020},{name:'Вечер',start:1020,end:1440}];
  function rhythm(state){
    const until=state.from.date;
    const since=new Date(Date.parse(until+'T00:00:00Z')-89*86400000).toISOString().slice(0,10);
    const groups=bands.map(()=>new Map()),seen=new Set(),dates=new Set();
    for(const f of state.facts||[]){
      const [,date,startText]=String(f.key).split('/');
      const start=Number(startText);
      if(!iso(date)||date<since||date>until||f.date>until||f.excluded||seen.has(f.key)||
         !minute(start)||start===1440||!number(f.minutes)||!number(f.planned)||!f.planned)continue;
      const group=groups[bands.findIndex(b=>start<b.end)];
      const row=group.get(date)||{done:0,planned:0};
      row.done+=Math.min(f.minutes,f.planned);row.planned+=f.planned;
      group.set(date,row);dates.add(date);seen.add(f.key);
    }
    const rows=bands.map((b,i)=>{
      const days=[...groups[i].values()];
      return {...b,days:days.length,percent:days.length?Math.round(100*days.reduce((n,r)=>n+r.done/r.planned,0)/days.length):null};
    });
    const eligible=rows.filter(b=>b.days>=3).sort((a,b)=>b.percent-a.percent);
    const sorted=[...dates].sort();
    const span=sorted.length?(Date.parse(sorted.at(-1))-Date.parse(sorted[0]))/86400000:0;
    const comparable=eligible.length>=2&&span>=7;
    const best=comparable&&eligible[0].percent-eligible[1].percent>=15?eligible[0]:null;
    return {rows,days:dates.size,span,comparable,best,enabled:!state.demo&&state.adapt===true};
  }
  const personal=root.PersonalEnergy||(typeof require==='function'?require('./personal-energy.js'):null);
  function plan(state){return personal.schedule(state,solve);}
  function solve(state) {
    const pattern=rhythm(state);
    const preferred=pattern.enabled?pattern.best:null;
    const suited=s=>preferred&&s.start>=preferred.start&&s.start<preferred.end;
    const from = state.from, to = state.to;
    const resources = state.resources || [];
    const warnings=[];
    const allOld = (state.sessions||[]).filter(s=>validInterval(s)&&iso(s.date));
    const historical=allOld.filter(s=>before(s,from));
    const outside=allOld.filter(s=>s.date>to);
    // Keep sessions outside the horizon, but never allocate their minutes twice.
    const tasks=state.tasks.filter(t=>t.status==='active').map(t=>{
      const held=total(outside.filter(s=>s.taskId===t.id));
      if(!held)return t;
      warnings.push(t.title+': '+held+' мин за пределами периода. Расширь горизонт для проверки этих сессий.');
      return {...t,remaining:Number.isInteger(t.remaining)?Math.max(0,t.remaining-held):t.remaining};
    });
    const taskById=new Map(tasks.map(t=>[t.id,t]));
    const relevant=allOld.filter(s=>!before(s,from)&&s.date<=to);
    // Session already started or explicitly immovable: do not move it; flag any invalid commitment.
    const locks=relevant.filter(s=>state.reviewOnly||started(s,from)||taskById.get(s.taskId)?.movable===false);
    const forecastLocks=new Map();
    const validation=new Map(tasks.map(t=>[t.id,validateTask(t,state)]));
    function defaultLedgers() {
      const maps = new Map();
      for(const day of state.days.filter(d=>d.date>=from.date&&d.date<=to).slice().sort((a,b)=>a.date.localeCompare(b.date))) {
        const issues=[];
        const range={start:day.date===from.date?from.time:0,end:1440};
        const rawWins=day.windows || [],rawRest=day.rest||[],rawFixed=day.fixed || [],rawReserve=day.reserve || [];
        if([...rawWins,...rawRest,...rawFixed,...rawReserve].some(x=>!validInterval(x))) issues.push('Некорректный диапазон времени: требуется начало раньше конца.');
        const windows=intersections(rawWins.filter(validInterval),[range]);
        const rest=intersections(rawRest.filter(validInterval),[range]);
        const fixed=rawFixed.filter(x=>validInterval(x)&&overlap(x,range)>0);
        const reserve=intersections(rawReserve.filter(validInterval),windows);
        for(let i=0;i<fixed.length;i++) {
          const x=fixed[i];
          if (fixed.slice(i+1).some(y=>!x.importKey&&!y.importKey&&overlap(x,y)>0)) issues.push('Пересечение фиксированных событий: '+x.title+'.');
          if (!x.importKey&&rest.some(y=>overlap(x,y)>0)) issues.push('Фиксированное событие пересекается с защищённым отдыхом: '+x.title+'.');
        }
        const avail=subtract(windows,[...rest,...fixed]);
        const usableReserve=intersections(reserve,avail);
        const budgets={}, spent={}, baseline={}, unknown=[];
        const below=[];
        for(const r of resources) {
          const current=day.levels?.[r.id];
          if (!number(current) || !number(r.min) || fixed.some(x=>!number(x.cost?.[r.id]))) {
            unknown.push(r.title);budgets[r.id]=null;spent[r.id]=null;baseline[r.id]=null;continue;
          }
          // State at the cutoff accounts for elapsed time; only remaining portion of crossing events is included.
          baseline[r.id]=fixed.reduce((n,x)=>n+x.cost[r.id]*overlap(x,range)/len(x),0);
          spent[r.id]=baseline[r.id];
          budgets[r.id]=current-r.min;
          if(spent[r.id]>budgets[r.id]+EPS) below.push(r.title);
        }
        maps.set(day.date,{day,windows,rest,fixed,reserve:usableReserve,avail,budgets,spent,baseline,unknown,below,issues,slots:[]});
      }
      return maps;
    }
    const p0=defaultLedgers();
    function taskWindows(t,date,ledger) {
      const w=t.windows?.length ? t.windows.filter(x=>x.date===date) : ledger.windows;
      const end=t.due&&date===t.due.date?t.due.time:1440;
      if(t.due&&date>t.due.date) return [];
      return intersections(intersections(ledger.avail,w),[{start:0,end}]);
    }
    function resourceLimit(ledger,t) {
      let n=1440;
      for(const r of resources) {
        const b=ledger.budgets[r.id],spent=ledger.spent[r.id], rate=t.rate[r.id];
        if (b==null||spent==null||spent>b+EPS) return 0;
        if(rate>0) n=Math.min(n,Math.floor((b-spent)*60/rate+EPS));
      }
      return Math.max(n,0);
    }
    function insert(ledger,t,s,minutes=len(s)) {
      ledger.slots.push(s);
      for(const r of resources) if(ledger.spent[r.id]!=null&&number(t.rate?.[r.id])) ledger.spent[r.id]+=t.rate[r.id]*minutes/60;
    }
    function applyLocks(map, record) {
      const issues=[];
      for(const s of locks) {
        const l=map.get(s.date),t=taskById.get(s.taskId);
        if(!l||!t) { if(record) issues.push('У закреплённой сессии нет настроенного дня или принятой задачи: '+s.date+'.'); continue; }
        const crossing=started(s,from);
        const actualRange=crossing?{start:from.time,end:s.end}:s;
        const under=t.remaining>0&&len(s)>=t.min&&len(s)<=t.max&&
          len(s)<=t.remaining-(record?(forecastLocks.get(t.id)||0):0);
        const windows=taskWindows(t,s.date,l);
        const valid=!validation.get(t.id)?.length&&under&&windows.some(w=>w.start<=actualRange.start&&w.end>=s.end)&&
          !l.slots.some(x=>overlap(x,actualRange)>0)&&resourceLimit(l,t)>=len(actualRange);
        if(record) {
          forecastLocks.set(t.id,(forecastLocks.get(t.id)||0)+len(s));
          if(!valid) {
            const issue='Закреплённая сессия конфликтует с ограничениями: '+t.title+' ('+s.date+').';
            l.issues.push(issue);issues.push(issue);
          }
        }
        if(!valid&&l.unknown.length===0&&resources.some(r=>!number(t.rate?.[r.id]))) l.unknown.push('закреплённая сессия');
        insert(l,t,s,len(actualRange));
      }
      return issues;
    }
    warnings.push(...applyLocks(p0,true));
    for(const [date,l] of p0) {
      const context= date+': ';
      if(l.unknown.length) warnings.push(context+'неизвестны состояние или расход: '+l.unknown.join(', ')+'.');
      if(l.below.length) warnings.push(context+'минимум уже нарушен исходным состоянием или обязательствами: '+l.below.join(', ')+'.');
      for(const issue of l.issues) if(!warnings.includes(issue)) warnings.push(context+issue);
    }
    // An immovable obligation can be placed initially; an already accepted position is locked.
    const mayPlace=t=>t.movable!==false||!locks.some(s=>s.taskId===t.id);
    const movable = state.reviewOnly?[]:tasks.filter(t=>t.remaining>(forecastLocks.get(t.id)||0)&&!validation.get(t.id).length&&mayPlace(t));
    const reasons = new Map();
    function bestFit(map,t,remaining,mode) {
      let best=null, kbest=null;
      for(const [date,l] of map) {
        if(l.issues.length||l.unknown.length)continue;
        const maxEnergy=resourceLimit(l,t);
        if(maxEnergy<t.min)continue;
        const prior=relevant.filter(o=>o.taskId===t.id&&o.date===date&&!locks.includes(o));
        for(const gap of subtract(taskWindows(t,date,l),l.slots)) {
          const max=Math.min(len(gap),t.max,remaining,maxEnergy);
          if(max<t.min)continue;
          const lengths=new Set([max,t.min]);
          // Preserve valid positions and avoid leaving an unusable short tail.
          for(const s of prior)lengths.add(len(s));
          for(const i of [remaining-t.min,remaining-t.max,remaining-2*t.min])if(i>=t.min&&i<=max)lengths.add(i);
          for(const count of lengths) {
            if(count<t.min||count>max)continue;
            const points=new Set([gap.start,gap.end-count]);
            if(mode===3)points.add(preferred.start);
            for(const s of prior)points.add(s.start);
            for(const s of l.reserve){points.add(s.end);points.add(s.start-count);}
            for(const start of points) {
              if(start<gap.start||start+count>gap.end)continue;
              const s={taskId:t.id,date,start,end:start+count};
              const reused=prior.some(o=>equivalent(o,s))?1:0;
              const reserve=l.reserve.reduce((n,x)=>n+overlap(x,s),0);
              const tiny=remaining-count>0&&remaining-count<t.min?1:0;
              const dkey=+date.replace(/-/g,'');
              const key=mode===3?[-reused,tiny,reserve,-count,dkey,suited(s)?0:1,start]:mode===0?[-reused,tiny,reserve,-count,dkey,start]: mode===1?[tiny,-count,reserve,-reused,dkey,start]:[tiny,reserve,-count,-reused,dkey,start];
              if(!kbest||less(key,kbest)){best=s;kbest=key;}
            }
          }
        }
      }
      return best;
    }
    const less=(a,b)=>{for(let i=0;i<a.length;i++){if(a[i]!==b[i])return a[i]<b[i];}return false;};
    function due(t){return t.due?t.due.date+' '+formatTime(t.due.time):'9999-12-31';}
    const compareDue=(a,b)=>due(a).localeCompare(due(b));
    const compareUr=(a,b)=>Number(!!b.urgent)-Number(!!a.urgent);
    const layoutScore=t=>Array.from(p0.entries()).reduce((n,[date,l])=>n+total(taskWindows(t,date,l)),0);
    for(const t of movable)reasons.set(t.id,layoutScore(t));
    const comparators=[
      (a,b)=>compareUr(a,b)||compareDue(a,b)||(reasons.get(a.id)-reasons.get(b.id))||a.id.localeCompare(b.id),
      (a,b)=>compareUr(a,b)||(reasons.get(a.id)-reasons.get(b.id))||compareDue(a,b)||a.id.localeCompare(b.id),
      (a,b)=>compareDue(a,b)||compareUr(a,b)||a.id.localeCompare(b.id),
      (a,b)=>compareUr(a,b)||Number(!relevant.some(o=>o.taskId===a.id))-Number(!relevant.some(o=>o.taskId===b.id))||compareDue(a,b)||a.id.localeCompare(b.id)
    ];
    let best;
    for(const comparator of comparators) for(const mode of (preferred?[0,1,2,3]:[0,1,2])) {
      const map=defaultLedgers();
      applyLocks(map,false);
      for(const [date,l] of map) {
        const base=p0.get(date);
        l.issues=base.issues.slice(); l.unknown=base.unknown.slice();
      }
      const result=new Map(forecastLocks);
      for(const t of movable.slice().sort(comparator)) {
        let remain=t.remaining-(result.get(t.id)||0);
        while(remain>=t.min) {
          const s=bestFit(map,t,remain,mode);
          if(!s)break;
          insert(map.get(s.date),t,s);
          result.set(t.id,(result.get(t.id)||0)+len(s));
          remain-=len(s);
        }
      }
      const scheduled=Array.from(map.values()).flatMap(l=>l.slots);
      const full=t=> (result.get(t.id)||0)>=t.remaining;
      const ur=tasks.filter(t=>t.urgent);
      const usedReserve=Array.from(map.values()).reduce((n,l)=>n+l.slots.reduce((m,s)=>m+l.reserve.reduce((j,r)=>j+overlap(s,r),0),0),0);
      const kept=scheduled.reduce((n,s)=>n+Number(relevant.some(o=>equivalent(o,s))),0);
      const matched=preferred?scheduled.filter(s=>suited(s)&&!relevant.some(o=>equivalent(o,s))).reduce((n,s)=>n+len(s),0):0;
      const score=[-ur.filter(full).length,-ur.reduce((n,t)=>n+(result.get(t.id)||0),0),-tasks.filter(full).length,
        -Array.from(result.values()).reduce((n,m)=>n+m,0),-kept,usedReserve,scheduled.length,-matched];
      if(!best||less(score,best.score))best={map,result,scheduled,score,matched};
    }
    const conflicts=[];
    for(const t of tasks) {
      const scheduledMinutes=best.result.get(t.id)||0;
      const missingMinutes=Math.max(0,t.remaining-scheduledMinutes)||0;
      const errs=validation.get(t.id);
      if(!missingMinutes&&(!errs.length||(t.remaining===0&&!t.inputIssues?.length)))continue;
      let code='fit',reason='Остаток не помещается цельными сессиями с учётом других задач.';
      const lates=t.due&&(t.due.date<from.date||(t.due.date===from.date&&t.due.time<=from.time));
      if(errs.length){code='unknown';reason=errs.join(' ');}
      else if(lates){code='expired';reason='Дедлайн уже прошёл; срок не менялся.';}
      else if(!mayPlace(t)){code='locked';reason='Нет подходящего закреплённого времени, перенос задачи запрещён.';}
      else {
        const options=Array.from(best.map.entries()).map(([date,l])=>({l,windows:subtract(taskWindows(t,date,l),l.slots)}));
        const suitable=options.filter(o=>o.windows.some(w=>len(w)>=t.min));
        if(!suitable.length){code='time';reason=t.due?'До дедлайна не хватает подходящего свободного времени.':'На выбранном горизонте не хватает подходящего свободного времени.';}
        else if(suitable.every(o=>o.l.issues.length||o.l.unknown.length)&&suitable.some(o=>o.l.unknown.length)) {
          code='unknown';reason='Неизвестны оценки состояния или расхода в доступных окнах.';
        }else if(suitable.every(o=>o.l.issues.length)||suitable.every(o=>o.l.issues.length||o.l.unknown.length)){
          code='fixed';reason='В подходящих окнах не устранён конфликт фиксированных ограничений.';
        }else if(suitable.every(o=>o.l.issues.length||o.l.unknown.length||resourceLimit(o.l,t)<t.min)) {
          const scarce=resources.filter(r=>suitable.some(({l})=>l.budgets[r.id]!=null&&
            l.spent[r.id]+t.rate[r.id]*t.min/60>l.budgets[r.id]+EPS));
          code='resource';reason='Недостаточно ресурса'+(scarce.length?': '+scarce.map(r=>r.title).join(', '):'')+'. Минимумы не изменены.';
        }
        if(t.due&&t.due.date>to) reason+=' Дедлайн за пределами выбранного горизонта; более поздние дни не проверены.';
      }
      conflicts.push({taskId:t.id,missingMinutes,scheduledMinutes,code,reason});
    }
    const days=Array.from(best.map.entries()).map(([date,l])=>{
      const reserveMinutes=total(l.reserve);
      const reserveConfigured=total(intersections(l.day.reserve||[],[{start:date===from.date?from.time:0,end:1440}]));
      const reserveUsed=l.slots.reduce((n,s)=>n+l.reserve.reduce((m,r)=>m+overlap(s,r),0),0);
      const remaining=Object.fromEntries(resources.map(r=>[r.id,l.spent[r.id]==null?null:l.day.levels[r.id]-l.spent[r.id]]));
      return {date,availableMinutes:total(l.avail),reserveMinutes,reserveUsed,reserveRemaining:reserveMinutes-reserveUsed,reserveConfigured,reserveBlocked:reserveConfigured-reserveMinutes,
        spent:{...l.spent},remaining,fixedConflicts:l.issues.slice(),unknown:l.unknown.slice()};
    });
    const passThrough=locks.filter(s=>!best.scheduled.includes(s));
    return {preferred,matched:best.matched,sessions:[...historical,...best.scheduled,...passThrough,...outside].map(s=>({...s})).sort(orderSession),conflicts,days,
      complete:conflicts.length===0&&warnings.length===0,warnings,proposedMinutes:Array.from(best.result.values()).reduce((a,b)=>a+b,0),
      requiredMinutes:tasks.reduce((n,t)=>n+(Number.isInteger(t.remaining)&&t.remaining>0?t.remaining:0),0)};
  }
  // Check one replacement against the other sessions without moving them.
  function replacement(state,source,exact){
    const t=state.tasks.find(x=>x.id===source.taskId);
    if(!t||t.status!=='active'||t.movable===false||started(source,state.from)||
       !state.sessions.some(s=>equivalent(s,source))||validateTask(t,state).length)return null;
    const duration=len(source);
    if(duration<t.min||duration>t.max||duration>t.remaining)return null;
    const others=state.sessions.filter(s=>!equivalent(s,source)&&!before(s,state.from)&&s.date<=state.to);
    const used=new Set(others.map(s=>s.taskId));
    const tasks=state.tasks.filter(x=>used.has(x.id)).map(x=>({...x,movable:false}));
    const probe={...t,id:'__replacement',remaining:duration,min:duration,max:duration};
    // Intersect the original allowed windows with the requested interval.
    probe.windows=[];
    for(const d of state.days){
      if(d.date<state.from.date||d.date>state.to||(exact&&d.date!==exact.date))continue;
      const allowed=t.windows?.length?t.windows.filter(w=>w.date===d.date):d.windows;
      const desired=exact?[{start:exact.start,end:exact.start+duration}]:
        d.date<source.date?[]:[{start:d.date===source.date?source.end:0,end:1440}];
      for(const range of intersections(allowed,desired))probe.windows.push({...range,date:d.date});
    }
    if(!probe.windows.length)return null;
    const result=plan({...state,tasks:[...tasks,probe],sessions:others});
    const slot=result.sessions.find(s=>s.taskId===probe.id);
    if(!slot||result.unstable||result.days.some(d=>d.fixedConflicts.length))return null;
    const next={...slot,taskId:t.id};
    if(equivalent(next,source))return null;
    const reserve=total(intersections([next],state.days.find(d=>d.date===next.date).reserve||[]));
    return {next,reserve};
  }
  const api={plan,formatTime,validateTask,replacement,rhythm};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.Engine=api;
})(globalThis);
