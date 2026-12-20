'use strict';
(() => {
  const key='flex-week-appearance-v1';
  const root=document.documentElement;
  const buttons=[...document.querySelectorAll('[data-appearance]')];
  const apply=value=>{
    const theme=value==='dark'?'dark':'light';
    root.dataset.theme=theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#17263a':'#d9e7f6');
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.appearance===theme));
  };
  let saved=null;
  try{saved=localStorage.getItem(key);}catch{}
  apply(saved);
  for(const button of buttons)button.addEventListener('click',()=>{
    const choice=button.dataset.appearance;
    apply(choice);
    try{localStorage.setItem(key,choice);}catch{}
  });
  window.addEventListener('storage',event=>{if(event.key===key)apply(event.newValue);});
})();
