/* Offline iCalendar import. Only busy intervals and their titles leave this module. */
(function(root){
  'use strict';
  const ICAL=root.ICAL||(typeof require==='function'?require('./ical-vendor.js'):null);
  const MAX_BYTES=4*1024*1024, MAX_EVENTS=6000, MAX_ROWS=1200, MAX_STEPS=45000;
  const dayMs=86400000, pad=n=>String(n).padStart(2,'0');
  const dateOf=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const next=s=>new Date(Date.parse(s+'T00:00:00Z')+dayMs).toISOString().slice(0,10);
  const validDay=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
  function opaque(value){
    let h=2166136261,g=0x9e3779b9;
    for(let i=0;i<value.length;i++){h=Math.imul(h^value.charCodeAt(i),16777619);g=Math.imul(g^value.charCodeAt(i),1597334677);}
    return (h>>>0).toString(36)+'-'+(g>>>0).toString(36);
  }
  function wall(t,end){
    if(!t||t.year<1900||t.year>2100)throw Error('date');
    if(t.isDate||t.zone===ICAL.Timezone.localTimezone){
      const d=new Date(0);
      d.setUTCFullYear(t.year,t.month-1,t.day);
      d.setUTCHours(t.isDate?0:t.hour,t.isDate?0:t.minute+(end&&t.second>0?1:0),0,0);
      return {day:d.toISOString().slice(0,10),minute:d.getUTCHours()*60+d.getUTCMinutes()};
    }
    const seconds=t.toUnixTime();
    const d=new Date(Math[end?'ceil':'floor'](seconds/60)*60000);
    if(!Number.isFinite(+d))throw Error('date');
    return {day:dateOf(d),minute:d.getHours()*60+d.getMinutes()};
  }
  function known(component){
    for(const k of ['dtstart','dtend','recurrence-id','rdate','exdate'])
      for(const prop of component.getAllProperties(k)){
        const zone=prop.getParameter('tzid');
        if(zone&&!ICAL.TimezoneService.has(zone))return false;
      }
    return true;
  }
  function safeRules(component){
    if(component.getAllProperties('rrule').length>1||component.getAllProperties('rdate').length>400||component.getAllProperties('exdate').length>400)return false;
    const rule=component.getFirstPropertyValue('rrule');
    if(!rule)return true;
    if(!['DAILY','WEEKLY','MONTHLY','YEARLY'].includes(rule.freq)||rule.interval>366)return false;
    if(Object.keys(rule.parts||{}).some(k=>['BYHOUR','BYMINUTE','BYSECOND','BYYEARDAY','BYWEEKNO'].includes(k)))return false;
    return Object.values(rule.parts||{}).reduce((n,a)=>n*Math.max(1,a.length),1)<=240;
  }
  function parse(text,{from,to,minute=0}){
    if(typeof text!=='string'||text.length>MAX_BYTES)throw Error('size');
    if(!validDay(from)||!validDay(to)||to<from||Date.parse(to)-Date.parse(from)>61*dayMs)throw Error('range');
    text=text.replace(/^\uFEFF/,'');
    if(!/^BEGIN:VCALENDAR\s*$/im.test(text)||!/^END:VCALENDAR\s*$/im.test(text))throw Error('format');
    if((text.match(/^BEGIN:VEVENT\s*$/gim)||[]).length>MAX_EVENTS)throw Error('events');
    const rows=[],seen=new Set(),stats={invalid:0,skipped:0,capped:false};
    let steps=0;
    function append(item,start,end,id){
      if(String(item.component.getFirstPropertyValue('status')).toUpperCase()==='CANCELLED'||
        String(item.component.getFirstPropertyValue('transp')).toUpperCase()==='TRANSPARENT'){stats.skipped++;return;}
      const a=wall(start,false),b=wall(end,true);
      if(a.day>b.day||(a.day===b.day&&a.minute>=b.minute)){stats.invalid++;return;}
      if(b.day<from||a.day>to)return;
      const title=String(item.summary||'Событие календаря').replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,100)||'Событие календаря';
      for(let d=a.day>from?a.day:from;d<=to&&d<=b.day;d=next(d)){
        const lo=Math.max(d===a.day?a.minute:0,d===from?minute:0),hi=d===b.day?b.minute:1440;
        if(lo>=hi)continue;
        // Imported ids are opaque; raw Google UIDs may contain email addresses.
        const key=d+'/'+opaque(id);
        if(seen.has(key))continue;
        if(rows.length>=MAX_ROWS){stats.capped=true;return;}
        seen.add(key);rows.push({key,date:d,start:lo,end:hi,title,allDay:!!start.isDate});
      }
    }
    // A selected file's timezone definitions are scoped to this parse only.
    ICAL.TimezoneService.reset();
    try{
      const data=ICAL.parse(text);
      const cal=new ICAL.Component(data);
      if(cal.name!=='vcalendar')throw Error('format');
      const zoneComponents=cal.getAllSubcomponents('vtimezone');
      if(zoneComponents.length>80)throw Error('events');
      for(const z of zoneComponents){
        const id=z.getFirstPropertyValue('tzid');
        if(typeof id!=='string'||id.length>120||!z.getAllSubcomponents().every(safeRules))continue;
        const entry=new ICAL.Timezone({component:z,tzid:id});
        ICAL.TimezoneService.register(entry);
      }
      const masters=[],exceptions=new Map(),components=cal.getAllSubcomponents('vevent');
      for(const c of components){
        try{
          if(!known(c)||!safeRules(c)){stats.invalid++;continue;}
          const u=c.getFirstPropertyValue('uid');
          if(c.hasProperty('recurrence-id')){
            if(!u){stats.invalid++;continue;}
            if(!exceptions.has(u))exceptions.set(u,[]);
            exceptions.get(u).push(c);
          }else masters.push(c);
        }catch{stats.invalid++;}
      }
      const cutoff=next(to),processed=new Set();
      for(const c of masters){
        if(stats.capped)break;
        try{
          const event=new ICAL.Event(c,{exceptions:[]});
          const uid=event.uid||String(event.summary||'')+'|'+String(event.startDate);
          const omit=new Set();
          const patches=exceptions.get(uid)||[];
          processed.add(uid);
          if(patches.some(p=>p.getFirstProperty('recurrence-id')?.getParameter('range'))){stats.invalid++;continue;}
          for(const ex of patches){
            const item=new ICAL.Event(ex,{exceptions:[]});
            const anchor=item.recurrenceId.toString();
            const status=String(ex.getFirstPropertyValue('status')).toUpperCase();
            if(status==='CANCELLED'){omit.add(anchor);omit.add(item.recurrenceId.convertToZone(ICAL.Timezone.utcTimezone).toString());}
            else if(item.startDate&&item.endDate){event.relateException(item);append(item,item.startDate,item.endDate,uid+'|'+anchor);}
          }
          if(!event.startDate){stats.invalid++;continue;}
          if(!event.isRecurring()){append(event,event.startDate,event.endDate,uid);continue;}
          if(String(c.getFirstPropertyValue('status')).toUpperCase()==='CANCELLED'||
             String(c.getFirstPropertyValue('transp')).toUpperCase()==='TRANSPARENT'){stats.skipped++;continue;}
          const iterator=event.iterator();
          let occurrence;
          while(!stats.capped&&(occurrence=iterator.next())){
            if(++steps>MAX_STEPS){stats.capped=true;break;}
            if(wall(occurrence,false).day>cutoff)break;
            const key=occurrence.toString();
            if(omit.has(key)||omit.has(occurrence.convertToZone(ICAL.Timezone.utcTimezone).toString()))continue;
            const detail=event.getOccurrenceDetails(occurrence);
            const anchor=detail.item.recurrenceId?.toString()||key;
            // Direct exceptions were already added, including ones moved in from outside the period.
            if(detail.item!==event&&detail.item.recurrenceId)continue;
            append(detail.item,detail.startDate,detail.endDate,uid+'|'+anchor);
          }
        }catch{stats.invalid++;}
      }
      for(const [uid,items] of exceptions)if(!processed.has(uid)&&!stats.capped)for(const c of items){
        try{const item=new ICAL.Event(c,{exceptions:[]});append(item,item.startDate,item.endDate,uid+'|'+item.recurrenceId.toString());}
        catch{stats.invalid++;}
      }
    }finally{ICAL.TimezoneService.reset();}
    rows.sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start||a.end-b.end||a.title.localeCompare(b.title));
    return {rows,stats};
  }
  const api={parse,MAX_BYTES};
  if(typeof module!=='undefined')module.exports=api;
  root.CalendarICS=api;
})(globalThis);
