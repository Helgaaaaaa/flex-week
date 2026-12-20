/* Personal, self-reported estimates. Two independent 0..100 scales.
   All calculations are pure; never replace recorded facts or the user's inputs. */
(function(root){
  'use strict';
  const keys=['cognitive','physical'];
  const pair=fn=>Object.fromEntries(keys.map(k=>[k,fn(k)]));
  const valid=p=>keys.every(k=>Number.isFinite(p?.[k])&&p[k]>=0&&p[k]<=100);
  const clip=x=>Math.min(100,Math.max(0,Math.round(x)));
  const shift=(d,n)=>new Date(Date.parse(d+'T00:00Z')+86400000*n).toISOString().slice(0,10);
  const weekday=d=>new Date(d+'T00:00Z').getUTCDay();
  function median(xs){
    const a=xs.slice().sort((x,y)=>x-y),i=Math.floor(a.length/2);
    return (a[i]+a[a.length-1-i])/2;
  }
  // Aggregate within each day before comparing days, so one busy day cannot dominate.
  function summarize(entries,min=3){
    const groups=new Map();
    for(const [date,value] of entries){
      if(!groups.has(date))groups.set(date,[]);
      groups.get(date).push(value);
    }
    const daily=[...groups.values()].map(g=>pair(k=>median(g.map(v=>v[k]))));
    return {days:daily.length,value:daily.length>=min?pair(k=>Math.round(median(daily.map(x=>x[k])))):null};
  }
  function analyze(state){
    const today=state.from.date,first=shift(today,-89);
    const inRange=d=>typeof d==='string'&&d>=first&&d<=today;
    const am=new Map(),pm=new Map(),samples=new Map();
    const add=(name,date,value)=>{
      if(!samples.has(name))samples.set(name,[]);
      samples.get(name).push([date,value]);
    };
    const seen=new Set();
    if(!state.demo){
      for(const row of state.observations||[]){
        if(row.excluded||!inRange(row.date)||!valid(row.after))continue;
        if(row.kind==='morning')am.set(row.date,row.after);
        if(row.kind==='evening')pm.set(row.date,row.after);
        if(['walk','break'].includes(row.kind)&&valid(row.before)&&row.minutes>=10&&row.minutes<=180){
          add(row.kind,row.date,pair(k=>30*(row.after[k]-row.before[k])/row.minutes));
        }
      }
      for(const f of state.facts||[]){
        if(f.excluded||!inRange(f.date)||!valid(f.before)||!valid(f.levels)||!f.activity||
           !f.key||seen.has(f.key)||!(f.elapsed>=10&&f.elapsed<=240)||f.minutes<=0)continue;
        seen.add(f.key);
        add('work:'+f.activity,f.date,pair(k=>60*(f.before[k]-f.levels[k])/f.elapsed));
      }
    }
    const mornings=[...am].sort(([a],[b])=>a.localeCompare(b));
    const baseline=summarize(mornings,5);
    const weekly=Array.from({length:7},(_,i)=>summarize(mornings.filter(([d])=>weekday(d)===i)));
    const nights=summarize(mornings.filter(([date])=>pm.has(shift(date,-1))).map(([d,v])=>
      [d,pair(k=>v[k]-pm.get(shift(d,-1))[k])]));
    const last=am.has(today)?today:shift(today,-1);
    const recent=[-2,-1,0].map(n=>am.get(shift(last,n)));
    const previous=summarize(mornings.filter(([d])=>d<shift(last,-2)),5);
    const fatigue=previous.value&&recent.every(valid)?pair(k=>{
      const gaps=recent.map(v=>previous.value[k]-v[k]);
      return Math.min(...gaps)>=5?Math.round(median(gaps)):0;
    }):null;
    const rates=Object.fromEntries([...samples].map(([key,rows])=>[key,summarize(rows)]));
    return {today,baseline,weekly,nights,fatigue,rates,yesterday:pm.get(shift(today,-1)),enabled:!state.demo&&state.learnEnergy===true};
  }
  function predict(state,model,previousPlan){
    const m=model,byDay=new Map((previousPlan?.days||[]).map(d=>[d.date,d]));
    const today=state.from.date;
    const result=[];
    let prior=null;
    for(const day of state.days.filter(d=>d.date>=today&&d.date<=state.to).slice().sort((a,b)=>a.date.localeCompare(b.date))){
      const offset=(Date.parse(day.date)-Date.parse(today))/86400000;
      const measured=day.measuredAt!=null;
      const legacyDefault=day.template==null&&state.profile&&keys.every(k=>day.levels?.[k]===state.profile.energy);
      const manual=measured||day.manualLevels||(!day.template&&!legacyDefault)||!valid(day.levels);
      const usual=m.weekly[weekday(day.date)].value||m.baseline.value;
      const causes=[];
      if(manual)causes.push(measured?'отметка':'вручную');
      else causes.push(usual?(m.weekly[weekday(day.date)].value?'день недели':'обычное утро'):'ориентир');
      const levels=manual?{...day.levels}:pair(k=>{
        let amount=usual?.[k]??day.levels[k];
        if(m.fatigue?.[k]>0&&offset<=2){
          const reduced=(m.baseline.value?.[k]??amount)-m.fatigue[k]*(3-offset)/3;
          if(reduced<amount){amount=reduced;causes.push('спад');}
        }
        // Never project an unobserved positive effect of a break. Overnight recovery
        // caps tomorrow's starting level, it cannot raise it above a typical morning.
        if(offset===0&&m.yesterday&&m.nights.value){
          const cap=m.yesterday[k]+m.nights.value[k];
          if(cap<amount){amount=cap;causes.push('вчера вечером');}
        }
        if(prior&&shift(prior.date,1)===day.date&&m.nights.value){
          const spent=byDay.get(prior.date)?.spent?.[k];
          if(Number.isFinite(spent)&&Number.isFinite(prior.levels[k])){
            const cap=prior.levels[k]-spent+m.nights.value[k];
            if(cap<amount){amount=cap;causes.push('после нагрузки');}
          }
        }
        return clip(amount);
      });
      prior={date:day.date,levels,manual,source:[...new Set(causes)].join(', ')};
      result.push(prior);
    }
    return result;
  }
  // The estimate and the value approved by the user have separate lifetimes.
  function effective(base,rate){
    return pair(k=>rate?.[k]>0?rate[k]:base[k]);
  }
  function sameRate(a,b){return keys.every(k=>a?.[k]===b?.[k]);}
  function recommendations(state,m=analyze(state)){
    const groups=new Map();
    for(const t of state.tasks){
      if(!t.activity||t.manualRate||!valid(t.rate))continue;
      if(!groups.has(t.activity))groups.set(t.activity,[]);
      groups.get(t.activity).push(t);
    }
    const items=[];
    for(const [activity,all] of groups){
      const tasks=all.filter(t=>t.status==='active'&&t.remaining>0);
      const sample=m.rates['work:'+activity],choice=state.energyChoices?.['work:'+activity];
      if(!sample&&!choice)continue;
      const base=(tasks[0]||all[0]).rate;
      const current=effective(base,choice?.accepted);
      const next=effective(base,sample?.value);
      const changed=(tasks.length?tasks:all).some(t=>!sameRate(effective(t.rate,choice?.accepted),effective(t.rate,sample?.value)));
      const pending=!!sample?.value&&changed&&!sameRate(sample.value,choice?.declined);
      items.push({activity,days:sample?.days||0,base,current,next,tasks,choice,pending,sample:sample?.value});
    }
    return items.sort((a,b)=>Number(b.pending)-Number(a.pending));
  }
  function decide(state,item,action){
    const choices={...state.energyChoices},key='work:'+item.activity;
    if(action==='reset')delete choices[key];
    else if(action==='accept'&&item.sample)choices[key]={accepted:item.sample};
    else if(action==='decline'&&item.sample)choices[key]={accepted:choices[key]?.accepted,declined:item.sample};
    else if(action==='review')choices[key]={accepted:choices[key]?.accepted};
    return choices;
  }
  function adaptTasks(tasks,m,choices){
    return tasks.map(t=>{
      const approved=choices?.['work:'+t.activity]?.accepted;
      if(!approved||t.manualRate||!valid(t.rate))return t;
      return {...t,rate:effective(t.rate,approved)};
    });
  }
  function schedule(state,solve){
    if(state.demo||!state.learnEnergy)return solve(state);
    const m=analyze(state),tasks=adaptTasks(state.tasks,m,state.energyChoices);
    const adjustments=tasks.filter((t,i)=>t.status==='active'&&t.remaining>0&&keys.some(k=>t.rate?.[k]!==state.tasks[i].rate?.[k]))
      .map(t=>({title:t.title,rate:t.rate,base:state.tasks.find(x=>x.id===t.id).rate}));
    let forecast=predict(state,m),plan;
    // Refine after actual placement. Only lower estimates inside this calculation.
    // A changed distribution never silently increases a day's available budget.
    for(let i=0;i<5;i++){
      const index=new Map(forecast.map(f=>[f.date,f.levels]));
      const days=state.days.map(d=>index.has(d.date)?{...d,levels:index.get(d.date)}:d);
      plan=solve({...state,tasks,days});
      if(!m.nights.value)break;
      const next=predict(state,m,plan);
      let changed=false;
      for(let j=0;j<forecast.length;j++){
        if(forecast[j].manual)continue;
        for(const k of keys)if(next[j].levels[k]<forecast[j].levels[k]){
          changed=true;
          if(i<4){forecast[j].levels[k]=next[j].levels[k];forecast[j].source=next[j].source;}
        }
      }
      if(!changed)break;
      if(i===4){
        plan.complete=false;
        plan.warnings.push('Прогноз после переносов ещё меняется. Проверь нагрузку вручную.');
        plan.unstable=true;
      }
    }
    return {...plan,forecast,adjustments};
  }
  const api={analyze,predict,adaptTasks,schedule,valid,recommendations,decide};
  if(typeof module!=='undefined')module.exports=api;
  root.PersonalEnergy=api;
})(globalThis);
