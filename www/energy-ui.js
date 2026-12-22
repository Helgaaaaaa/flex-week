const EnergyUI=(()=>{
  'use strict';
  const names={morning:'Начало дня',evening:'Конец дня',now:'В течение дня',walk:'Прогулка',break:'Отдых'};
  const label=(p,signed=false)=>['cognitive','physical'].map(k=>p?.[k]==null?'?':(signed&&p[k]>0?'+':'')+Math.round(p[k])).join(' / ');
  const activity=rate=>({'10,4':'умственная','4,12':'физическая','5,5':'лёгкая'})[rate?.cognitive+','+rate?.physical]||'';
  const isPersonal=()=>!!state.profile&&!state.demo;
  function refresh(message){
    if(state.tasks.some(t=>t.status==='active'&&t.remaining>0)||proposal){
      advance();
      const p=Engine.plan(state);
      if(!proposal&&p.complete&&!p.warnings.length&&!changeList(p).length&&!p.days.some(d=>d.fixedConflicts.length)){
        store();render();say('Состояние учтено. Расписание подходит.');
      }else propose(message);
    }
    else{store();render();say(message);}
  }
  function show(){
    $('checkin-form').reset();
    $('check-feedback').textContent='';
    $('check-date').min=plusDays(isoToday(),-89);$('check-date').max=isoToday();put('check-date',isoToday());
    const h=new Date().getHours();
    const morning=(state.observations||[]).some(o=>o.date===isoToday()&&o.kind==='morning');
    put('moment',h<12&&!morning?'morning':h>=20?'evening':'now');
    update();
    $('checkin').showModal();
  }
  function update(){
    const kind=$('moment').value;
    const pause=['break','walk'].includes(kind);
    $('pause-fields').hidden=!pause;
    for(const input of $('pause-fields').querySelectorAll('input')){
      input.disabled=!pause;input.required=pause;
    }
    const existing=['morning','evening'].includes(kind)&&(state.observations||[]).find(o=>o.date===$('check-date').value&&o.kind===kind);
    $('check-caption').textContent=pause?'После занятия':existing?'Уже есть отметка. При сохранении она обновится.':'Оцени по шкале от 0 до 100';
    for(const k of ['cognitive','physical'])put('check-'+k,existing?.after?.[k]);
  }
  function save(e){
    e.preventDefault();
    if(!isPersonal())return;
    const date=$('check-date').value,kind=$('moment').value;
    const after=levels(numeric('check-cognitive'),numeric('check-physical'));
    if(!validIso(date)||date>isoToday()||date<plusDays(isoToday(),-89)||!PersonalEnergy.valid(after))return;
    advance();
    const row={date,kind,after,time:date===isoToday()?state.from.time:null};
    if(['break','walk'].includes(kind)){
      row.before=levels(numeric('pause-cognitive'),numeric('pause-physical'));
      row.minutes=numeric('pause-time');
    }
    state.observations??=[];
    if(['morning','evening'].includes(kind)){
      state.observations=state.observations.filter(o=>o.date!==date||o.kind!==kind);
    }
    state.observations.push(row);
    const day=obj(date);
    if(day&&date===state.from.date&&!(kind==='morning'&&day.measuredAt!=null&&day.measureKind!=='morning')){
      day.originalLevels??=clone(day.levels);
      day.levels=clone(after);day.measuredAt=state.from.time;day.measureKind=kind;
      fillSettings();
    }
    $('checkin').close();
    refresh('Отметка сохранена. Прогноз доступен в «Аналитике».');
    if(local)AndroidMetrics.event('resource_checkin');
  }
  function renderPanel(){
    const panel=$('energy-now'),personal=isPersonal();
    panel.hidden=!personal;
    $('before-box').hidden=!personal;
    $('activity-label').hidden=!personal;
    $('energy-why').hidden=true;
    if(!personal)return;
    const day=obj(state.from.date);
    const measured=day?.measuredAt!=null;
    panel.innerHTML='<button id="log-energy">'+(measured?'Обновить состояние':'Отметить состояние')+'</button>'+
      '<button id="view-energy">Прогноз →</button>'+
      (measured?'<small>Концентрация '+esc(day.levels.cognitive)+' · силы '+esc(day.levels.physical)+' · '+fmt(day.measuredAt)+'</small>':'');
    $('log-energy').onclick=show;$('view-energy').onclick=()=>tab('analytics');
    const count=PersonalEnergy.recommendations(state).filter(i=>i.pending).length;
    const link=count?'<button class="energy-link">Мои рекомендации · '+count+' →</button>':'';
    panel.insertAdjacentHTML('beforeend',link);
    if(proposal?.forecast){
      $('energy-why').hidden=false;
      $('energy-why').innerHTML=link+'<details><summary>Как учтены силы</summary>'+explain(proposal)+'</details>';
    }else if(proposal&&count){
      $('energy-why').hidden=false;
      $('energy-why').innerHTML=link;
    }
    if(state.learnEnergy&&Object.keys(state.energyChoices||{}).length){
      if(proposal?.forecast)PlannerTools.suggest($('energy-why'),proposal);
      else if(!proposal)PlannerTools.suggest(panel,Engine.plan({...state,reviewOnly:true}));
    }
    for(const b of document.querySelectorAll('.energy-link'))b.onclick=()=>{
      tab('analytics',false);$('energy-tips').scrollIntoView({block:'start'});
    };
  }
  function explain(p){
    const show=(name,a,b)=>{
      const word=b==null?'нет оценки':b<25?'мало':b<70?'средне':'много';
      return '<span>'+name+'<b>'+word+'</b>'+(b==null?'':'<progress max="100" value="'+Math.max(0,Math.round(b))+'"></progress>')+
        '<small>'+(a==null?'—':Math.round(a))+' → '+(b==null?'—':Math.round(b))+' из 100</small></span>';
    };
    return '<p>Слева от стрелки — сколько сил в начале. Справа — сколько может остаться.</p>'+
      '<small>100 — полный запас. '+esc(state.profile?.energy??55)+' — твой обычный уровень из настроек. Сегодня учитываем свежую отметку.</small>'+
      '<div class="energy-week">'+p.forecast.slice(0,7).map(f=>{
        const left=p.days.find(d=>d.date===f.date)?.remaining;
        return '<div><strong>'+dstr(f.date)+'<small>'+esc(f.source.replace('ориентир','из настроек').replace('обычное утро','по утрам').replace('день недели','по истории этого дня'))+'</small></strong>'+show('Внимание',f.levels.cognitive,left?.cognitive)+show('Силы',f.levels.physical,left?.physical)+'</div>';
      }).join('')+'</div>'+
      (p.adjustments.length?'<details><summary>Какие дела требуют больше или меньше сил</summary>'+p.adjustments.map(a=>'<p>'+esc(a.title)+' · за час '+label(a.base)+' → '+label(a.rate)+'</p>').join('')+'</details>':'');
  }
  function tips(m){
    const box=$('energy-tips'),items=PersonalEnergy.recommendations(state,m);
    const scale=(name,a,b)=>'<div><small>'+name+'</small><b>'+a+(a!==b?' → '+b:'')+'</b></div>';
    box.innerHTML='<h3>Мои рекомендации</h3>'+
      (!items.length?'<p>Отмечай внимание и силы до и после похожих дел в три разных дня. Тогда можно будет сравнить нагрузку.</p>':'')+
      items.map((item,i)=>{
        const {activity,days,current,next,pending,choice,tasks}=item;
        const declined=choice?.declined&&!pending&&item.sample;
        const button=(action,text,primary=false)=>'<button data-tip="'+i+'" data-choice="'+action+'" class="'+(primary?'primary':'')+'">'+text+'</button>';
        const title=tasks.length?'Для дел вроде «'+esc(tasks[0].title)+'»':'Для следующих дел этого вида';
        const visible=pending?next:current;
        return '<article class="energy-tip"><strong>'+esc(activity)+'</strong><small>Отметки за '+days+' дн. из последних 90</small>'+
          (days<3?'<progress max="3" value="'+days+'"></progress><p>Для новой оценки нужны отметки за три разных дня.</p>':'')+
          '<p>'+title+' · расход за час</p><div class="energy-compare">'+scale('Внимание',current.cognitive,visible.cognitive)+scale('Силы',current.physical,visible.physical)+'</div>'+
          (pending?'<p>Сейчас → по отметкам. Чем больше число, тем быстрее устаёшь.</p>'+
            '<small>Оценка примерная. '+(m.enabled?'Время изменится только после подтверждения плана.':'Прогноз выключен. Выбор сохранится до включения.')+'</small>'+
            (m.enabled&&tasks.length?'<button data-impact="'+i+'">Что изменится в плане?</button>':'')+
            '<div class="row">'+button('accept','Применить',true)+button('decline','Оставить как есть')+'</div>':
            '<p>'+(declined?'Оставили прежнюю оценку. ':choice?.accepted?'Ты выбрал эту оценку. ':'')+(!m.enabled?'Прогноз выключен.':'')+'</p>'+
            (declined?button('review','Посмотреть снова'):'') )+
          (choice?.accepted?button('reset','Вернуть исходную оценку'):'')+'</article>';
      }).join('');
    if(currentTab==='analytics')for(const item of items.filter(i=>i.pending))AndroidMetrics.recommendation(JSON.stringify([item.activity,item.sample]));
    for(const b of box.querySelectorAll('[data-impact]'))b.onclick=()=>{
      const item=items[Number(b.dataset.impact)];
      const current=Engine.plan(state),next=Engine.plan({...state,energyChoices:PersonalEnergy.decide(state,item,'accept')});
      const upcoming=p=>p.sessions.filter(s=>point(s.date,s.start)>=cutoff()&&s.date<=state.to);
      const schedule=(list,t)=>list.filter(s=>s.taskId===t.id).map(s=>dstr(s.date)+' · '+rangeText(s)).join(', ')||'без времени';
      const a=upcoming(current),z=upcoming(next);
      const changes=state.tasks.filter(t=>schedule(a,t)!==schedule(z,t));
      const note=document.createElement('div');
      note.setAttribute('role','status');
      note.innerHTML=(changes.length?changes.map(t=>'<p><b>'+esc(t.title)+'</b><br>'+esc(schedule(a,t))+' → '+esc(schedule(z,t))+'</p>').join(''):'<p>Время занятий останется прежним.</p>')+
        (next.requiredMinutes>next.proposedMinutes?'<p>Без места останется '+(next.requiredMinutes-next.proposedMinutes)+' мин.</p>':'')+
        '<small>Сравнение двух автоматических планов. Календарь пока не меняется.</small>';
      b.replaceWith(note);
    };
    for(const b of box.querySelectorAll('[data-choice]'))b.onclick=()=>{
      const item=items[Number(b.dataset.tip)],action=b.dataset.choice;
      state.energyChoices=PersonalEnergy.decide(state,item,action);
      if(action==='decline'){store();if(local)AndroidMetrics.event('recommendation_declined');renderPlan();report();return;}
      if(m.enabled&&item.tasks.length&&['accept','reset'].includes(action)){
        state.pendingEnergyRecommendation=action==='accept';
        propose('Оценка сохранена. Проверь расписание перед принятием.');
      }else{store();renderPlan();report();}
    };
  }
  function report(){
    const target=$('energy-report');
    target.hidden=!isPersonal();
    if(target.hidden){
      if(state.demo){target.replaceChildren();return;}
      target.hidden=false;
      target.innerHTML='<h2>Прогноз сил</h2><p>Чтобы оценивать нагрузку, нужен личный план. Учебные данные в расчёт не попадут.</p><button id="energy-personal">Открыть личный план</button>';
      $('energy-personal').onclick=()=>switchProfile(false);
      return;
    }
    const m=PersonalEnergy.analyze(state);
    const preview=proposal?.forecast?proposal:Engine.plan({...state,learnEnergy:true});
    const rows=[['Утренний запас',m.baseline,5],['За ночь',m.nights,3],['Отдых · 30 мин',m.rates.break,3],['Прогулка · 30 мин',m.rates.walk,3]];
    for(const [key,group] of Object.entries(m.rates)){
      if(key.startsWith('work:'))rows.push(['Расход за час · '+key.slice(5),group,3]);
    }
    m.weekly.forEach((g,i)=>{if(g.value)rows.push([['Вс','Пн','Вт','Ср','Чт','Пт','Сб'][i]+' утром',g,3]);});
    const fatigue=m.fatigue?(m.fatigue.cognitive||m.fatigue.physical?
      'Три утра подряд запас ниже обычного. Снижение по шкалам: '+label(m.fatigue)+'. Прогноз учитывает спад на ближайшие дни.':
      'За последние три утра устойчивого снижения не видно.'):'Чтобы заметить усталость, нужны утренние отметки.';
    const log=(state.observations||[]).map((o,i)=>({o,i})).reverse();
    const facts=(state.facts||[]).map((f,i)=>({f,i})).filter(x=>x.f.before).reverse();
    target.innerHTML='<h2>Запас сил</h2><p>Прогноз строится по твоим отметкам. Пропущенные дни не учитываются.</p>'+
      '<div class="row"><button id="energy-add">Новая отметка</button></div>'+
      '<label class="check"><input type="checkbox" id="learn-energy" '+(m.enabled?'checked':'')+'> Учитывать прогноз и выбранные оценки в плане</label><div id="energy-tips"></div>'+
      '<details><summary>На чём основан прогноз'+(m.baseline.days<5?' · утро '+m.baseline.days+' из 5 дн.':'')+'</summary><p>Сначала внимание, затем физические силы.</p><div class="energy-table">'+rows.map(([title,g,min])=>
        '<div><span>'+esc(title)+'</span><b>'+(g?.value?label(g.value,['За ночь','Отдых · 30 мин','Прогулка · 30 мин'].includes(title)):'—')+'</b><small>'+(g?.days||0)+(g?.value?' дн.':' из '+min+' дн.')+'</small></div>').join('')+'</div>'+
      '<p>'+fatigue+'</p></details>'+
      '<h3>'+(m.enabled?'Прогноз на неделю':'Предварительный прогноз')+'</h3>'+explain(preview)+
      '<details><summary>Как работает расчёт</summary><p>Смотрим, сколько сил обычно уходит на дело. Дни без отметок пропускаем. Твои настройки важнее прогноза.</p><p>Это оценка по твоим записям. Менять настройки и исключать нетипичные наблюдения можно в любое время.</p></details>'+
      '<details><summary>Мои наблюдения · '+(log.length+facts.length)+'</summary>'+
      log.map(({o,i})=>'<p>'+esc(o.date)+' · '+names[o.kind]+' · '+(o.before?label(o.before)+' → ':'')+label(o.after)+' <button data-observation="'+i+'">'+(o.excluded?'Учитывать':'Исключить')+'</button></p>').join('')+
      facts.map(({f,i})=>'<p>'+esc(f.date)+' · '+esc(f.activity)+' · '+label(f.before)+' → '+label(f.levels)+' <button data-learning-fact="'+i+'">'+(f.excluded?'Учитывать':'Исключить')+'</button></p>').join('')+'</details>';
    tips(m);
    $('energy-add').onclick=show;
    $('learn-energy').onchange=e=>{state.learnEnergy=e.target.checked;refresh(state.learnEnergy?'Прогноз учитывается. Проверь новый вариант.':'Применены исходные оценки.');};
    target.querySelectorAll('[data-observation],[data-learning-fact]').forEach(b=>b.onclick=()=>{
      const item=b.dataset.observation!=null?state.observations[Number(b.dataset.observation)]:state.facts[Number(b.dataset.learningFact)];
      item.excluded=!item.excluded;
      if(state.learnEnergy||state.adapt)proposal=Engine.plan(state);
      store();render();say(item.excluded?'Наблюдение исключено из расчёта.':'Наблюдение снова учитывается.');
    });
  }
  function useBefore(slot){
    const row=[...(state.observations||[])].reverse().find(o=>!o.excluded&&o.date===slot.date&&o.time!=null&&
      o.time<=slot.start&&slot.start-o.time<=15&&PersonalEnergy.valid(o.after));
    if(!row)return;
    $('before-type').append(' · есть отметка за '+fmt(row.time));
    const fill=document.createElement('button');
    fill.type='button';fill.textContent='Подставить '+label(row.after);
    fill.onclick=()=>{put('pre-cognitive',row.after.cognitive);put('pre-physical',row.after.physical);};
    $('before-type').append(' ',fill);
  }
  function init(){
    $('checkin-close').onclick=()=>$('checkin').close();
    $('moment').onchange=$('check-date').onchange=update;
    $('checkin-form').onsubmit=save;
  }
  return {render:renderPanel,report,activity,init,useBefore};
})();
