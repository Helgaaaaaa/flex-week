'use strict';
{
  // Set a public support alias approved for distribution. Leave blank in unpublished builds.
  const SUPPORT_EMAIL = 'ts.product.sup@yandex.ru';
  const isEmail=/^[A-Za-z0-9._+-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9.-]{0,187}[A-Za-z0-9])?\.[A-Za-z]{2,24}$/;
  const dialog=document.querySelector('#support-dialog');
  const contact=document.querySelector('#support-contact');
  const field=document.querySelector('#support-address');
  const link=document.querySelector('#support-email');
  const status=document.querySelector('#support-status');
  const configured=isEmail.test(SUPPORT_EMAIL);
  contact.hidden=!configured;
  document.querySelector('#support-unavailable').hidden=configured;
  if(configured){
    field.value=SUPPORT_EMAIL;
    link.setAttribute('href','mailto:'+SUPPORT_EMAIL);
  }
  for(const button of document.querySelectorAll('[data-open-support]')){
    button.addEventListener('click',()=>{
      status.textContent='';
      if(!dialog.open)dialog.showModal();
    });
  }
  document.querySelector('#support-copy').addEventListener('click',async()=>{
    if(!configured)return;
    field.focus();
    field.select();
    status.textContent='Адрес выделен. Скопируй его через меню устройства.';
    try{
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      status.textContent='Адрес скопирован.';
    }catch{ /* The selected address remains available for manual copying. */ }
  });
}
