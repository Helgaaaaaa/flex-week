'use strict';
globalThis.DayRail=(()=>{
  const overlap=(a,b)=>a.start<b.end&&b.start<a.end;
  function build(info,date,editable,preview){
    const items=[...info.task,...info.rest,...info.fixed,...info.windows,...info.reserve];
    if(!items.length)return null;
    const base=Math.floor(Math.min(...items.map(x=>x.start))/60)*60;
    const end=Math.ceil(Math.max(...items.map(x=>x.end))/60)*60;
    const box=document.createElement('div');
    box.className='rail-box';
    box.innerHTML='<div class="rail-top"><strong>Мой день</strong><button type="button">Приёмы пищи</button></div><div class="rail-scroll"><div class="rail-line"></div></div><div class="rail-controls" hidden></div><div class="rail-note" role="status"></div>';
    const [meal,scroll,line,controls,note]=['button','.rail-scroll','.rail-line','.rail-controls','.rail-note'].map(q=>box.querySelector(q));
    meal.onclick=()=>Meals.open(date);
    meal.hidden=!info.day||date<state.from.date||preview;
    line.style.minWidth=Math.max(360,(end-base)*1.55)+'px';
    const pct=m=>100*m/(end-base)+'%';
    function position(el,r){
      el.style.left=pct(r.start-base);
      el.style.width=pct(r.end-r.start);
    }
    function block(r,style,text,tag='div'){
      const el=document.createElement(tag);
      el.className=style;el.textContent=text;el.title=text+' · '+rangeText(r);
      position(el,r);line.append(el);return el;
    }
    for(let h=base;h<end;h+=60)block({start:h,end:h+60},'rail-hour',fmt(h));
    for(const w of info.windows)block(w,'rail-window','');
    for(const r of info.reserve)block(r,'rail-reserve','');
    for(const r of [...info.rest,...info.fixed])block(r,'rail-lock '+r.kind,r.title);
    const all=info.task.slice().sort((a,b)=>a.start-b.start);
    const movable=s=>editable(s)&&taskBy(s.taskId)?.movable!==false&&slotId(s)!==state.timer?.key;
    const overview=document.createElement('div');
    overview.className='rail-mini';
    overview.innerHTML='<small>'+fmt(base)+'</small><div></div><small>'+fmt(end)+'</small>';
    const map=overview.querySelector('div');
    for(const r of [...info.rest,...info.fixed,...all]){
      const mark=document.createElement('i');mark.className=r.kind;
      position(mark,r);map.append(mark);
    }
    const lens=document.createElement('b');map.append(lens);
    const follow=()=>{
      if(!line.offsetWidth)return;
      lens.style.left=100*scroll.scrollLeft/line.offsetWidth+'%';
      lens.style.width=100*scroll.clientWidth/line.offsetWidth+'%';
    };
    scroll.onscroll=follow;
    map.onpointerdown=e=>{map.setPointerCapture(e.pointerId);jump(e);};
    const jump=e=>{
      const rect=map.getBoundingClientRect();
      scroll.scrollLeft=(e.clientX-rect.left)*line.offsetWidth/rect.width-scroll.clientWidth/2;
    };
    map.onpointermove=e=>{if(map.hasPointerCapture(e.pointerId))jump(e);};
    scroll.before(overview);
    const nodes=all.map((s,i)=>{
      const el=block(s,'rail-job',s.end-s.start<25?String(i+1):s.title,'button');
      el.type='button';el.disabled=!movable(s);
      el.setAttribute('aria-label',s.title+' '+rangeText(s));
      return el;
    });
    note.textContent=preview?'Это предложение. Для правки открой текущий план.':all.some(movable)?'Тяни дело по шкале. Брось на другое, чтобы поменять местами.':'';
    const barriers=[...info.rest,...info.fixed,...all.filter(s=>!movable(s))];
    let selected=-1,draft=null,drag=null;
    const changed=(a,b)=>a.start!==b.start||a.end!==b.end;
    function reset(){
      box.classList.remove('editing');draft=null;all.forEach((s,i)=>position(nodes[i],s));
      controls.hidden=true;nodes.forEach(n=>n.classList.remove('picked'));
      selected=-1;
    }
    function select(i){
      if(selected===i)return;
      reset();selected=i;nodes[i].classList.add('picked');
      controls.hidden=false;
      controls.innerHTML='<strong></strong><div class="rail-ops"><button data-op="back">← 5 мин</button><button data-op="short">− 5 мин</button><button data-op="long">+ 5 мин</button><button data-op="forward">5 мин →</button></div><div class="rail-ops"><button data-op="prev">⇄ Слева</button><button data-op="next">⇄ Справа</button><button data-op="reset">Сбросить</button><button data-op="save" class="primary">Применить</button></div>';
      const actions=document.createElement('div');
      actions.className='slot-tools';
      actions.innerHTML='<button>Перенести</button><button class="cancel-link" data-cancel>Отменить</button>';
      for(const button of actions.children)button.dataset.slot=slotId(all[i]);
      controls.append(actions);
      controls.querySelector('[data-op=prev]').disabled=!i||!movable(all[i-1]);
      controls.querySelector('[data-op=next]').disabled=i===all.length-1||!movable(all[i+1]);
      draw(null,'Тяни края, чтобы изменить длительность.');
    }
    function draw(rows,msg){
      draft=rows;
      const r=(rows||all)[selected];
      (rows||all).forEach((s,i)=>position(nodes[i],s));
      controls.querySelector('strong').textContent=r.title+' · '+rangeText(r)+' · '+(r.end-r.start)+' мин';
      const dirty=rows&&rows.some((s,i)=>changed(s,all[i]));
      controls.querySelector('[data-op=save]').disabled=!dirty;
      controls.querySelector('.slot-tools').hidden=!!dirty;
      box.classList.toggle('editing',!!dirty);
      note.textContent=msg;
    }
    function arrange(start,stop,swap=-1){
      const i=selected,rows=all.map(s=>({...s}));
      const order=rows.map((_,j)=>j).filter(j=>movable(rows[j]));
      if(swap>=0&&swap!==i){
        const a=order.indexOf(i),b=order.indexOf(swap);
        if(b<0)return draw(null,'Это дело закреплено.');
        [order[a],order[b]]=[order[b],order[a]];
        const sorted=order.slice().sort((x,y)=>x-y);
        const first=Math.min(a,b),last=Math.max(a,b);
        let cursor=all[sorted[first]].start;
        for(let k=first;k<=last;k++){
          const j=order[k];
          if(k>first)cursor+=all[sorted[k]].start-all[sorted[k-1]].end;
          rows[j].start=cursor;
          rows[j].end=cursor+all[j].end-all[j].start;
          cursor=rows[j].end;
        }
      }else{
        rows[i].start=start;rows[i].end=stop;
        order.sort((a,b)=>rows[a].start-rows[b].start||(a===i?-1:1));
      }
      const r=rows[i];
      if(r.end-r.start<5||r.start<0||point(date,r.start)<cutoff())return draw(null,'Выбери будущее время и хотя бы 5 минут.');
      if(barriers.some(b=>overlap(r,b)))return draw(null,'Здесь перерыв или встреча. Выбери свободное время.');
      let last=0;
      for(const j of order){
        const s=rows[j],len=s.end-s.start;
        let t=Math.max(last,s.start);
        for(const b of barriers.slice().sort((a,b)=>a.start-b.start)){
          if(overlap({start:t,end:t+len},b))t=b.end;
        }
        s.start=t;s.end=t+len;last=s.end;
        const task=taskBy(s.taskId);
        if(!info.windows.some(w=>w.start<=t&&w.end>=s.end))return draw(null,'Не хватает места. Попробуй раньше или сократи занятие.');
        if(task.windows?.length&&!task.windows.some(w=>w.date===date&&w.start<=t&&w.end>=s.end))return draw(null,'Для «'+s.title+'» выбраны другие часы. Измени их в задачах.');
        if(task.due&&point(date,s.end)>point(task.due.date,task.due.time))return draw(null,'«'+s.title+'» не успеет к сроку.');
      }
      const diff=rows.filter((s,j)=>changed(s,all[j]));
      const delta=r.end-r.start-(all[i].end-all[i].start);
      draw(rows,(delta?'Общее время задачи '+(delta>0?'+':'')+delta+' мин. ':'')+diff.map(s=>s.title+' '+rangeText(s)).join(' · '));
    }
    function save(){
      if(!draft||$('stale').open||!box.isConnected)return;
      const candidate=clone(state),changes=[];
      for(const [j,r] of draft.entries()){
        const s=all[j];if(!changed(s,r))continue;
        const slot=candidate.sessions.find(x=>same(x,s));
        if(!slot||!movable(s)||state.profile&&point(date,Math.min(r.start,s.start))<point(isoToday(),new Date().getHours()*60+new Date().getMinutes()))return draw(null,'Время уже изменилось. Открой день заново.');
        const task=candidate.tasks.find(t=>t.id===s.taskId),length=r.end-r.start;
        if(length!==s.end-s.start){
          task.remaining+=length-(s.end-s.start);
          task.min=Math.min(task.min,length);task.max=Math.max(task.max,length);
        }
        Object.assign(slot,{start:r.start,end:r.end});
        changes.push({title:s.title,reason:rangeText(s)+' → '+rangeText(r)});
      }
      candidate.sessions.sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start);
      const check=Engine.plan({...candidate,tasks:candidate.tasks.map(t=>({...t,movable:false}))});
      if(check.unstable||check.days.find(d=>d.date===date)?.fixedConflicts.length)return draw(null,'Не удалось сохранить. Проверь запас сил, встречи и часы работы.');
      const old=state,offset=scroll.scrollLeft;
      candidate.history.push({date:state.from.date,accepted:true,action:'Изменения на шкале',changes});
      state=candidate;
      if(proposal)proposal=Engine.plan(state);
      store();render();ScheduleTimeline.select($('visual-schedule'),date);
      ScheduleTimeline.render($('visual-schedule'),state,proposal);
      requestAnimationFrame(()=>{const next=document.querySelector('.rail-scroll');if(next)next.scrollLeft=offset;});
      undoState=old;$('undo-text').textContent='План изменён · '+changes.length;$('undo-panel').hidden=false;
    }
    controls.onclick=e=>{
      const op=e.target.dataset.op;if(!op)return;
      const r=(draft||all)[selected];
      if(op==='save')return save();
      if(op==='reset'){reset();note.textContent='Изменения сброшены.';return;}
      if(op==='prev'||op==='next')return arrange(0,0,selected+(op==='prev'?-1:1));
      const shift=op==='forward'?5:op==='back'?-5:0;
      arrange(r.start+shift,r.end+shift+(op==='long'?5:op==='short'?-5:0));
    };
    nodes.forEach((el,i)=>{
      el.onclick=()=>select(i);
      el.onpointerdown=e=>{
        if(!e.isPrimary||e.button!==0)return;
        const rect=el.getBoundingClientRect(),edge=Math.min(rect.width*.23,13);
        const mode=e.clientX<rect.left+edge?'left':e.clientX>rect.right-edge?'right':'move';
        select(i);
        drag={mode,x:e.clientX,s:{...(draft||all)[i]},rect:line.getBoundingClientRect()};
        el.setPointerCapture(e.pointerId);
      };
      el.onpointermove=e=>{
        if(!drag||!el.hasPointerCapture(e.pointerId))return;
        const {x,s,mode}=drag;
        const bounds=scroll.getBoundingClientRect();
        if(e.clientX>bounds.right-12)scroll.scrollLeft+=12;
        else if(e.clientX<bounds.left+12)scroll.scrollLeft-=12;
        const rect=line.getBoundingClientRect(),dx=e.clientX-x+drag.rect.left-rect.left;
        if(Math.abs(dx)<3){if(draft)draw(null,'Тяни края, чтобы изменить длительность.');return;}
        const shift=Math.round(dx/rect.width*(end-base)/5)*5;
        const at=base+(e.clientX-rect.left)/rect.width*(end-base);
        const swap=mode==='move'?all.findIndex((b,j)=>i!==j&&at>=b.start&&at<b.end):-1;
        arrange(s.start+(mode==='right'?0:shift),s.end+(mode==='left'?0:shift),swap);
      };
      el.onlostpointercapture=()=>{drag=null;};
      el.onpointercancel=()=>{drag=null;reset();};
    });
    requestAnimationFrame(()=>{
      if(all.length)scroll.scrollLeft=Math.max(0,(all[0].start-base)*line.offsetWidth/(end-base)-35);
      follow();
    });
    return box;
  }
  return {build};
})();
'use strict';
const Meals=(()=>{
  const defaults=[{title:'Завтрак',start:480,end:510},{title:'Обед',start:780,end:810},{title:'Ужин',start:1140,end:1170}];
  let date;
  function open(d){
    date=d;
    const day=obj(d);
    if(!day)return;
    $('meal-date').textContent='Приёмы пищи · '+dstr(d);
    $('meal-error').textContent='';
    const set=day.meals??defaults;
    $('meal-days').checked=day.meals==null&&!!state.profile;
    $('meal-fields').replaceChildren();
    defaults.forEach((v,i)=>{
      const row=document.createElement('div'),m=set.find(r=>r.title===v.title);
      row.innerHTML='<label class="check"><input type="checkbox">'+v.title+'</label><input type="time" aria-label="'+v.title+' с"><input type="time" aria-label="'+v.title+' до">';
      const [on,a,b]=row.querySelectorAll('input');
      on.checked=!!m;a.value=fmt((m||v).start);b.value=fmt((m||v).end);
      on.onchange=()=>{a.disabled=b.disabled=!on.checked;};on.onchange();
      $('meal-fields').append(row);
    });
    $('meal-dialog').showModal();
  }
  function save(){
    const ranges=[];
    const error=msg=>$('meal-error').textContent=msg;
    for(const [i,row] of [...$('meal-fields').children].entries()){
      const [on,a,b]=row.querySelectorAll('input');
      if(!on.checked)continue;
      const start=minute(a.value),end=minute(b.value);
      if(start==null||end==null||start>=end||ranges.some(m=>start<m.end&&end>m.start))return error('Проверь начало и конец. Приёмы пищи не должны пересекаться.');
      ranges.push({title:defaults[i].title,start,end});
    }
    const all=$('meal-days').checked;
    const days=state.days.filter(d=>all?d.date>=state.from.date:d.date===date);
    for(const d of days){
      const clash=d.fixed.find(f=>ranges.some(m=>f.start<m.end&&f.end>m.start));
      if(clash)return error(dstr(d.date)+' · в это время «'+clash.title+'». Выбери другие часы.');
    }
    if(all&&state.profile)state.profile.meals=clone(ranges);
    days.forEach(d=>d.meals=clone(ranges));
    $('meal-dialog').close();
    propose('Время для еды сохранено. Проверь, нужно ли перенести дела.');
  }
  return {defaults,open,save};
})();