// A deliberately small Russian dictation grammar. Everything is reviewed before saving.
(function(root){
  'use strict';
  const units='ноль один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать'.split(' ');
  const nums={одна:1,одну:1,две:2,двадцать:20,тридцать:30,сорок:40,пятьдесят:50,шестьдесят:60,семьдесят:70,восемьдесят:80,девяносто:90};
  units.forEach((v,i)=>nums[v]=i);
  const number='(?:\\d+|(?:'+Object.keys(nums).join('|')+')(?:\\s+(?:'+units.slice(1,10).join('|')+'|одну|две))?)';
  const value=s=>Number(s)||s.split(/\s+/).reduce((n,k)=>n+(nums[k.toLowerCase()]||0),0);
  const duration=new RegExp('(?:^|\\s)(?:на\\s+)?(?:(полчаса|полтора\\s+часа|час с половиной)|(?:('+number+')\\s*)?час(?:а|ов)?(?:\\s+(?:и\\s+)?('+number+')\\s*мин(?:ут(?:у|ы|а)?)?)?|('+number+')\\s*мин(?:ут(?:у|ы|а)?)?)(?=\\s|$)','iu');
  const plus=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
  const days=['воскресенье','понедельник','вторник','среду','четверг','пятницу','субботу'];
  function parse(text,from){
    let currentDate='',period='';
    const parts=text.replace(/(\d)[.,](\d)\s*час/giu,'$1,$2 час')
      .replace(/(\d),5\s*час(?:а|ов)?/giu,(_,n)=>(+n*60+30)+' минут')
      .replace(/(час(?:а|ов)?|минут[ыуа]?|полчаса)\s+и\s+(?!\d+\s*мин|[а-яё]+\s+минут)/giu,'$1;')
      .split(/(?:[;\n,.!?]+|(?:^|\s)(?:а\s+)?(?:потом|затем|далее|следующее дело|новая задача|и ещё|и еще)(?=\s|$))/iu);
    const list=[];
    for(const raw of parts){
      let title=raw.trim().replace(/^(?:и\s+|добавь\s+|запланируй\s+|мне нужно\s+|нужно\s+)/iu,'').trim();
      if(!title)continue;
      title=title.replace(/(?:^|\s)(?:на\s+|во?\s+)?(сегодня|завтра|послезавтра|понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье)(?=\s|$)/iu,(_,word)=>{
        const w=word.toLowerCase(),day=days.indexOf(w);
        currentDate=plus(from,day<0?['сегодня','завтра','послезавтра'].indexOf(w):(day-new Date(from+'T00:00Z').getUTCDay()+7)%7);
        period='';return ' ';
      });
      title=title.replace(/(?:^|\s)(утром|днём|днем|вечером)(?=\s|$)/iu,(_,w)=>{
        period=({утром:'morning',днём:'day',днем:'day',вечером:'evening'})[w.toLowerCase()];return ' ';
      });
      let minutes=null;
      title=title.replace(duration,(_,special,h,m,only)=>{
        minutes=special?(special.toLowerCase()==='полчаса'?30:90):only?value(only):(h?value(h):1)*60+(m?value(m):0);
        return ' ';
      });
      const urgent=/(?:^|\s)срочно(?=\s|$)/iu.test(title);
      title=title.replace(/(?:^|\s)срочно(?=\s|$)/iu,' ').replace(/\s+/g,' ').replace(/^[\s:—–-]+|[\s:—–-]+$/g,'');
      if(!title&&minutes===null)continue;
      const load=/трениров|пробеж|убор|убра[тн]|спортзал|прогул/iu.test(title)?'4,12':
        /звон|купить|магазин|поздрав/iu.test(title)?'5,5':'10,4';
      list.push({title,minutes,date:currentDate,period,load,urgent});
    }
    return list;
  }
  root.Dictation={parse};
  if(typeof module!=='undefined')module.exports=root.Dictation;
})(globalThis);
