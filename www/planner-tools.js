'use strict';
globalThis.PlannerTools=(()=>{
  function calendar(s,preferred){
    const mount=$('move-grid'),task=taskBy(s.taskId),duration=s.end-s.start;
    const days=dates(state.from.date,state.to);
    const weekday=d=>(new Date(d+'T00:00Z').getUTCDay()+6)%7;
    const shortTime=m=>(m>=60?Math.floor(m/60)+' ч ':'')+(m%60||!m?m%60+' мин':'');
    const layout=d=>{
      const info=ScheduleTimeline.dayInfo(state,d,state.sessions);
      if(d===state.from.date){
        const remaining=list=>list.reduce((sum,g)=>sum+Math.max(0,g.end-Math.max(g.start,state.from.time)),0);
        info.available=remaining(info.open);
        info.busy=info.total-info.available-remaining(info.reserved);
      }
      return info;
    };
    mount.innerHTML='<small>Под датой — свободное время. Полоска показывает занятость.</small><div class="move-days">'+
      ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(x=>'<b>'+x+'</b>').join('')+
      '<i></i>'.repeat(weekday(days[0]))+days.map(d=>{
        const info=layout(d);
        return '<button data-date="'+d+'" aria-label="'+dstr(d)+' · свободно '+info.available+' мин"><span>'+dstr(d)+'</span><em>'+(info.available?Math.floor(info.available/60)+':'+String(info.available%60).padStart(2,'0'):'—')+'</em><progress max="'+(info.total||1)+'" value="'+(info.total?info.busy:1)+'"></progress></button>';
      }).join('')+'</div><div class="move-day"></div>';
    const detail=mount.querySelector('.move-day');
    function show(date){
      for(const b of mount.querySelectorAll('[data-date]'))b.setAttribute('aria-pressed',String(b.dataset.date===date));
      put('move-date',date);$('move-error').textContent='';
      const info=layout(date),starts=new Set();
      const gaps=ScheduleTimeline.dayInfo(state,date,state.sessions.filter(x=>!same(x,s)));
      for(const g of [...gaps.open,...gaps.reserved]){
        for(const w of task.windows?.length?task.windows.filter(w=>w.date===date):[g]){
          const a=Math.max(g.start,w.start,date===state.from.date?state.from.time:0);
          const z=Math.min(g.end,w.end)-duration;
          if(z<a)continue;
          for(const start of [s.start,a,z,Math.ceil(a/30)*30,a+duration])if(start>=a&&start<=z)starts.add(start);
        }
      }
      if(preferred?.date===date)starts.add(preferred.start);
      const valid=[];
      for(const start of new Set(preferred?.date===date?[preferred.start,...starts]:starts)){
        if(Engine.replacement(state,s,{date,start}))valid.push(start);
        if(valid.length>=6)break;
      }
      if(preferred?.date===date&&valid.includes(preferred.start))valid.unshift(...valid.splice(valid.indexOf(preferred.start),1));
      const blocks=[...info.task,...info.fixed,...info.rest].sort((a,b)=>a.start-b.start);
      detail.innerHTML='<b>'+dstr(date)+' · '+shortTime(info.available)+' свободно</b>'+
        '<div class="move-busy">'+blocks.map(b=>'<small>'+rangeText(b)+' · '+esc(b.title)+'</small>').join('')+'</div>'+
        (valid.length?'<small>Подходящее начало</small><div class="move-times">'+valid.map(n=>'<button data-start="'+n+'">'+fmt(n)+'</button>').join('')+'</div>':'<small>Нет готовых вариантов. Выбери другой день или проверь своё время.</small>');
      put('move-time',valid.length?fmt(valid[0]):'');
      const sync=()=>{for(const b of detail.querySelectorAll('[data-start]'))b.setAttribute('aria-pressed',String(b.textContent===$('move-time').value));};
      $('move-time').oninput=sync;sync();
      for(const b of detail.querySelectorAll('[data-start]'))b.onclick=()=>{put('move-time',b.textContent);sync();};
    }
    for(const b of mount.querySelectorAll('[data-date]'))b.onclick=()=>show(b.dataset.date);
    show(preferred?.date||s.date);
  }
  function done(s){
    const b=document.createElement('button');
    b.type='button';b.textContent='✓ Готово';b.className='finish-now';
    b.dataset.done=slotId(s);return b;
  }
  function openDone(key){
    const s=state.sessions.find(x=>slotId(x)===key);
    if(!s||state.facts.some(f=>f.key===key)||!taskBy(s.taskId)?.remaining||$('stale').open)return;
    const dialog=$('done-dialog'),form=$('fact-section');
    if(state.timer?.key===key&&!state.timer.stop){state.timer.stop=Date.now();store();Today.paint();}
    if($('session-menu').open)$('session-menu').close();
    renderFacts();put('fact-session',key);$('fact-session').onchange();
    const planned=s.end-s.start;
    if(state.profile&&!$('pre-cognitive').value){
      const known=[...(state.observations||[]).map(o=>({...o,levels:o.after})),...state.facts]
        .filter(f=>!f.excluded&&f.date===s.date&&f.time!=null&&f.time<=s.start&&s.start-f.time<=15&&PersonalEnergy.valid(f.levels))
        .sort((a,b)=>b.time-a.time)[0];
      if(known&&point(s.date,s.start)<=point(isoToday(),new Date().getHours()*60+new Date().getMinutes())){
        put('pre-cognitive',known.levels.cognitive);put('pre-physical',known.levels.physical);
        $('before-type').textContent='До занятия · по отметке в '+fmt(known.time)+'.';
        $('before-box').open=true;
      }
    }
    if(state.profile&&!$('pre-cognitive').value){
      $('before-box').open=true;
      $('before-type').append(' · Можно пропустить.');
    }
    if(state.timer?.key!==key){
      put('fact-minutes',Math.min(planned,taskBy(s.taskId).remaining));
      $('fact-minutes').dispatchEvent(new Event('input'));
      if(state.profile){
        const now=new Date();
        if(point(s.date,s.end)>point(isoToday(),now.getHours()*60+now.getMinutes())){
          put('fact-date',isoToday());put('fact-time',fmt(now.getHours()*60+now.getMinutes()));
        }
      }
    }
    const marker=document.createComment('result');
    form.before(marker);$('done-body').append(form);
    dialog.dataset.key=key;
    dialog.onclose=()=>{marker.replaceWith(form);delete dialog.dataset.key;};
    $('done-close').onclick=()=>dialog.close();
    dialog.showModal();dialog.scrollTop=0;
  }
  // Compare the lowest daily margin on each scale without trading one for the other.
  function lighterDay(p){
    if(!state.learnEnergy||state.demo||!p||p.unstable||!p.complete)return null;
    const model=PersonalEnergy.analyze(state);
    const candidates=p.sessions.filter(s=>{
      const t=taskBy(s.taskId),k='work:'+t?.activity;
      return t&&t.movable!==false&&!t.manualRate&&point(s.date,s.start)>=cutoff()&&s.date<=state.to&&
        state.timer?.key!==slotId(s)&&model.rates[k]?.value&&state.energyChoices?.[k]?.accepted;
    });
    const keys=['cognitive','physical'];
    const load=(s,k)=>Math.max(0,state.energyChoices['work:'+taskBy(s.taskId).activity].accepted[k])*(s.end-s.start)/60;
    const left=(plan,d,k)=>plan.days.find(x=>x.date===d)?.remaining[k];
    const slots=candidates.sort((a,b)=>Math.max(...keys.map(k=>load(b,k)))-Math.max(...keys.map(k=>load(a,k))));
    for(const s of slots.slice(0,4)){
      const k=load(s,'cognitive')>=load(s,'physical')?'cognitive':'physical';
      if(load(s,k)<5)continue;
      const t=taskBy(s.taskId),len=s.end-s.start;
      const days=p.days.filter(d=>d.date!==s.date&&d.remaining[k]-load(s,k)>=left(p,s.date,k)+3)
        .sort((a,b)=>b.remaining[k]-a.remaining[k]);
      for(const d of days.slice(0,5)){
        const date=d.date;
        const gaps=ScheduleTimeline.dayInfo(state,date,p.sessions).open;
        const windows=t.windows?.length?t.windows.filter(w=>w.date===date):gaps;
        let start=null;
        for(const g of gaps)for(const w of windows){
          const a=Math.max(g.start,w.start,date===state.from.date?state.from.time:0);
          if(a+len<=Math.min(g.end,w.end)&&(!t.due||point(date,a+len)<=point(t.due.date,t.due.time)))start??=a;
        }
        if(start==null)continue;
        const next={...s,date,start,end:start+len};
        const plan=Engine.plan({...state,reviewOnly:true,sessions:p.sessions.map(x=>x===s?next:x)});
        if(!plan.complete||plan.unstable||plan.days.some(x=>x.fixedConflicts.length))continue;
        const floor=(q,key)=>Math.min(...q.days.filter(x=>[s.date,date].includes(x.date)).map(x=>x.remaining[key]));
        if(floor(plan,k)-floor(p,k)<3||keys.some(key=>floor(plan,key)<floor(p,key)||
          plan.days.some(day=>day.date!==s.date&&day.date!==date&&day.remaining[key]<left(p,day.date,key))))continue;
        return {s,next,plan,k,from:Math.round(floor(p,k)),to:Math.round(floor(plan,k)),title:t.title};
      }
    }
    return null;
  }
  function suggest(host,p){
    const pick=lighterDay(p);
    if(!pick)return;
    const card=document.createElement('div');
    card.className='lighter';
    card.innerHTML='<strong>Разгрузить '+dstr(pick.s.date)+'?</strong><p>«'+esc(pick.title)+'» → '+slotLabel(pick.next)+'</p>'+
      '<small>По твоим отметкам, к концу более трудного из двух дней останется больше '+(pick.k==='cognitive'?'внимания':'сил')+' · '+pick.from+' → '+pick.to+' из 100.</small>'+
      '<button>'+(proposal?'Посмотреть перенос':'Показать в календаре')+'</button>';
    host.append(card);
    card.querySelector('button').onclick=()=>{
      if(proposal){
        proposal=pick.plan;renderPlan();say('Проверь новое время. Календарь изменится после принятия плана.');
      }else openSession(slotId(pick.s),false,pick.next);
    };
  }
  const available=s=>taskBy(s.taskId)?.remaining>0&&taskBy(s.taskId)?.status==='active'&&!state.facts.some(f=>f.key===slotId(s));
  return {calendar,done,openDone,available,lighterDay,suggest};
})();
