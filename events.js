'use strict';
globalThis.EventUI=(()=>{
  const line=$('event-line'),block=$('event-block'),date=$('fixed-date'),title=$('fixed-title');
  const lengths=[...$('event-length').children],types=[...$('event-types').children];
  const start=()=>minute($('fixed-start').value),end=()=>minute($('fixed-end').value);
  const floor=()=>date.value===state.from.date?state.from.time:0;
  const pct=n=>n/14.4+'%';
  const meters=['cognitive','physical'].map(key=>{
    const input=$('fixed-'+key),track=$('load-'+key);
    function sync(value){
      if(value!==undefined)input.value=value;
      track.value=input.value||0;
      track.style.setProperty('--level',track.value+'%');
      track.classList.toggle('unset',input.value==='');
      track.setAttribute('aria-valuetext',input.value||'Не указано');
    }
    input.oninput=()=>sync();
    track.oninput=track.onclick=()=>sync(track.value);
    return sync;
  });
  $('event-zero').onclick=()=>meters.forEach(sync=>sync(0));
  function paint(){
    const a=start(),b=end(),ok=a!==null&&b!==null&&b>a;
    const day=obj(date.value),min=floor();
    $('event-prev').disabled=!date.value||date.value<=state.from.date;
    $('event-next').disabled=!date.value||date.value>=state.to;
    const busy=$('event-busy');
    busy.replaceChildren();
    let note='';
    function mark(slot,label){
      const bar=document.createElement('i');
      bar.style.left=pct(slot.start);
      bar.style.width=pct(slot.end-slot.start);
      bar.title=label;
      busy.append(bar);
      if(ok&&a<slot.end&&b>slot.start&&!note)note='Пересечение · '+label+' '+fmt(slot.start)+'–'+fmt(slot.end);
    }
    if(min)mark({start:0,end:min},'Прошедшее время');
    day?.fixed.forEach(f=>mark(f,f.title));
    if(ok&&!note&&day?.rest.some(r=>a<r.end&&b>r.start))note='Это время недоступно. Проверь условия дня или выбери другое время.';
    state.sessions.filter(s=>s.date===date.value).forEach(s=>mark(s,taskBy(s.taskId)?.title||'Задача'));
    block.hidden=!ok;
    if(ok){
      block.style.left=pct(a);
      block.style.width=pct(b-a);
    }
    line.setAttribute('aria-valuemin',min);
    line.setAttribute('aria-valuemax',Math.max(min,1439-(ok?b-a:60)));
    line.setAttribute('aria-valuenow',a??min);
    line.setAttribute('aria-valuetext',ok?fmt(a)+' – '+fmt(b):'Выберите время');
    lengths.forEach(btn=>{
      btn.disabled=(a??min)+Number(btn.value)>1439;
      btn.setAttribute('aria-pressed',ok&&b-a===Number(btn.value));
    });
    types.forEach(btn=>btn.setAttribute('aria-pressed',btn.textContent===title.value||title.value.startsWith(btn.textContent+' · ')));
    $('event-note').textContent=!ok?'Конец должен быть позже начала':a<min?'Начало доступно с '+fmt(min):note;
  }
  function move(t,len){
    const time=Math.max(floor(),Math.min(t,1439-len));
    put('fixed-start',fmt(time));
    put('fixed-end',time+len<=1439?fmt(time+len):'');
    paint();
  }
  function reset(){
    date.min=state.from.date;
    date.max=state.to;
    if(floor()>1379&&date.value<state.to)date.value=plusDays(date.value,1);
    meters.forEach(sync=>sync(''));
    move(Math.max(540,floor()),Math.max(1,Math.min(60,1439-floor())));
  }
  function changeDay(){
    if(start()!==null&&start()<floor()&&end()>start())move(floor(),end()-start());
    else paint();
  }
  date.onchange=changeDay;
  for(const n of [-1,1])$(n<0?'event-prev':'event-next').onclick=()=>{
    date.value=plusDays(date.value,n);
    changeDay();
  };
  title.oninput=$('fixed-start').oninput=$('fixed-end').oninput=paint;
  lengths.forEach(btn=>btn.onclick=()=>move(start()??floor(),Number(btn.value)));
  function choose(btn){
    const old=types.find(t=>t.getAttribute('aria-pressed')==='true');
    const custom=old?title.value.slice(old.textContent.length+3):title.value.trim();
    const prefix=old===btn?'':btn.textContent;
    const value=[prefix,custom].filter(Boolean).join(' · ');
    if(value.length>title.maxLength){title.focus();return;}
    title.value=value;
    paint();
  }
  types.forEach(btn=>btn.onclick=()=>choose(btn));
  const duration=()=>start()!==null&&end()>start()?end()-start():60;
  line.onkeydown=e=>{
    const step={ArrowLeft:-15,ArrowDown:-15,ArrowRight:15,ArrowUp:15}[e.key];
    if(step){e.preventDefault();move((start()??floor())+step,duration());}
  };
  line.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    const rect=line.getBoundingClientRect(),len=duration();
    const offset=e.target===block?e.clientX-rect.left-start()/1440*rect.width:0;
    const drag=ev=>move(Math.min(Math.floor((1439-len)/15),Math.round((ev.clientX-rect.left-offset)/rect.width*96))*15,len);
    line.setPointerCapture(e.pointerId);
    if(e.target!==block)drag(e);
    line.onpointermove=drag;
    line.onlostpointercapture=()=>line.onpointermove=null;
  };
  reset();
  return {reset,paint};
})();
