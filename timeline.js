/* Visual schedule. Reads committed/proposed data without changing it. */
(function(root){
  'use strict';
  const DAYS=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
  const TYPE={task:'Задача',fixed:'Событие',reserve:'Резерв',free:'Свободно'};
  const MONTHS=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
  const memory=new WeakMap();
  const ymd=x=>new Date(x+'T00:00:00Z');
  const step=(date,i)=>{const d=ymd(date);d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10);};
  const monday=date=>step(date,-((ymd(date).getUTCDay()+6)%7));
  const short=d=>Number(d.slice(8))+' '+MONTHS[Number(d.slice(5,7))-1];
  const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  const duration=m=>m>=60?Math.floor(m/60)+' ч'+(m%60?' '+m%60+' мин':''):m+' мин';
  function valid(r){return r&&Number.isInteger(r.start)&&Number.isInteger(r.end)&&r.start>=0&&r.end<=1440&&r.start<r.end;}
  function merge(ranges){
    const out=[];
    for(const r of ranges.filter(valid).sort((a,b)=>a.start-b.start||a.end-b.end)){
      const last=out[out.length-1];
      if(last&&r.start<=last.end)last.end=Math.max(last.end,r.end);
      else out.push({start:r.start,end:r.end});
    }
    return out;
  }
  function cut(ranges,excluded){
    let out=merge(ranges);
    for(const r of merge(excluded))out=out.flatMap(x=>x.end<=r.start||x.start>=r.end?[x]:[
      {start:x.start,end:Math.min(x.end,r.start)},
      {start:Math.max(x.start,r.end),end:x.end}
    ].filter(valid));
    return out;
  }
  function intersect(a,b){
    return merge(a.flatMap(x=>b.map(y=>({start:Math.max(x.start,y.start),end:Math.min(x.end,y.end)}))));
  }
  const total=a=>a.reduce((n,r)=>n+r.end-r.start,0);
  const overlaps=(a,b)=>a.start<b.end&&a.end>b.start;
  function dayInfo(state,date,sessions){
    const day=state.days.find(d=>d.date===date);
    const task=sessions.filter(s=>s.date===date&&valid(s)).map(s=>({...s,kind:'task',title:state.tasks.find(t=>t.id===s.taskId)?.title??'Задача'}));
    const fixed=(day?.fixed??[]).filter(valid).map(s=>({...s,kind:'fixed',title:s.title||'Фиксированное событие'}));
    const rest=(day?.rest||[]).filter(valid).map(s=>({...s,kind:'rest',title:'Отдых'}));
    const reserve=(day?.reserve??[]).filter(valid).map(s=>({...s,kind:'reserve',title:'Резерв гибкости'}));
    const windows=merge(day?.windows??[]);
    const working=cut(windows,rest);
    const blocked=[...task,...fixed];
    const booked=intersect(working,blocked);
    const free=cut(working,blocked);
    const reserved=intersect(reserve,free);
    const open=cut(free,reserved);
    const conflict=blocked.some((r,i)=>(!r.importKey&&rest.some(x=>overlaps(r,x)))||blocked.slice(i+1).some(x=>overlaps(r,x)&&(r.kind==='task'||x.kind==='task'||(!r.importKey&&!x.importKey))))||task.some(t=>!windows.some(w=>w.start<=t.start&&w.end>=t.end));
    return {day,task,fixed,rest,reserve,windows,working,booked,total:total(working),busy:total(booked),available:total(open),held:total(reserved),open,reserved,conflict};
  }
  function node(tag,cls,content){const e=document.createElement(tag);if(cls)e.className=cls;if(content!==undefined)e.textContent=content;return e;}
  function svgNode(tag,attrs={}){
    const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,value] of Object.entries(attrs))e.setAttribute(key,String(value));
    return e;
  }
  function rect(svg,x,y,width,height,cls,r=3){
    if(width>0)svg.append(svgNode('rect',{x,y,width,height,rx:r,class:cls}));
  }
  function monthStep(date,offset){
    const first=ymd(date.slice(0,7)+'-01');
    first.setUTCMonth(first.getUTCMonth()+offset);
    const last=new Date(first);
    last.setUTCMonth(last.getUTCMonth()+1,0);
    first.setUTCDate(Math.min(Number(date.slice(8)),last.getUTCDate()));
    return first.toISOString().slice(0,10);
  }
  function makeButton(id,label,cls,text,pressed){
    const e=node('button',cls,text);e.type='button'; if(label)e.setAttribute('aria-label',label);
    e.dataset.vstFocus=id;
    if(pressed!==undefined)e.setAttribute('aria-pressed',String(pressed));
    return e;
  }
  function timeline(info){
    const rows=[...info.windows,...info.fixed,...info.reserved,...info.task];
    if(!rows.length)return null;
    const start=Math.floor(Math.min(...rows.map(x=>x.start))/60)*60;
    const end=Math.ceil(Math.max(...rows.map(x=>x.end))/60)*60;
    const w=336,left=5,right=5;
    const x=m=>left+(m-start)*(w-left-right)/(end-start);
    const e=svgNode('svg',{viewBox:'0 0 336 63',class:'vst-scale',role:'img','aria-label':'Шкала дня от '+clock(start)+' до '+clock(end)+'. Цвета расшифрованы в легенде и списке.'});
    rect(e,left,18,w-left-right,21,'vst-scale-bg',6);
    for(const r of info.working)rect(e,x(r.start),18,x(r.end)-x(r.start),21,'vst-window',4);
    for(const key of ['reserve','fixed','task']){
      for(const r of (key==='reserve'?info.reserved:info[key])){
        const geometry={reserve:[18,4],fixed:[23,7],task:[31,8]}[key];
        rect(e,x(r.start),geometry[0],x(r.end)-x(r.start),geometry[1],'vst-color-'+key,2);
      }
    }
    const interval=(end-start)>900?360:(end-start)>540?180:(end-start)>360?120:60;
    const ticks=[start];
    for(let n=start+interval;n<=end-40;n+=interval)ticks.push(n);
    if(end-start>=45)ticks.push(end);
    ticks.forEach((v,i)=>{
      e.append(svgNode('line',{x1:x(v),y1:41,x2:x(v),y2:46,class:'vst-tick'}));
      const t=svgNode('text',{x:x(v),y:58,'text-anchor':i===0?'start':i===ticks.length-1?'end':'middle',class:'vst-tick-label'});
      t.textContent=clock(v);e.append(t);
    });
    return e;
  }
  function makeDetail(info,date,canEdit,preview){
    const e=node('div','vst-detail');e.append(node('h3','vst-day-title',short(date)));
    if(!info.day&&!info.task.length){e.append(node('p','vst-empty','На этот день условий и задач пока нет. Период можно изменить в настройках.'));return e;}
    if(info.conflict)e.append(node('p','vst-warning','Есть пересечение блоков или задача вне рабочего окна.'));
    const metrics=node('div','vst-numbers');
    const data=info.total>0?[['Занято',duration(info.busy),'busy'],['Свободно',duration(info.available),'open'],...(info.held?[['В резерве',duration(info.held),'held']]:[])]:[];
    for(const [label,value,cls] of data){const box=node('div','vst-number vst-number-'+cls);box.append(node('b','',value),node('span','',label));metrics.append(box);}
    if(data.length)e.append(metrics);else e.append(node('p','vst-empty','Нет заданных рабочих окон.'));
    if(info.fixed.some(f=>f.importLoad==='unknown'))e.append(node('p','vst-warning','Нагрузка импортированных событий не оценена. Уточни её в «Импорт .ics», чтобы планировать дела на этот день.'));
    const chart=globalThis.DayRail?.build(info,date,canEdit,preview)||timeline(info);if(chart)e.append(chart);
    const legend=node('ul','vst-legend');
    for(const [kind,label] of Object.entries(TYPE)){const li=node('li');li.append(node('i','vst-dot vst-dot-'+kind),node('span','',label));legend.append(li);}
    if(chart&&!globalThis.DayRail)e.append(legend);
    const blocks=[...info.task,...info.fixed,...info.reserved.map(r=>({...r,kind:'reserve',title:'Свободный резерв'})),...info.open.map(r=>({...r,kind:'free',title:'Свободное окно'}))]
      .sort((a,b)=>a.start-b.start||a.end-b.end);
    if(blocks.length){
      const track=node('ol','vst-events');track.setAttribute('aria-label','Блоки на выбранный день');
      for(const b of blocks){const li=node('li','vst-event vst-event-'+b.kind);
        li.append(node('div','vst-event-time',clock(b.start)+'–'+clock(b.end)),node('span','vst-event-title',b.title));
        if(b.kind==='task'&&!preview&&globalThis.PlannerTools){
          const tools=node('div','event-tools');
          if(PlannerTools.available(b))tools.append(PlannerTools.done(b));
          if(canEdit(b)){
            const move=node('button','','Перенести');
            move.dataset.slot=[b.taskId,b.date,b.start,b.end].join('/');
            tools.append(move);
          }
          if(tools.children.length)li.append(tools);
        }
        if(b.kind==='task'&&canEdit(b)){
          const action=makeButton('session-'+b.start,'Изменить занятие: '+b.title,'session-action','Перенести');
          action.dataset.slot=[b.taskId,b.date,b.start,b.end].join('/');
          action.hidden=true;li.append(action);li.classList.add('editable');
          li.onclick=e=>{if(!e.target.closest('button'))action.click();};
        }
        track.append(li);
      }
      e.append(track);
    }else if(info.day)e.append(node('p','vst-empty','На этот день нет запланированных блоков.'));
    return e;
  }
  function render(container,state,proposal){
    if(!container||!state?.from?.date)return;
    let pos=memory.get(container);
    if(!pos||pos.source!==state){
      const initial=state.sessions.find(s=>s.date>=state.from.date&&s.date<=state.to)?.date??state.from.date;
      pos={source:state,date:initial,preview:false,month:true,anchor:state.from.date};
      memory.set(container,pos);
    }
    if(pos.anchor!==state.from.date){
      pos.anchor=state.from.date;
      pos.date=pos.anchor;
    }
    if(!proposal)pos.preview=false;
    const use=(pos.preview?proposal?.sessions:state.sessions)??[];
    const first=pos.date.slice(0,7)+'-01';
    const start=monday(pos.month?first:pos.date);
    const count=pos.month?Math.ceil(((ymd(monthStep(first,1))-ymd(start))/86400000)/7)*7:7;
    const header=node('div','vst-nav');
    const prev=makeButton('prev',pos.month?'Предыдущий месяц':'Предыдущая неделя','vst-arrow','‹');
    const next=makeButton('next',pos.month?'Следующий месяц':'Следующая неделя','vst-arrow','›');
    function redraw(key){
      render(container,state,proposal);
      container.querySelector('[data-vst-focus="'+key+'"]')?.focus({preventScroll:true});
    }
    function move(n){
      pos.date=pos.month?monthStep(pos.date,n):step(pos.date,7*n);
      redraw(n<0?'prev':'next');
    }
    prev.onclick=()=>move(-1);next.onclick=()=>move(1);
    const title=pos.month?ymd(first).toLocaleDateString('ru-RU',{month:'long',timeZone:'UTC'})+' '+first.slice(0,4)
      :short(start)+' – '+short(step(start,6));
    header.append(prev,node('span','vst-range',title[0].toUpperCase()+title.slice(1)),next);
    const wrap=node('section','vst');wrap.setAttribute('aria-label','Визуальное расписание');
    const top=node('div','vst-top');top.append(node('h3','vst-heading','Календарь'));
    const views=node('div','vst-modes');
    for(const [key,name] of [['month','Месяц'],['week','Неделя']]){
      const button=makeButton(key,null,'',name,pos.month===(key==='month'));
      button.onclick=()=>{pos.month=key==='month';redraw(key);};
      views.append(button);
    }
    top.append(views);
    wrap.append(top);
    if(proposal){
      const modes=node('div','vst-modes');const current=makeButton('current',null,'','Текущий',!pos.preview);
      const proposed=makeButton('proposed',null,'','Предложение',pos.preview);
      current.onclick=()=>{pos.preview=false;redraw('current');};proposed.onclick=()=>{pos.preview=true;redraw('proposed');};
      modes.append(current,proposed);wrap.append(modes);
    }
    const week=node('div','vst-week');week.append(header);
    const grid=node('div','vst-days'+(pos.month?' vst-month':''));
    for(const label of DAYS)grid.append(node('span','vst-weekday',label));
    for(let i=0;i<count;i++){
      const date=step(start,i),info=dayInfo(state,date,use);
      const label=DAYS[i%7]+', '+short(date)+(info.day?': занято '+duration(info.busy)+', свободно '+duration(info.available):' — нет данных');
      const b=makeButton(date,label,'vst-day',undefined,date===pos.date);
      if(pos.month&&date.slice(0,7)!==first.slice(0,7))b.classList.add('adjacent');
      if(!info.day)b.classList.add('unplanned');
      b.append(node('b','',String(Number(date.slice(8)))));
      const dots=node('span','vst-marks');
      for(const type of ['task','fixed','reserved'])if(info[type].length)dots.append(node('i','mark-'+type));
      b.append(dots);
      b.onclick=()=>{pos.date=date;redraw(date);};grid.append(b);
    }
    const back=makeButton('anchor',null,'vst-home','К началу плана');
    back.onclick=()=>{pos.date=state.from.date;redraw(pos.date);};
    const legend=node('div','vst-key');
    for(const [kind,text] of [['task','Задача'],['fixed','Встреча'],['reserved','Резерв']]){
      const item=node('span','');item.append(node('i','mark-'+kind),text);legend.append(item);
    }
    week.append(grid,legend,back);
    wrap.append(week,makeDetail(dayInfo(state,pos.date,use),pos.date,b=>!pos.preview&&
      (b.date>state.from.date||(b.date===state.from.date&&b.start>=state.from.time)),pos.preview));container.replaceChildren(wrap);
  }
  function select(container,date){
    const pos=memory.get(container);
    if(pos){pos.date=date;pos.preview=false;}
  }
  const api={render,dayInfo,monday,monthStep,select};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.ScheduleTimeline=api;
})(globalThis);

