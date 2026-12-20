const ResultUI=(()=>{
  let planned=0,limit=0,drag=null;
  const keys=['minutes','cognitive','physical'];
  const zones=()=>Array.from(document.querySelectorAll('#result-zones button'));
  const field=k=>$('fact-'+k),bar=k=>$('slide-'+k);
  function paint(k){
    const val=numeric('fact-'+k),track=bar(k);
    const shown=val==null?Math.round(track.max/2):Math.min(track.max,Math.max(0,val));
    track.value=shown;
    track.style.setProperty('--level',100*shown/Math.max(1,track.max)+'%');
    track.classList.toggle('unset',val==null);
    track.setAttribute('aria-valuetext',val==null?'Не указано':val+(k==='minutes'?' минут':' из 100'));
    if(k==='minutes'){
      $('drop-guide').textContent=val==null?'Перетащи карточку или нажми':
        val>Number(field(k).max)?'Это больше остатка задачи':
        'После сохранения останется '+Math.max(0,Number(field(k).max)-val)+' мин';
      const finish=$('finish-task');
      $('finish-line').hidden=val==null||val<=0||val>=Number(field(k).max);
      if($('finish-line').hidden)finish.checked=false;
      if(finish.checked||val===Number(field(k).max))$('drop-guide').textContent='Задача будет завершена';
      const active=val==null?'':val===0?'skip':val>=limit?'full':'part';
      zones().forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.zone===active)));
    }
  }
  function choose(mode){
    const n=mode==='skip'?0:mode==='full'?limit:Math.max(1,Math.floor(limit/2));
    field('minutes').value=n;paint('minutes');

  }
  function reset(s){
    finish();
    $('finish-task').checked=false;$('finish-line').hidden=true;
    $('result-more').open=false;
    $('exclude-fact').checked=false;
    $('fact-error').textContent='';
    if(!s)return;
    const t=taskBy(s.taskId);
    planned=s.end-s.start;limit=Math.min(planned,t.remaining);
    $('result-title').textContent=t.title;
    $('result-slot').textContent=slotLabel(s)+' · '+planned+' мин';
    $('result-total').textContent='из '+planned+' мин';
    $('drop-guide').textContent='Перетащи карточку или нажми';
    bar('minutes').max=Math.max(1,limit);
    bar('minutes').disabled=limit===0;
    field('minutes').max=t.remaining;
    zones().forEach(b=>b.disabled=b.dataset.zone==='part'?limit<2:b.dataset.zone==='full'&&limit===0);
    for(const k of keys){field(k).value='';paint(k);}
  }
  function finish(){
    if(!drag)return;
    const {card,id}=drag;
    drag=null;
    if(card.hasPointerCapture(id))card.releasePointerCapture(id);
    card.classList.remove('moving');
    card.style.removeProperty('transform');
    zones().forEach(z=>z.classList.remove('over'));
  }
  function hover(e){
    return zones().find(z=>{
      const r=z.getBoundingClientRect();
      return !z.disabled&&e.clientX>=r.left-2&&e.clientX<=r.right+2&&e.clientY>=r.top-8&&e.clientY<=r.bottom+8;
    });
  }
  function extraTrack(id,name,max){
    const number=$(id),track=document.createElement('input');
    track.type='range';track.className='result-track';track.min=number.min;track.max=max;
    track.setAttribute('aria-label',name);
    number.parentElement.after(track);
    function sync(){
      track.value=number.value||Math.round(max/2);
      track.style.setProperty('--level',100*(track.value-track.min)/(track.max-track.min)+'%');
      track.classList.toggle('unset',!number.value);
      track.setAttribute('aria-valuetext',number.value||'Не указано');
    }
    track.oninput=track.onclick=()=>{number.value=track.value;sync();};
    number.addEventListener('input',sync);
    $('before-box').addEventListener('toggle',sync);
    $('before-type').addEventListener('click',sync);
    sync();
  }
  function init(){
    extraTrack('pre-cognitive','Концентрация до начала',100);
    extraTrack('pre-physical','Запас сил до начала',100);
    extraTrack('elapsed','Сколько времени заняло дело (мин)',240);
    const card=$('result-task');
    for(const k of keys){
      const slide=bar(k),number=field(k);
      number.oninput=()=>paint(k);
      slide.onpointerup=slide.oninput=slide.onclick=()=>{number.value=slide.value;paint(k);};
      slide.onkeydown=e=>{
        if(e.key==='Enter'||e.key===' '){e.preventDefault();number.value=slide.value;paint(k);}
      };
    }
    $('fact-section').addEventListener('invalid',e=>{
      const details=e.target.closest('details');if(details)details.open=true;
    },true);
    $('finish-task').onchange=()=>paint('minutes');
    zones().forEach(b=>b.onclick=()=>choose(b.dataset.zone));
    $('result-grip').onclick=()=>zones().find(b=>!b.disabled)?.focus();
    card.onpointerdown=e=>{
      if($('done-dialog').open||!e.isPrimary||e.button!==0||e.target.closest('select')||drag)return;
      drag={x:e.clientX,y:e.clientY,id:e.pointerId,card};
      card.setPointerCapture(e.pointerId);
    };
    card.onpointermove=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(Math.hypot(dx,dy)<5&&!drag.moved)return;
      drag.moved=true;
      card.classList.add('moving');
      card.style.transform='translate('+dx+'px,'+dy+'px) scale(.8)';
      const hit=hover(e);
      zones().forEach(b=>b.classList.toggle('over',b===hit));
    };
    card.onpointerup=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const hit=drag.moved&&hover(e);
      finish();
      if(hit)choose(hit.dataset.zone);
    };
    card.onpointercancel=card.onlostpointercapture=finish;
    document.addEventListener('keydown',e=>{if(e.key==='Escape')finish();});
  }
  return {init,reset};
})();
