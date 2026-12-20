'use strict';
(()=>{
  const dialog=$('voice'),input=$('transcript'),entry=$('voice-entry'),review=$('voice-review');
  let pendingItems=null;
  const placeholder=input.placeholder;
  const notice=text=>{$('voice-status').textContent=text;};
  function back(){
    review.hidden=true;entry.hidden=false;notice('');input.focus();
  }
  function open(chat=false){
    pendingItems=null;input.placeholder=placeholder;$('voice-example').textContent='Пример';
    dialog.classList.toggle('chat-mode',chat===true);
    $('voice-heading').textContent=chat===true?'Планы в чате':'Список дел';
    $('voice-message').hidden=true;
    $('voice-chat').hidden=chat!==true;
    $('voice-chat').textContent='Напиши, что хочешь сделать и сколько времени нужно. Можно сразу несколько дел.';
    $('voice-parse').textContent=chat===true?'Отправить →':'Разобрать список →';
    if($('stale').open)return;
    $('voice-context').textContent=(state.demo?'Учебный пример · ':'Личный план · ')+dstr(state.from.date)+' — '+dstr(state.to);
    dialog.showModal();back();
  }
  $('list-editor').onclick=()=>open();
  $('chat-open').onclick=()=>open(true);
  input.onkeydown=e=>{
    if(dialog.classList.contains('chat-mode')&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){
      e.preventDefault();$('voice-parse').click();
    }
  };
  $('voice-close').onclick=()=>dialog.close();
  dialog.onclose=()=>{input.value='';$('voice-cards').replaceChildren();};
  $('voice-example').onclick=()=>{
    if(pendingItems){
      pendingItems=null;input.value='';input.placeholder=placeholder;
      $('voice-message').hidden=true;$('voice-chat').textContent='Что запланируем?';
      $('voice-example').textContent='Пример';notice('');input.focus();return;
    }
    input.value='Завтра подготовить отчёт на час, потом позвонить клиенту на 15 минут';
    notice('');
  };
  const periods={any:[0,1440],morning:[0,720],day:[720,1020],evening:[1020,1440]};
  function card(item){
    const row=document.createElement('fieldset');
    row.innerHTML='<label>Дело<input class="v-title" required maxlength="100"></label>'+
      '<div class="fields"><label>Минут<input type="number" class="v-time" required min="1" max="1440" placeholder="Уточни"></label>'+
      '<label>День<input type="date" class="v-date"></label>'+
      '<label>Когда<select class="v-period"><option value="any">Любое время</option><option value="morning">До 12:00</option><option value="day">12:00–17:00</option><option value="evening">После 17:00</option></select></label>'+
      '<label>Нагрузка<select class="v-load"><option value="10,4">Умственная</option><option value="4,12">Физическая</option><option value="5,5">Лёгкая</option></select></label></div>'+
      '<div class="bar"><label class="check"><input class="v-urgent" type="checkbox"> Срочно</label><button type="button">Убрать</button></div>';
    const field=q=>row.querySelector('.v-'+q);
    field('title').value=item.title;
    field('time').value=item.minutes??'';
    field('date').min=state.from.date;field('date').max=state.to;field('date').value=item.date;
    field('period').value=item.period||'any';field('load').value=item.load;
    field('urgent').checked=item.urgent;
    row.querySelector('button').onclick=()=>{row.remove();if(!review.querySelector('fieldset'))back();};
    return row;
  }
  $('voice-back').onclick=back;
  $('voice-parse').onclick=()=>{
    if(input.value.length>1800){notice('Раздели длинную запись на части до 1800 символов.');return;}
    const chat=dialog.classList.contains('chat-mode');
    let items=Dictation.parse(input.value.replace(/^(?:я )?хочу\s+/iu,''),state.from.date)
      .filter(x=>!(/^(и|в|на|а|к|с|затем)$/iu.test(x.title)&&!x.minutes));
    if(chat){
      if(pendingItems){
        const minutes=/^\d+$/.test(input.value.trim())?Number(input.value):items.length===1&&!items[0].title?items[0].minutes:0;
        if(!minutes||minutes>1440){
          notice('Напиши число минут от 1 до 1440 или нажми «Заново».');return;
        }
        pendingItems.find(x=>!x.minutes&&x.title).minutes=minutes;
        items=pendingItems;
      }
      if(items.length>20){notice('Отправь до 20 дел за раз.');return;}
      const missing=items.find(x=>!x.minutes&&x.title);
      if(missing){
        if(!pendingItems)$('voice-message').textContent=input.value;
        pendingItems=items;
        $('voice-message').hidden=false;
        $('voice-chat').textContent='Сколько времени нужно на «'+missing.title+'»?';
        $('voice-example').textContent='Заново';
        input.value='';input.placeholder='Например, 30 минут';input.focus();notice('');
        return;
      }
      if(pendingItems){
        input.value=$('voice-message').textContent;pendingItems=null;
        $('voice-example').textContent='Пример';input.placeholder=placeholder;
      }
      $('voice-message').hidden=false;
      $('voice-message').textContent=input.value;
      $('voice-chat').textContent=!items.length?'Напиши название дела. Например, «завтра прогулка на час».':
        'Дел в списке · '+items.length+'. '+(items.some(x=>!x.minutes)?'Уточни, сколько минут нужно.':'Проверь время и нажми «Распределить дела».');
    }
    if(!items.length||items.length>20){notice('Укажи от 1 до 20 дел за раз.');return;}
    $('voice-cards').replaceChildren(...items.map(card));
    entry.hidden=true;review.hidden=false;dialog.scrollTop=0;
    notice(chat?'':'Выделено дел: '+items.length+'. Для точного времени используй обычную форму задачи.');
  };
  review.onsubmit=e=>{
    e.preventDefault();
    if(!dialog.open||$('stale').open)return;
    const batch=[];
    for(const row of review.querySelectorAll('fieldset')){
      const field=q=>row.querySelector('.v-'+q);
      const title=field('title').value.trim(),n=Number(field('time').value);
      if(!title||title.length>100){notice('Название должно содержать от 1 до 100 символов.');field('title').focus();return;}
      const date=field('date').value,period=field('period').value;
      const [start,end]=periods[period];
      const windows=date||period!=='any'?(date?[date]:dates(state.from.date,state.to)).map(date=>({date,start,end})):[];
      const [c,p]=field('load').value.split(',').map(Number);
      const t={id:uid(),title,status:'active',remaining:n,min:Math.min(15,n),max:Math.min(60,n),
        windows,due:date?{date,time:Math.min(1439,end)}:null,rate:levels(c,p),activity:EnergyUI.activity(levels(c,p)),movable:true,urgent:field('urgent').checked};
      const errors=Engine.validateTask(t,state);
      if(errors.length){notice(errors.join(' '));return;}
      batch.push(t);
    }
    if(!batch.length)return;
    state.tasks.push(...batch);
    if(editing===null)$('task-form').hidden=true;
    dialog.close();
    propose('Добавлено дел: '+batch.length+'. Проверь предложенное время.');
  };
})();
