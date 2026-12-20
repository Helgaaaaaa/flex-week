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
    if(proposal?.forecast){
      $('energy-why').hidden=false;
      $('energy-why').innerHTML='<details><summary>Как учтены силы</summary>'+explain(proposal)+'</details>';
    }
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
        return '<div><strong>'+dstr(f.date)+'</strong>'+show('Внимание',f.levels.cognitive,left?.cognitive)+show('Силы',f.levels.physical,left?.physical)+'</div>';
      }).join('')+'</div>'+
      (p.adjustments.length?'<details><summary>Какие дела требуют больше или меньше сил</summary>'+p.adjustments.map(a=>'<p>'+esc(a.title)+' · за час '+label(a.base)+' → '+label(a.rate)+'</p>').join('')+'</details>':'');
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
    target.innerHTML='<h2>Запас сил</h2><p>Первая оценка — внимание. Вторая — силы.</p>'+
      '<div class="row"><button id="energy-add">Новая отметка</button></div>'+
      '<label class="check"><input type="checkbox" id="learn-energy" '+(m.enabled?'checked':'')+'> Учитывать усталость в плане</label>'+
      '<h3>Чему научился планировщик</h3><div class="energy-table">'+rows.map(([title,g,min])=>
        '<div><span>'+esc(title)+'</span><b>'+(g?.value?label(g.value,['За ночь','Отдых · 30 мин','Прогулка · 30 мин'].includes(title)):'—')+'</b><small>'+(g?.days||0)+(g?.value?' дн.':' из '+min+' дн.')+'</small></div>').join('')+'</div>'+
      '<p>'+fatigue+'</p><p>Отмечай силы до и после дела.</p>'+
      '<h3>'+(m.enabled?'Прогноз на неделю':'Предварительный прогноз')+'</h3>'+explain(preview)+
      '<details><summary>Как работает расчёт</summary><p>Смотрим, сколько сил обычно уходит на дело. Дни без отметок пропускаем. Твои настройки важнее прогноза.</p><p>Это оценка по твоим записям. Менять настройки и исключать нетипичные наблюдения можно в любое время.</p></details>'+
      '<details><summary>Мои наблюдения · '+(log.length+facts.length)+'</summary>'+
      log.map(({o,i})=>'<p>'+esc(o.date)+' · '+names[o.kind]+' · '+(o.before?label(o.before)+' → ':'')+label(o.after)+' <button data-observation="'+i+'">'+(o.excluded?'Учитывать':'Исключить')+'</button></p>').join('')+
      facts.map(({f,i})=>'<p>'+esc(f.date)+' · '+esc(f.activity)+' · '+label(f.before)+' → '+label(f.levels)+' <button data-learning-fact="'+i+'">'+(f.excluded?'Учитывать':'Исключить')+'</button></p>').join('')+'</details>';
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
