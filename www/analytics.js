/* Analytics for local planner: factual observations, never inferred zeros. */
(function(root){
  'use strict';
  const dateFmt=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'});
  const monthFmt=new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'});
  const fullFmt=new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
  const iso=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
  const utc=x=>new Date(x+'T00:00:00Z');
  const stamp=d=>d.toISOString().slice(0,10);
  const day=(date,delta)=>{const d=utc(date);d.setUTCDate(d.getUTCDate()+delta);return stamp(d);};
  const monday=date=>day(date,-((utc(date).getUTCDay()+6)%7));
  const monthOf=date=>date.slice(0,7)+'-01';
  const monthBy=(date,n)=>{const d=utc(monthOf(date));d.setUTCMonth(d.getUTCMonth()+n);return stamp(d);};
  const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
  const val=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
  const html=x=>String(x??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[k]);
  const mins=x=>x>=60?[Math.floor(x/60)+' ч',x%60?Math.round(x%60)+' мин':''].filter(Boolean).join(' '):Math.round(x)+' мин';
  const stateUI=new WeakMap();
  const metrics={time:'Время',cognitive:'Умственный ресурс',physical:'Физический ресурс'};

  function collect(facts,through){
    const map=new Map();
    const ordered=(facts||[]).filter(f=>f&&iso(f.date)&&f.date<=through)
      .map((f,index)=>({f,index})).sort((a,b)=>a.f.date.localeCompare(b.f.date)||(a.f.time??0)-(b.f.time??0)||a.index-b.index);
    for(const {f} of ordered){
      if(!map.has(f.date))map.set(f.date,{date:f.date,count:0,minutes:null,matched:0,matchedActual:0,matchedCount:0,levels:{cognitive:null,physical:null},entries:[]});
      const box=map.get(f.date);
      box.count++;box.entries.push(f);
      if(val(f.minutes)){box.minutes=(box.minutes??0)+f.minutes;if(val(f.planned)){box.matched+=f.planned;box.matchedActual+=f.minutes;box.matchedCount++;}}
      for(const k of ['cognitive','physical'])if(val(f.levels?.[k]))box.levels[k]=f.levels[k];
    }
    return map;
  }
  function periodDates(anchor,mode){
    const start=mode==='week'?monday(anchor):monthOf(anchor);
    const end=mode==='week'?day(start,7):monthBy(start,1);
    const series=[];
    for(let d=start;d<end;d=day(d,1))series.push(d);
    return {start,end,series};
  }
  function sampleFacts(anchor){
    const start=anchor;
    return [[-10,32,45,57,39],[-8,45,45,70,53],[-7,55,60,54,61],[-5,28,30,61,46],[-4,70,65,58,66],[-2,44,60,47,63],[-1,62,60,66,54],[0,38,45,53,60]].map(([offset,minutes,planned,cognitive,physical])=>({date:day(start,offset),minutes,planned,time:1080,levels:{cognitive,physical},sample:true}));
  }
  function trendSvg(rows,metric){
    const w=486,h=147,x1=25,x2=466,y1=21,y2=122;
    const points=rows.map(({data})=>{
      if(!data)return null;
      if(metric==='time')return {y:data.minutes,target:data.matchedCount===data.count?data.matched:null};
      return {y:data.levels[metric],target:null};
    });
    const maximum=Math.max(1,...points.flatMap(p=>p?[p.y??0,p.target??0]:[]));
    const max=Math.ceil(maximum/(metric==='time'?30:10))*(metric==='time'?30:10);
    const x=i=>x1+(x2-x1)*(i+.5)/rows.length;
    const y=n=>y2-(y2-y1)*n/max;
    const grid=[y1,y1+(y2-y1)/2,y2].map(a=>'<path class="pa-gridline" d="M'+x1+' '+a+' H'+x2+'"/>').join('');
    const labels=rows.map(({date},i)=>rows.length<=7||[0,6,13,20,rows.length-1].includes(i)?'<text class="pa-axis-label" x="'+x(i)+'" y="140" text-anchor="middle">'+Number(date.slice(-2))+'</text>':'').join('');
    const content=metric==='time'?points.map((p,i)=>{
      if(p?.y==null)return '';
      const width=Math.min(32,(x2-x1)/rows.length*.62);
      const target=p.target==null?'':'<rect class="pa-target-bar" x="'+(x(i)-width/2)+'" y="'+y(p.target)+'" width="'+width+'" height="'+Math.max(1,y2-y(p.target))+'" rx="3"/>';
      return target+'<rect class="pa-fact-bar" x="'+(x(i)-width/3)+'" y="'+y(p.y)+'" width="'+(width*2/3)+'" height="'+Math.max(3,y2-y(p.y))+'" rx="3"/>';
    }).join(''):points.map((p,i)=>{
      if(p?.y==null)return '';
      const segment=points[i-1]?.y!=null?'<path class="pa-trendline" d="M'+x(i-1)+' '+y(points[i-1].y)+' L'+x(i)+' '+y(p.y)+'"/>':'';
      return segment+'<circle class="pa-point" cx="'+x(i)+'" cy="'+y(p.y)+'" r="4"/>';
    }).join('');
    const count=points.filter(p=>p?.y!=null).length;
    return '<svg class="pa-plot" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+html(metrics[metric]+': '+count+' дней с наблюдениями')+'">'+grid+content+labels+'</svg>';
  }

  function render(mount,state){
    if(!mount||!state)return;
    const through=state.demo&&iso(state.from?.date)?state.from.date:today();
    const ui=stateUI.get(mount)||{mode:'week',anchor:through,selected:through,metric:'time',example:!!state.demo&&!(state.facts||[]).length,demo:!!state.demo};
    if(ui.demo!==!!state.demo){ui.example=!!state.demo&&!(state.facts||[]).length;ui.anchor=ui.selected=through;ui.demo=!!state.demo;}
    if(!state.demo||(state.facts||[]).length)ui.example=false;
    stateUI.set(mount,ui);
    mount.onclick=e=>{
      const control=e.target.closest('button[data-pa-action]');if(!control||!mount.contains(control))return;
      const key=control.dataset.paAction,value=control.dataset.paValue;
      if(key==='mode')ui.mode=value;
      if(key==='metric')ui.metric=value;
      if(key==='date')ui.selected=value;
      if(key==='example'){ui.example=!ui.example;ui.anchor=ui.selected=through;}
      if(key==='navigate'){
        const step=Number(value);
        ui.anchor=ui.mode==='week'?day(monday(ui.anchor),7*step):monthBy(ui.anchor,step);
        const ds=periodDates(ui.anchor,ui.mode).series;
        ui.selected=step<0?ds[ds.length-1]:ds[0];
      }
      render(mount,state);
      const next=[...mount.querySelectorAll('button[data-pa-action]')].find(x=>x.dataset.paAction===key&&x.dataset.paValue===value);
      if(next&&!next.disabled)next.focus({preventScroll:true});
    };
    const source=ui.example?sampleFacts(through):(state.facts||[]);
    const mapped=collect(source,through);
    const period=periodDates(ui.anchor,ui.mode);
    if(!period.series.includes(ui.selected))ui.selected=period.series.slice().reverse().find(d=>d<=through)??period.series[0];
    const rows=period.series.map(date=>({date,data:mapped.get(date)}));
    const recorded=rows.filter(r=>r.data?.minutes!=null);
    const hasData=rows.some(r=>ui.metric==='time'?r.data?.minutes!=null:r.data?.levels[ui.metric]!=null);
    const title=ui.mode==='week'?dateFmt.format(utc(period.start))+' – '+dateFmt.format(utc(day(period.end,-1))):monthFmt.format(utc(period.start)).replace(/ г\.?$/,'');
    const btn=(key,value,label,active)=>'<button type="button" data-pa-action="'+key+'" data-pa-value="'+html(value)+'"'+(active!==undefined?' aria-pressed="'+active+'"':'')+'>'+label+'</button>';
    const calendar=rows.map(({date,data})=>{
      const isFuture=date>through;
      const info=isFuture?'Будущий день':data?'Есть отметки':'Нет отметок';
      const cls=[data?'pa-has':'' ,isFuture?'pa-future':'',date===ui.selected?'pa-selected':''].filter(Boolean).join(' ');
      return '<button type="button" class="'+cls+'" data-pa-action="date" data-pa-value="'+date+'" aria-pressed="'+(date===ui.selected)+'" aria-label="'+html(fullFmt.format(utc(date))+'. '+info)+'"><span>'+Number(date.slice(-2))+'</span><i aria-hidden="true"></i></button>';
    }).join('');
    const selected=mapped.get(ui.selected);
    const summary=recorded.length?mins(recorded.reduce((n,r)=>n+r.data.minutes,0)):null;
    const detailEntries=selected?.entries.map(f=>{
      const t=ui.example?'Учебная сессия':state.tasks?.find(t=>t.id===f.taskId)?.title??'Задача';
      return '<li><span>'+html(t)+'</span><span>'+html(val(f.minutes)?mins(f.minutes):'без отметки времени')+'</span></li>';
    }).join('');
    const sampleControl=state.demo&&!(state.facts||[]).length?btn('example','toggle',ui.example?'Показать мои отметки':'Показать учебный пример'):'';
    mount.classList.add('pa-history');
    const currentPeriod=ui.mode==='week'?monday(through):monthOf(through);
    const after=period.start>=currentPeriod;
    const weekday='Пн Вт Ср Чт Пт Сб Вс'.split(' ').map(x=>'<span>'+x+'</span>').join('');
    const padding=ui.mode==='month'?((utc(period.start).getUTCDay()+6)%7):0;
    const comparator=ui.metric==='time'?'<span class="pa-legend"><i></i> Факт <i class="pa-planned"></i> План отмеченных сессий</span>':'<span class="pa-legend">Последняя отмеченная оценка за день</span>';
    let detail='Нет отметок за этот день. Это не означает, что работа не велась.';
    if(ui.selected>through)detail='День ещё не наступил: в аналитику он не входит.';
    if(selected){
      const time=selected.minutes==null?'Без отметки времени':mins(selected.minutes)+' подтверждено';
      const compare=selected.matchedCount?'<p class="pa-caption">'+mins(selected.matchedActual)+' из '+mins(selected.matched)+' по сессиям, где указаны и факт, и план.</p>':'';
      const levels=['cognitive','physical'].map(k=>selected.levels[k]!=null?'<span class="pa-pill">'+html(metrics[k])+' <b>'+selected.levels[k]+'</b></span>':'').join('');
      detail='<div class="pa-detail-lead">'+html(time)+'</div>'+compare+'<div class="pa-pills">'+levels+'</div><ul class="pa-entry-list">'+detailEntries+'</ul>';
    }
    mount.innerHTML='<header class="pa-hero"><div class="pa-kicker">ПРОШЕДШИЕ ДНИ</div><h2>Аналитика</h2><p>Как шла работа и каким было состояние.</p></header>'+
      (ui.example?'<aside class="pa-example"><div><strong>Учебный пример</strong><span>Условные данные, не твоя история.</span></div>'+sampleControl+'</aside>':sampleControl?'<div class="pa-example-link">'+sampleControl+'</div>':'')+
      '<div class="pa-segments" aria-label="Интервал">'+btn('mode','week','Неделя',ui.mode==='week')+btn('mode','month','Месяц',ui.mode==='month')+'</div>'+
      '<section class="pa-card"><div class="pa-period"><button type="button" data-pa-action="navigate" data-pa-value="-1" aria-label="Предыдущий период">‹</button><strong>'+html(title)+'</strong><button type="button" data-pa-action="navigate" data-pa-value="1" aria-label="Следующий период"'+(after?' disabled':'')+'>›</button></div>'+
      '<div class="pa-weekdays" aria-hidden="true">'+weekday+'</div><div class="pa-days">'+('<div aria-hidden="true"></div>').repeat(padding)+calendar+'</div>'+
      '<p class="pa-calendar-key"><span>Есть отметки</span> · дни без отметок не считаются нулём</p></section>'+
      '<section class="pa-card pa-trend"><div class="pa-kicker">ДИНАМИКА ЗА ПЕРИОД</div><h3>'+html(metrics[ui.metric])+'</h3>'+
      '<div class="pa-metrics" aria-label="Показатель">'+btn('metric','time','Время',ui.metric==='time')+btn('metric','cognitive','Умственный',ui.metric==='cognitive')+btn('metric','physical','Физический',ui.metric==='physical')+'</div>'+
      (hasData?trendSvg(rows,ui.metric)+comparator:'<div class="pa-empty-chart">Нет отметок за выбранный период</div>')+
      (summary&&ui.metric==='time'?'<p class="pa-caption">'+html(summary)+' с подтверждением за '+recorded.length+' из '+period.series.filter(d=>d<=through).length+' дней периода.</p>':'')+'</section>'+
      '<section class="pa-card" aria-live="polite"><div class="pa-kicker">ВЫБРАННЫЙ ДЕНЬ</div><h3>'+html(fullFmt.format(utc(ui.selected)))+'</h3>'+(selected?detail:'<p class="pa-caption">'+html(detail)+'</p>')+'</section>';
  }
  const api={render,collect,periodDates,sampleFacts};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.PlanAnalytics=api;
})(globalThis);

