'use strict';
const Onboarding=(()=>{
  const key='flex-week-intro-v1';
  function init(){
    const dialog=$('welcome'),pages=[...dialog.querySelectorAll('[data-ob-page]')],steps=$('welcome-steps');
    const next=$('welcome-next'),prev=$('welcome-prev'),start=$('welcome-start'),skip=$('welcome-skip');
    let index=0,replay=false;
    function paint(){
      for(const [i,page] of pages.entries()){
        page.hidden=i!==index;
        steps.children[i].toggleAttribute('data-current',i===index);
      }
      const heading=pages[index].querySelector('h2');
      dialog.setAttribute('aria-labelledby',heading.id);
      steps.setAttribute('aria-label','Шаг '+(index+1)+' из '+pages.length);
      const last=index===pages.length-1;
      prev.hidden=index===0;
      next.textContent=last?(replay?'Готово':'Создать мой план'):'Далее';
      start.hidden=last;
      skip.textContent=replay?'Закрыть':'Пропустить';
      $('welcome-choices').hidden=replay;
      return heading;
    }
    function open(again){
      if(dialog.open)return;
      replay=again;index=0;
      const heading=paint();
      dialog.showModal();
      heading.focus();
    }
    function leave(){
      if(!replay)try{localStorage.setItem(key,'1');}catch{}
      dialog.close();
    }
    function personal(){
      switchProfile(false);
      if(!state.demo)leave();
    }
    next.onclick=()=>{
      if(index+1<pages.length){index++;paint().focus();return;}
      if(replay)leave();else personal();
    };
    prev.onclick=()=>{if(index>0){index--;paint().focus();}};
    skip.onclick=leave;
    $('welcome-demo').onclick=()=>{leave();if(globalThis.LaunchDemo?.native)location.href='index.html?demo=1';};
    start.onclick=personal;
    $('onboarding-help').onclick=()=>open(true);
    dialog.oncancel=event=>{event.preventDefault();leave();};
    $('setup').addEventListener('close',()=>{if(dialog.open&&!replay&&!state.demo)leave();});
    if(globalThis.WeekExample||globalThis.LaunchDemo?.active||!state.demo||state.history.length||state.facts.length)return;
    let first=true;
    try{first=!localStorage.getItem(KEY)&&!localStorage.getItem(key);}catch{}
    if(first)open(false);
  }
  return {init};
})();
