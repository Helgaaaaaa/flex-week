'use strict';
const Today=(()=>{
  const now=()=>new Date().getHours()*60+new Date().getMinutes();
  const active=()=>state.sessions.find(s=>s.date===isoToday()&&s.start<=now()&&s.end>now()&&taskBy(s.taskId)?.status==='active'&&taskBy(s.taskId).remaining>0&&!state.facts.some(f=>f.key===slotId(s)));
  const running=()=>state.sessions.find(s=>slotId(s)===state.timer?.key);
  function paint(){
    const host=$('timer-host'),summary=$('daily-summary');
    host.replaceChildren();summary.replaceChildren();
    if(!state.profile||state.demo)return;
    $('plan-heading').textContent=proposal?'Проверь изменения':'Сегодня';
    $('range').textContent=new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long'}).format(new Date());
    const session=running(),timer=state.timer;
    if(timer&&!session){delete state.timer;}
    if(session){
      $('next-session').hidden=true;
      host.innerHTML='<div class="daily-focus"><small>'+(timer.stop?'Ожидает итога':'Сейчас · '+rangeText(session))+'</small><h2>'+esc(taskBy(session.taskId)?.title)+'</h2><strong id="elapsed-clock"></strong><button class="primary" id="stop-clock">'+(timer.stop?'Записать итог':'Завершить занятие')+'</button></div>';
      $('stop-clock').onclick=finish;tick();
    }else if(!proposal&&active()){
      const target=$('next-session'),s=active();
      target.hidden=false;
      target.innerHTML='<div class="next-meta">Сейчас · '+rangeText(s)+'</div><strong>'+esc(taskBy(s.taskId).title)+'</strong><button class="primary" id="start-clock">▶ Начать</button>';
      if(point(s.date,s.start)>=cutoff()){
        const tools=document.createElement('div');
        tools.className='slot-tools';
        tools.innerHTML='<button>Перенести</button><button class="cancel-link" data-cancel>Отменить</button>';
        for(const b of tools.children)b.dataset.slot=slotId(s);
        target.append(tools);
      }
      $('start-clock').onclick=()=>{
        if(!active()){advance();return renderPlan();}
        if(!state.learnEnergy)return start();
        $('before-scales').innerHTML=['Концентрация','Физические силы'].map((name,i)=>'<label>'+name+' <output>—</output><input type="range" min="0" max="100" id="before-'+i+'"></label>').join('');
        $('begin-rated').disabled=true;
        for(const el of $('before-scales').querySelectorAll('input')){
          el.onpointerup=el.oninput=el.onclick=()=>{
            el.previousElementSibling.value=el.value;
            $('begin-rated').disabled=[...$('before-scales').querySelectorAll('output')].some(o=>o.value==='—');
          };
        }
        $('begin').showModal();
      };
    }
    if(proposal)return;
    const date=isoToday(),facts=state.facts.filter(f=>f.date===date);
    const minutes=facts.reduce((sum,f)=>sum+f.minutes,0);
    const planned=facts.reduce((sum,f)=>sum+f.planned,0);
    const left=state.sessions.filter(s=>s.date===date&&!state.facts.some(f=>f.key===slotId(s)));
    const tomorrow=plusDays(date,1);
    const tomorrowSlots=state.sessions.filter(s=>s.date===tomorrow);
    const rhythm=Engine.rhythm(state);
    const best=rhythm.best;
    const insight=best?'Лучше всего получается '+({Утро:'утром',День:'днём',Вечер:'вечером'}[best.name])+'. В среднем '+best.percent+'% плана за '+best.days+' дн.':'Дней с итогами · '+rhythm.days+'. '+(rhythm.comparable?'Пока нет явного лидера.':'Отмечай дела в разное время. Сравним результаты через неделю.');
    summary.innerHTML='<div class="daily-review"><div><h3>Итоги дня</h3><b>'+minutes+' мин</b></div>'+
      (facts.length?'<progress max="'+Math.max(1,planned,minutes)+'" value="'+minutes+'"></progress><small>План отмеченных занятий · '+planned+' мин</small>':'<small>Заверши занятие по таймеру или открой «Итоги и история».</small>')+
      '<div class="day-stats"><div><small>Без итога</small><b>'+left.length+'</b></div><div><small>На завтра</small><b>'+tomorrowSlots.reduce((n,s)=>n+s.end-s.start,0)+' мин</b></div></div><button id="tomorrow">Посмотреть завтра →</button></div>'+
      (rhythm.enabled?'<div class="daily-review"><h3>Твой ритм</h3><p>'+insight+'</p><button id="daily-insight">Посмотреть динамику →</button></div>':'');
    $('tomorrow').onclick=()=>{ScheduleTimeline.select($('visual-schedule'),tomorrow);tab('calendar');};
    if($('daily-insight'))$('daily-insight').onclick=()=>{
      tab('analytics');$('rhythm').scrollIntoView({block:'start'});
    };
    if($('log-energy')&&obj(date)?.measuredAt==null)$('log-energy').textContent=now()<720?'Как ты с утра?':'Как ты сейчас?';
  }
  function start(before){
    $('begin').close();
    const s=active();
    if(!s||state.timer||$('stale').open)return;
    say('');
    advance();
    state.timer={key:slotId(s),start:Date.now(),before};
    store();renderPlan();
  }
  function tick(){
    const timer=state.timer;
    if(!timer||!$('elapsed-clock'))return;
    const sec=Math.max(0,Math.floor(((timer.stop||Date.now())-timer.start)/1000));
    $('elapsed-clock').textContent=[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>String(n).padStart(2,'0')).join(':');
  }
  function finish(){
    if(!running())return;
    if($('stale').open)return;
    state.timer.stop??=Date.now();
    store();paint();tab('facts');say('');
    put('fact-session',state.timer.key);$('fact-session').onchange();
  }
  function fill(s){
    const t=state.timer;
    if(!t?.stop||slotId(s)!==t.key)return;
    const elapsed=Math.max(0,Math.round((t.stop-t.start)/60000));
    const at=new Date(t.stop);
    put('fact-date',isoAt(at));put('fact-time',fmt(at.getHours()*60+at.getMinutes()));
    put('fact-minutes',Math.min(elapsed,taskBy(s.taskId).remaining));
    $('fact-minutes').dispatchEvent(new Event('input'));
    if(t.before&&elapsed>=10&&elapsed<=240){
      put('pre-cognitive',t.before.cognitive);put('pre-physical',t.before.physical);put('elapsed',elapsed);
      $('before-type').textContent='По таймеру · '+elapsed+' мин. Оценки до занятия подставлены.';
    }
    $('result-slot').textContent+=' · таймер '+elapsed+' мин';
  }
  const isoAt=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  function early(key,date,time){
    if(state.timer?.key!==key||!state.timer.stop)return false;
    const at=new Date(state.timer.stop);
    return date===isoAt(at)&&time===at.getHours()*60+at.getMinutes();
  }
  function complete(key,s,date,time){
    if(state.timer?.key!==key)return;
    delete state.timer;
    if(date===s.date&&time<s.end){
      state.sessions=state.sessions.filter(x=>x!==s);
      state.facts.at(-1).key=key+'/ended/'+Date.now();
      state.history.push({date,action:'Занятие завершено досрочно',changes:[{title:taskBy(s.taskId).title,reason:rangeText(s)+' · окончание в '+fmt(time)}]});
    }
  }
  function init(){
    const welcome=$('welcome');
    welcome.oncancel=e=>e.preventDefault();
    $('welcome-start').onclick=()=>switchProfile(false);
    $('welcome-demo').onclick=()=>{welcome.close();store();};
    $('setup').addEventListener('close',()=>{if(state.profile)welcome.close();});
    if(state.demo&&!state.history.length&&!state.facts.length){
      let first=!local;
      try{first=first||!localStorage.getItem(KEY);}catch{first=true;}
      if(first)welcome.showModal();
    }
    $('begin-close').onclick=()=>$('begin').close();
    $('begin-simple').onclick=()=>start();
    $('begin-rated').onclick=()=>start(levels(numeric('before-0'),numeric('before-1')));
    $('add-fixed').onclick=()=>{tab('settings');$('event-card').scrollIntoView({block:'start'});};
    for(const k of ['cognitive','physical']){
      const input=$('check-'+k),bar=document.createElement('input');
      bar.type='range';bar.min=0;bar.max=100;bar.setAttribute('aria-label',k==='physical'?'Физические силы':'Концентрация');
      input.after(bar);
      const sync=()=>{bar.value=input.value||50;bar.classList.toggle('unknown',!input.value);};
      bar.onpointerup=bar.oninput=bar.onclick=()=>{input.value=bar.value;sync();};
      input.oninput=sync;
      $('checkin').addEventListener('toggle',sync);
      for(const id of ['moment','check-date'])$(id).addEventListener('change',sync);
    }
    setInterval(()=>{
      if(document.hidden||!state.profile||$('stale').open)return;
      tick();
      if(currentTab==='plan'&&!proposal&&!running()&&!!active()!==!!$('start-clock')){advance();renderPlan();renderFacts();}
    },1000);
  }
  return {paint,init,early,complete,fill};
})();