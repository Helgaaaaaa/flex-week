'use strict';
// A reproducible Sunday evening in the standalone walkthrough. Keep storage in this tab.
const exampleStorage=(()=>{const data=new Map();return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};})();
globalThis.WeekExample=(()=>{
  const RealDate=Date,base=new RealDate(2026,11,20,20,30).getTime(),born=RealDate.now();
  globalThis.Date=class extends RealDate{
    constructor(...args){super(...(args.length?args:[base]));}
    static now(){return base+RealDate.now()-born;}
  };
  const mon='2026-12-21',sun='2026-12-20';
  function seed(){
    const s=fresh(false);
    s.rolling=false;s.from={date:sun,time:1230};s.to='2026-12-27';
    s.profile={start:540,end:1140,weekends:false,rest:[iv(780,840)],energy:70};
    s.days=dates('2026-12-14',s.to).map(d=>templateDay(d,s.profile));
    s.learnEnergy=true;s.adapt=true;s.observations=[];
    const designs=['Эскизы главной страницы','Карточка занятия','Экран календаря','Макет аналитики','Мобильная версия','Иконки меню','Обложка портфолио'];
    const study=['Лекция по типографике','Разбор интервью','Практика по UX','Подготовка доклада','Семинар по дизайну','Конспект лекции','План защиты'];
    const sport=['Плавание','Быстрая ходьба','Тренировка в зале','Велопрогулка','Плавание','Бег в парке','Йога'];
    function add(date,start,n,title,activity,rate,actual,before,after){
      const id='week'+s.tasks.length,slot={taskId:id,date,start,end:start+n};
      s.tasks.push({id,title,activity,rate,status:'active',remaining:before?0:n,min:Math.min(30,n),max:n,windows:[],movable:true,due:{date:before?date:s.to,time:1140}});
      s.sessions.push(slot);
      if(before)s.facts.push({key:slotId(slot),date,time:start+actual,taskId:id,minutes:actual,elapsed:actual,planned:n,before,levels:after,activity,finished:true});
    }
    for(let i=0;i<7;i++){
      const d=s.days[i],date=d.date,c=[74,68,72,70,68,75,69][i],p=[70,72,68,74,69,75,70][i];
      const focus=[22,20,24,21,23,22,22][i],strength=[13,9,15,12,14,16,8][i];
      s.observations.push({date,time:510,kind:'morning',after:levels(c,p)});
      add(date,540,60,designs[i],'Дизайн',levels(10,4),60,levels(c,p),levels(c-focus,p-4));
      const n=[45,30,60,45,30,45,30][i];
      add(date,690,45,study[i],'Учёба',levels(12,4),n,levels(c-focus+3,p-2),levels(c-focus+3-n/5,p-2-n/15));
      const m=[45,30,60,45,45,60,30][i];
      add(date,1020,m,sport[i],'Спорт',levels(4,12),m,levels(c-focus+1,p-6),levels(c-focus+1-m/15,p-6-strength));
      d.levels=clone(s.facts.at(-1).levels);d.measuredAt=1020+m;d.measureKind='fact';
      if(i===1||i===3)d.fixed.push({id:'m'+i,title:'Встреча с командой',start:900,end:945,cost:levels(5,2)});
    }
    add(mon,540,60,'Макет страницы оплаты','Дизайн',levels(10,4));
    add(mon,660,60,'Прототип корзины','Дизайн',levels(10,4));
    for(const [i,title] of ['Подобрать примеры','Разобрать обратную связь','Подготовить тезисы','Проверить ссылки','Репетиция защиты'].entries())
      add(plusDays(mon,i+2),600,30,title,'Учёба',levels(12,4));
    return s;
  }
  function accepted(){
    const s=seed(),item=PersonalEnergy.recommendations(s).find(x=>x.activity==='Дизайн');
    s.energyChoices=PersonalEnergy.decide(s,item,'accept');
    return s;
  }
  const plan=s=>Engine.plan({...s,reviewOnly:true});
  function start(){
    const top=document.createElement('section');
    top.id='walkthrough';
    top.innerHTML='<div class="example-top"><strong>Ольга · Учебный профиль</strong><small>14–27 декабря 2026 · Данные примера хранятся до перезагрузки</small></div><div class="example-tabs"></div><div id="week-caption"></div>';
    document.querySelector('main').prepend(top);
    const bar=top.querySelector('.example-tabs');
    for(const [i,title] of ['Итоги недели','Расход сил','Рекомендации','Следующая неделя','Сравнение'].entries()){
      const b=document.createElement('button');b.textContent=title;b.dataset.step=i;bar.append(b);
      b.onclick=()=>go(i);
    }
    function go(i){
      for(const b of bar.children)b.setAttribute('aria-pressed',String(+b.dataset.step===i));
      const cap=$('week-caption');cap.replaceChildren();
      if(i<3){
        tab('analytics');
        if(i>0)document.querySelector(i===1?'.cost-chart':'#energy-tips').scrollIntoView({block:'start'});
        return;
      }
      const baseline=seed(),adjusted=accepted(),raw=plan(baseline),corrected=plan(adjusted);
      const old=state;state=adjusted;
      const choice=PlannerTools.lighterDay(corrected);
      state=old;
      if(!choice){cap.textContent='Не удалось найти свободное время.';return;}
      if(i===3){
        state=adjusted;proposal=corrected;render();tab('plan');
        cap.innerHTML='<p>В этом варианте Ольга приняла оценку для дизайна. Проверь предложенный перенос и нажми «Принять план», чтобы изменить календарь примера.</p>';
        return;
      }
      const day=(p,d)=>Math.round(p.days.find(r=>r.date===d).remaining.cognitive);
      const date=choice.next.date;
      const row=(name,p)=>'<tr><th>'+name+'</th>'+[mon,date].map(d=>'<td>'+day(p,d)+'<progress value="'+day(p,d)+'" max="100"></progress></td>').join('')+'</tr>';
      cap.innerHTML='<article id="example-compare"><h2>Как меняется запас внимания</h2><p>К концу дня, из 100 баллов</p><table><thead><tr><th>Вариант</th><th>Пн, 21.12</th><th>Вт, 22.12</th></tr></thead><tbody>'+row('По настройкам',raw)+row('По отметкам',corrected)+row('После переноса',choice.plan)+'</tbody></table><p>«'+esc(choice.title)+'» переходит с понедельника на вторник. Обе задачи остаются в плане по часу каждая.</p><small>Прогноз по учебным данным. Реальный остаток станет известен после занятия.</small></article>';
      state=adjusted;state.sessions=clone(choice.plan.sessions);proposal=null;render();tab('calendar');
      const mount=$('visual-schedule');ScheduleTimeline.select(mount,mon);ScheduleTimeline.render(mount,state,null);
      mount.querySelector('[data-vst-focus="week"]').click();
    }
    go(0);
  }
  return {seed,start};
})();
