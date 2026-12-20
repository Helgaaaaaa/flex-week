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
    const start=mode==='recent'?day(anchor,-6):mode==='week'?monday(anchor):monthOf(anchor);
    const end=mode==='month'?monthBy(start,1):day(start,7);
    const series=[];
    for(let d=start;d<end;d=day(d,1))series.push(d);
    return {start,end,series};
  }
  function sampleFacts(anchor){
    const start=anchor;
    return [[-10,32,45,57,39],[-8,45,45,70,53],[-7,55,60,54,61],[-5,28,30,61,46],[-4,70,65,58,66],[-2,44,60,47,63],[-1,62,60,66,54],[0,38,45,53,60]].map(([offset,minutes,planned,cognitive,physical])=>({date:day(start,offset),minutes,planned,time:1080,levels:{cognitive,physical},sample:true}));
  }
  function plot(rows,selected,energy){
    const n=rows.length,step=294/n,x=i=>29+(i+.5)*step;
    const max=energy?100:Math.max(30,Math.ceil(Math.max(...rows.map(r=>Math.max(r.actual||0,r.plan||0)))/30)*30);
    const y=v=>120-100*v/max;
    let svg='<svg class="pa-graph" viewBox="0 0 328 146" role="img" aria-label="'+(energy?'Концентрация и силы по дням':'План и факт в минутах')+'">';
    for(const v of [0,max/2,max]){
      svg+='<text x="23" y="'+(y(v)+4)+'" text-anchor="end">'+v+'</text><path d="M29 '+y(v)+'H323" stroke="#d3e4eb" stroke-dasharray="3 3"/>';
    }
    const colors=energy?['#5263ce','#09957c']:['#bdcfeb','#23639e'];
    const keys=energy?['cognitive','physical']:['plan','actual'];
    rows.forEach((r,i)=>{
      if(r.date===selected)svg+='<rect x="'+(x(i)-step/2)+'" y="6" width="'+step+'" height="120" rx="6" fill="#b9e8e7" opacity=".45"/>';
      if(n===7||i%5===0&&i<n-3||i===n-1)svg+='<text text-anchor="middle" x="'+x(i)+'" y="141">'+(n===7?week[(utc(r.date).getUTCDay()+6)%7]:Number(r.date.slice(-2)))+'</text>';
    });
    keys.forEach((k,j)=>{
      const color=colors[j],w=step*.31;
      let prev=null;
      rows.forEach((r,i)=>{
        const v=r[k]; if(v==null)return;
        const a=x(i),b=y(v);
        if(energy){
          if(prev!==null){
            const px=x(prev),py=y(rows[prev][k]);
            if(i===prev+1)svg+='<path d="M'+px+' '+py+' L'+a+' '+b+' V120 H'+px+'Z" fill="'+color+'" opacity=".06"/>';
            svg+='<path d="M'+px+' '+py+' L'+a+' '+b+'" fill="none" stroke="'+color+'" stroke-width="2.5" '+(i!==prev+1?'stroke-dasharray="4 5"':'')+'/>';
          }
          svg+='<circle cx="'+a+'" cy="'+b+'" r="'+(j?3.6:5)+'" stroke="white" stroke-width="1.4" fill="'+color+'"/>';
          prev=i;
        }else{
          svg+='<rect x="'+(a+(j?1:-w-1))+'" y="'+(v?b:119)+'" width="'+w+'" height="'+Math.max(2,120-b)+'" rx="'+Math.min(5,w/2)+'" fill="'+color+'"/>';
          if(j&&n===7)svg+='<text class="pa-num" text-anchor="middle" x="'+a+'" y="'+(y(Math.max(v,r.plan||0))-5)+'">'+v+'</text>';
        }
      });
    });
    return svg+'</svg><div class="pa-hit">'+rows.map(r=>'<button type="button" data-pa-action="date" data-pa-value="'+r.date+'" aria-label="'+dateFmt.format(utc(r.date))+'"></button>').join('')+'</div>';
  }
  const week=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
  function seriesFor(state,source,through,period){
    const data=collect(source,through);
    const levels=collect([...source,...(state.observations||[]).map(o=>({date:o.date,time:o.time??(o.kind==='evening'?1440:0),levels:o.after}))],through);
    return period.series.map(date=>{
      const d=data.get(date);
      const schedule=(state.sessions||[]).filter(s=>s.date===date).reduce((sum,s)=>sum+s.end-s.start,0);
      return {date,data:d,actual:d?.minutes??null,plan:d&&d.matchedCount===d.count?d.matched:null,schedule:schedule||null,
        cognitive:levels.get(date)?.levels.cognitive??null,physical:levels.get(date)?.levels.physical??null};
    });
  }
  function costs(facts,start,end,through){
    const map=new Map(),seen=new Set();
    for(const f of facts){
      if(f.excluded||!iso(f.date)||f.date<start||f.date>=end||f.date>through||!f.activity||!(f.minutes>0)||f.key&&seen.has(f.key))continue;
      if(!['cognitive','physical'].every(k=>[f.before?.[k],f.levels?.[k]].every(n=>val(n)&&n<=100)))continue;
      if(f.key)seen.add(f.key);
      const entry=map.get(f.activity)||{activity:f.activity,count:0,cognitive:0,physical:0};
      entry.count++;
      for(const k of ['cognitive','physical'])entry[k]+=Math.max(0,f.before[k]-f.levels[k]);
      map.set(f.activity,entry);
    }
    return [...map.values()];
  }
  function breakdown(items){
    const column=(k,title)=>{
      const list=items.slice().sort((a,b)=>b[k]-a[k]);
      return '<h4>'+title+'</h4>'+list.map(x=>'<div class="cost-row"><span>'+html(x.activity)+' · '+x.count+' зан.</span><b>'+Number(x[k].toFixed(1))+'</b><progress max="'+(list[0][k]||1)+'" value="'+x[k]+'"></progress></div>').join('');
    };
    return '<section class="pa-card cost-chart"><h3>На что уходят силы</h3>'+
      (items.length?column('cognitive','Внимание')+column('physical','Физические силы')+'<small>Сумма потраченных баллов за период. Учитываем только снижение по отметкам до и после занятия.</small>':
      '<p>Нажми «Готово» и отметь силы до и после дела. Тогда здесь появится сравнение.</p>')+'</section>';
  }
  function render(mount,state){
    if(!mount||!state)return;
    const through=state.demo&&iso(state.from?.date)?state.from.date:today();
    const initial='week';
    const ui=stateUI.get(mount)||{mode:initial,anchor:through,selected:through,example:!!state.demo&&!(state.facts||[]).length,demo:!!state.demo};
    if(ui.demo!==!!state.demo){ui.mode=initial;ui.example=!!state.demo&&!(state.facts||[]).length;ui.anchor=ui.selected=through;ui.demo=!!state.demo;}
    if(!state.demo||(state.facts||[]).length)ui.example=false;
    stateUI.set(mount,ui);
    mount.onchange=e=>{
      if(!e.target.matches('.pa-range select'))return;
      ui.mode=e.target.value;
      ui.anchor=ui.selected=through;
      render(mount,state);
      mount.querySelector('.pa-range select').focus({preventScroll:true});
    };
    mount.onclick=e=>{
      const control=e.target.closest('button[data-pa-action]');if(!control||!mount.contains(control))return;
      const key=control.dataset.paAction,value=control.dataset.paValue;
      if(key==='mode'){ui.mode=value;ui.anchor=ui.selected=through;}
      if(key==='add'){document.getElementById('tab-facts').click();return;}
      if(key==='date')ui.selected=value;
      if(key==='example'){ui.example=!ui.example;ui.anchor=ui.selected=through;}
      if(key==='navigate'){
        const step=Number(value);
        ui.anchor=ui.mode==='recent'?day(ui.anchor,7*step):ui.mode==='week'?day(monday(ui.anchor),7*step):monthBy(ui.anchor,step);
        const ds=periodDates(ui.anchor,ui.mode).series;
        ui.selected=ds.includes(through)?through:ds[ds.length-1];
      }
      render(mount,state);
      const next=mount.querySelectorAll('button[data-pa-action="'+key+'"][data-pa-value="'+value+'"]')[control.closest('.pa-heat')?2:control.closest('.pa-energy')?1:0];
      if(next&&!next.disabled)next.focus({preventScroll:true});
    };
    const source=ui.example?sampleFacts(through):(state.facts||[]);
    const period=periodDates(ui.anchor,ui.mode);
    if(!period.series.includes(ui.selected))ui.selected=period.series.slice().reverse().find(d=>d<=through)??period.series[0];
    const rows=seriesFor(ui.example?{}:state,source,through,period);
    const picked=rows.find(r=>r.date===ui.selected);
    const recorded=rows.filter(r=>r.actual!=null);
    const total=recorded.reduce((sum,r)=>sum+r.actual,0);
    const planned=recorded.reduce((sum,r)=>sum+r.data.matched,0);
    const matched=recorded.reduce((sum,r)=>sum+r.data.matchedActual,0);
    const percent=planned?Math.round(matched/planned*100):null;
    const title=ui.mode!=='month'?dateFmt.format(utc(period.start))+' – '+dateFmt.format(utc(day(period.end,-1))):monthFmt.format(utc(period.start)).replace(/ г\.?$/,'');
    const btn=(key,value,label,active)=>'<button type="button" data-pa-action="'+key+'" data-pa-value="'+html(value)+'"'+(active!==undefined?' aria-pressed="'+active+'"':'')+'>'+label+'</button>';
    const sample=state.demo&&!state.facts?.length?btn('example','toggle',ui.example?'Учебный пример · скрыть':'Показать пример'):'';
    const end=period.end>through;
    const range=ui.mode==='month'?'<strong>'+html(title)+'</strong>':
      '<label class="pa-range"><strong>'+html(title)+'</strong><span aria-hidden="true">⌄</span>'+
      '<select aria-label="Выбрать неделю"><option value="week" '+(ui.mode==='week'?'selected':'')+'>Календарная неделя (пн–вс)</option>'+
      '<option value="recent" '+(ui.mode==='recent'?'selected':'')+'>Последние 7 дней</option></select></label>';
    const nav='<div class="pa-period"><button data-pa-action="navigate" data-pa-value="-1" aria-label="Назад">‹</button>'+range+'<button data-pa-action="navigate" data-pa-value="1" aria-label="Вперёд" '+(end?'disabled':'')+'>›</button></div>';
    const ring='<svg viewBox="0 0 108 108" class="pa-ring" aria-hidden="true"><circle cx="54" cy="54" r="46" stroke="#ffffff94"/><circle cx="54" cy="54" r="46" stroke="#087666" stroke-linecap="round" transform="rotate(-90 54 54)" pathLength="100" stroke-dasharray="'+Math.min(100,percent||0)+' 100"/></svg>';
    const booked=rows.reduce((sum,r)=>sum+(r.schedule||0),0);
    const hero=(!recorded.length&&booked)?'<div class="pa-summary"><div>В расписании<strong>'+mins(booked)+'</strong><small>Пока нет отметок</small></div></div>':'<div class="pa-summary"><div><span>Сколько сделано</span><strong>'+(recorded.length?mins(total):'—')+'</strong><small>'+(planned?(matched===total?'План · '+mins(planned):mins(matched)+' из '+mins(planned)):recorded.length?'Нет плана для сравнения':'Пока нет итогов')+'</small></div><div class="pa-score">'+ring+'<b>'+(percent==null?'—':percent+'%')+'</b><small>от плана</small></div></div>';
    const hasEnergy=rows.some(r=>r.cognitive!=null||r.physical!=null);
    const scheduled=!recorded.length&&rows.some(r=>r.schedule!=null);
    const chartRows=scheduled?rows.map(r=>({...r,plan:r.schedule})):rows;
    const show=v=>v==null?'—':Math.round(v);
    const label=dateFmt.format(utc(picked.date));
    const key=(a,b)=>'<div class="pa-key"><span>'+a+'</span><span>'+b+'</span></div>';
    const graph=(energy)=>'<div class="pa-wrap">'+plot(chartRows,ui.selected,energy)+'</div>';
    const minuteText=v=>v==null?'—':mins(v);
    const work='<section class="pa-card"><h3>'+(scheduled?'В расписании':'Сколько минут ушло')+'</h3>'+
      (recorded.length||scheduled?key('План','Факт')+graph(false)+'<div class="pa-read"><b>'+label+'</b><span>План '+minuteText(scheduled?picked.schedule:picked.plan)+'</span><span>Факт '+minuteText(picked.actual)+'</span></div>':'<p>За этот период нет итогов занятий.</p>')+
      (recorded.length?'<small>Сравниваем только занятия с итогом.</small>':btn('add','','Отметить занятие'))+'</section>';
    const energy='<section class="pa-card pa-energy"><h3>Как менялись силы</h3>'+
      (hasEnergy?key('Концентрация','Силы')+graph(true)+'<div class="pa-read"><b>'+label+'</b><span>Внимание '+show(picked.cognitive)+'</span><span>Силы '+show(picked.physical)+'</span></div><small>Чем выше точка, тем больше сил. Берём последнюю оценку дня.</small>':'<p>Оцени силы и концентрацию после занятия, чтобы увидеть динамику.</p>')+'</section>';
    const offset=(utc(period.start).getUTCDay()+6)%7;
    const pad=ui.mode==='recent'?0:offset;
    const headings=ui.mode==='recent'?week.slice(offset).concat(week.slice(0,offset)):week;
    const heat=rows.map(r=>{
      const level=r.actual==null?'':r.actual===0?'zero':r.actual<30?'low':r.actual<60?'mid':'high';
      return '<button class="'+level+'" data-pa-action="date" data-pa-value="'+r.date+'" aria-pressed="'+(r.date===picked.date)+'" aria-label="'+dateFmt.format(utc(r.date))+' · '+minuteText(r.actual)+'">'+Number(r.date.slice(-2))+'</button>';
    }).join('');
    const entries=picked.data?.entries.map(f=>'<li><span>'+html(ui.example?'Учебное занятие':state.tasks?.find(t=>t.id===f.taskId)?.title??'Задача')+'</span><b>'+minuteText(f.minutes)+'</b></li>').join('');
    const calendar='<section class="pa-card"><h3>Календарь занятий</h3><div class="pa-heat">'+headings.map(w=>'<small>'+w+'</small>').join('')+'<i></i>'.repeat(pad)+heat+'</div><div class="pa-scale">Минуты <i class="zero"></i>0 <i class="low"></i>1–29 <i class="mid"></i>30–59 <i class="high"></i>60+</div><h4>'+fullFmt.format(utc(picked.date))+'</h4>'+(entries?'<ul>'+entries+'</ul>':'<small>Нет итогов занятий</small>')+'</section>';
    mount.classList.add('pa-history');
    mount.innerHTML='<div class="pa-title"><h2>Аналитика</h2>'+sample+'</div><div class="pa-segments">'+btn('mode','week','Неделя',ui.mode!=='month')+btn('mode','month','Месяц',ui.mode==='month')+'</div>'+nav+hero+(ui.example?'':breakdown(costs(source,period.start,period.end,through)))+work+energy+calendar;
  }
  const api={render,costs,seriesFor,collect,periodDates,sampleFacts};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.PlanAnalytics=api;
})(globalThis);

