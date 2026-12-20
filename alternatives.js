'use strict';
const Alternatives=(()=>{
  let original=null,edited=null;
  function eligible(s){
    return point(s.date,s.start)>=cutoff()&&s.date<=state.to&&state.timer?.key!==slotId(s)&&
      (taskBy(s.taskId)?.movable!==false||!state.sessions.some(x=>same(x,s)));
  }
  function card(c,p){
    const slots=p.sessions.filter(s=>s.taskId===c.taskId&&eligible(s));
    const best=p.preferred;
    const match=best&&slots.some(s=>s.start>=best.start&&s.start<best.end&&!state.sessions.some(old=>same(old,s)));
    const task=taskBy(c.taskId);
    const reason=match?'Начало совпадает с твоим удачным временем — '+esc(best.name.toLowerCase())+'. За '+best.days+' дн. в это время выполнено '+best.percent+'% плана.':
      task?.due&&slots.length?'До срока '+dstr(task.due.date)+' · '+fmt(task.due.time)+'.':'';
    const text=c.before.length?esc(c.before.join(', '))+' → '+esc(c.after.join(', ')||'вне плана'):esc(c.after.join(', '));
    return '<li><b>'+esc(c.title)+'</b><br>'+text+
      (reason?'<small>'+reason+'</small>':'')+
      (slots.length?'<div class="alt-actions"><button data-alternative="'+esc(c.taskId)+'">Другое время</button><button data-edit="'+esc(c.taskId)+'">Изменить задачу</button></div>':'<small>'+esc(c.reason)+'</small>')+'</li>';
  }
  function check(p,source,date,start){
    if(!date||!validIso(date)||date<state.from.date||date>state.to||start==null||point(date,start)<cutoff())return null;
    const next={...source,date,start,end:start+source.end-source.start};
    if(next.end>1440||same(next,source))return null;
    const sessions=p.sessions.map(s=>s===source?next:s);
    const plan=Engine.plan({...state,sessions,reviewOnly:true});
    if(plan.unstable||plan.days.some(d=>d.fixedConflicts.length)||plan.proposedMinutes!==p.proposedMinutes)return null;
    const reserve=plan.days.find(d=>d.date===date)?.reserveUsed||0;
    return {plan,next,reserve:reserve>(p.days.find(d=>d.date===date)?.reserveUsed||0)};
  }
  function choices(p,s){
    const other=p.sessions.filter(x=>x!==s),task=taskBy(s.taskId),len=s.end-s.start;
    const candidates=[];
    for(const d of state.days){
      if(d.date<state.from.date||d.date>state.to||task.due&&d.date>task.due.date)continue;
      const info=ScheduleTimeline.dayInfo(state,d.date,other);
      for(const gap of info.open){
        const ranges=task.windows?.length?task.windows.filter(w=>w.date===d.date):[gap];
        for(const window of ranges){
          const a=Math.max(gap.start,window.start,d.date===state.from.date?state.from.time:0);
          const b=Math.min(gap.end,window.end,task.due?.date===d.date?task.due.time:1440)-len;
          if(b<a)continue;
          for(const start of new Set([a,b,600,720,840,960,1080,s.end])){
            if(start<a||start>b||d.date===s.date&&start===s.start)continue;
            const score=d.date===s.date?(start>=s.end?0:2):d.date>s.date?1:3;
            candidates.push({date:d.date,start,score});
          }
        }
      }
    }
    const result=[];
    candidates.sort((a,b)=>a.score-b.score||a.date.localeCompare(b.date)||a.start-b.start);
    const tested=new Set();
    for(const c of candidates){
      if(result.length>=4||tested.size>=24)break;
      if(result.filter(v=>v.next.date===c.date).length>=2||tested.has(c.date+'/'+c.start))continue;
      tested.add(c.date+'/'+c.start);
      const option=check(p,s,c.date,c.start);
      if(option)result.push(option);
    }
    return result;
  }
  function open(id){
    const p=proposal;
    const slots=p.sessions.filter(s=>s.taskId===id&&eligible(s));
    if(!slots.length)return;
    const dialog=$('alt-dialog'),select=$('alt-part'),date=$('alt-date'),time=$('alt-time'),list=$('alt-list'),error=$('alt-error');
    $('alt-heading').textContent=taskBy(id).title;
    select.replaceChildren(...slots.map((s,i)=>new Option('Часть '+(i+1)+' · '+slotLabel(s),i)));
    select.hidden=slots.length===1;
    date.min=state.from.date;date.max=state.to;
    function apply(option){
      if(p!==proposal||$('stale').open){dialog.close();return;}
      if(!option){error.textContent='Не получается поставить сюда. Проверь срок, рабочие часы, перерывы и другие дела.';return;}
      if(option.reserve&&!confirm('Использовать запасное время?'))return;
      if(edited!==p)original=p;
      proposal=edited=option.plan;
      dialog.close();renderPlan();
      $('alt-reset').focus({preventScroll:true});
    }
    function fill(){
      const s=slots[Number(select.value)];
      date.value=s.date;time.value=fmt(s.start);error.textContent='';
      $('alt-current').hidden=slots.length>1;
      $('alt-current').textContent='Сейчас в предложении · '+slotLabel(s);
      list.replaceChildren();
      for(const option of choices(p,s)){
        const button=document.createElement('button');
        button.type='button';button.textContent=slotLabel(option.next);
        button.onclick=()=>apply(option);
        list.append(button);
      }
      if(!list.children.length)list.textContent='Других свободных мест не нашли. Можно изменить срок или разбить задачу.';
      $('alt-use').onclick=()=>apply(check(p,s,date.value,minute(time.value)));
    }
    select.onchange=fill;
    $('alt-edit').onclick=()=>{dialog.close();editTask(taskBy(id));};
    $('alt-close').onclick=()=>dialog.close();
    fill();dialog.showModal();
  }
  function sync(p){
    $('alt-reset').hidden=!p||p!==edited;
    if(p!==edited){original=null;edited=null;}
  }
  function init(){
    $('proposal-list').addEventListener('click',e=>{
      const id=e.target.closest('button')?.dataset.alternative;
      if(id&&proposal)open(id);
    });
    $('alt-reset').onclick=()=>{
      if(proposal===edited&&original){proposal=original;renderPlan();}
    };
  }
  return {init,card,sync};
})();