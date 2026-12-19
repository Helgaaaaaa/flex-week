/* Movable day bricks. Visual movement is provisional until the day form is saved. */
(function(root){
  'use strict';
  const names={windows:'Работа',rest:'Отдых',reserve:'Резерв'};
  const kinds=Object.keys(names);
  const position=new WeakMap();
  const START=72, WIDTH=342, END=1440, GRID=15;
  const x=m=>START+m/END*WIDTH;
  const time=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  const label=b=>time(b.a)+'–'+time(b.b);
  const key=(kind,i)=>kind+':'+i;
  const valid=b=>b&&Number.isInteger(b.a)&&Number.isInteger(b.b)&&b.a>=0&&b.a<b.b&&b.b<=END;
  const clampStart=(a,duration)=>Math.max(0,Math.min(END-duration,Math.round(a/GRID)*GRID));
  function shiftBlock(b,delta){
    const len=b.b-b.a,a=clampStart(b.a+delta,len);
    return {a,b:a+len,i:b.i};
  }
  function collides(block,lane){return lane.some(other=>other.i!==block.i&&other.a<block.b&&block.a<other.b);}
  function svg(tag,attrs={}){
    const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e;
  }
  function node(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;}
  function render(host,{blocks,locked=false,onMove=()=>false}){
    if(!host)return;
    const lane=Object.fromEntries(kinds.map(kind=>[kind,(blocks[kind]??[]).filter(valid).map(b=>({...b}))]));
    const all=kinds.flatMap(kind=>lane[kind].map(b=>({kind,...b})));
    const ids=new Map(all.map(b=>[key(b.kind,b.i),b]));
    let active=position.get(host);
    if(!ids.has(active))active=ids.keys().next().value;
    let drag=null;
    const shell=node('div','bm'+(locked?' bm-locked':''));
    const chart=svg('svg',{viewBox:'0 0 425 126',class:'bm-chart',role:'group','aria-label':'Подвижная шкала суток: работа, отдых и резерв'});
    // Static tracks and tick marks are independent of pointer movement.
    const ticks=[0,360,720,1080,1440];
    for(const t of ticks){
      const px=x(t);chart.append(svg('line',{x1:px,y1:18,x2:px,y2:119,class:'bm-grid'}));
      const tick=svg('text',{x:px,y:12,class:'bm-clock','text-anchor':t===0?'start':t===1440?'end':'middle'});
      tick.textContent=time(t);chart.append(tick);
    }
    const refs=new Map();
    const gridByKind={};
    for(const [row,kind] of kinds.entries()){
      const y=25+row*34;
      const title=svg('text',{x:3,y:y+15,class:'bm-kind'});title.textContent=names[kind];
      const rail=svg('rect',{x:START,y,width:WIDTH,height:23,rx:9,class:'bm-rail'});
      gridByKind[kind]=rail;chart.append(rail,title);
      for(const block of all.filter(b=>b.kind===kind)){
        const id=key(kind,block.i);
        const g=svg('g',{class:'bm-brick bm-'+kind,role:'button',tabindex:locked?-1:0,'aria-disabled':locked?'true':'false','aria-pressed':'false'});
        g.dataset.bmKey=id;
        const hit=svg('rect',{y:y-4,height:31,rx:9,class:'bm-hit'});
        const body=svg('rect',{y:y+1,height:21,rx:7,class:'bm-block'});
        const grip=svg('line',{y1:y+11,y2:y+11,class:'bm-grip'});
        const hint=svg('title');
        g.append(hit,body,grip,hint);chart.append(g);refs.set(id,{g,body,hit,grip,hint,y});
      }
    }
    const feedback=node('p','bm-help',locked?'В этом дне время нельзя менять.':'Потяни блок или выбери его и сдвинь на 15 минут.');
    const live=node('p','bm-live');live.setAttribute('role','status');
    const select=node('select','bm-select');select.setAttribute('aria-label','Выбрать блок на шкале');
    for(const [id,b] of ids){const option=node('option','');option.value=id;select.append(option);}
    const edit=node('div','bm-edit'),buttons=node('div','bm-buttons');
    const earlier=node('button','bm-step','−15 мин'),later=node('button','bm-step','+15 мин');
    earlier.type=later.type='button';
    earlier.setAttribute('aria-label','Сдвинуть выбранный блок на 15 минут раньше');
    later.setAttribute('aria-label','Сдвинуть выбранный блок на 15 минут позже');
    buttons.append(earlier,later);edit.append(select,buttons);
    const preview=node('div','bm-preview');preview.hidden=true;
    const pName=node('span',''),start=node('b',''),dash=node('span','','—'),end=node('b','');
    preview.append(pName,start,dash,end);
    const empty=node('p','bm-help','Добавь первый блок ниже.');
    empty.hidden=ids.size>0;
    edit.hidden=!ids.size;
    shell.append(chart,preview,feedback,edit,empty,live);host.replaceChildren(shell);

    function paint(id,v,moving=false,invalid=false){
      const r=refs.get(id),startX=x(v.a),length=x(v.b)-startX;
      const hitWidth=Math.max(length,18), center=startX+length/2;
      r.hit.setAttribute('x',Math.max(START,Math.min(START+WIDTH-hitWidth,center-hitWidth/2)));
      r.hit.setAttribute('width',hitWidth);r.body.setAttribute('x',startX);r.body.setAttribute('width',Math.max(length,1));
      r.body.setAttribute('y',r.y+(moving?-1:1));
      r.grip.setAttribute('x1',center-3);r.grip.setAttribute('x2',center+3);
      r.grip.setAttribute('visibility',length>=13?'visible':'hidden');
      r.grip.setAttribute('y1',r.y+(moving?9:11));r.grip.setAttribute('y2',r.y+(moving?9:11));
      r.g.classList.toggle('bm-moving',moving);r.g.classList.toggle('bm-invalid',invalid);
      const title=names[ids.get(id).kind]+', '+label(v);
      r.g.setAttribute('aria-label',title);r.hint.textContent=title;
    }
    function show(id,v,invalid=false){
      const source=ids.get(id);
      pName.textContent=names[source.kind];start.textContent=time(v.a);end.textContent=time(v.b);
      preview.hidden=false;preview.classList.toggle('bm-invalid',invalid);
    }
    function updateControls(){
      for(const option of select.options){const b=ids.get(option.value);option.textContent=names[b.kind]+' · '+label(b);}
      if(active)select.value=active;
      select.disabled=locked;earlier.disabled=later.disabled=locked||!active;
      for(const [id,r] of refs)r.g.setAttribute('aria-pressed',String(id===active));
    }
    function pick(id,announce=true){
      if(!ids.has(id))return;
      active=id;position.set(host,id);updateControls();
      if(announce)show(id,ids.get(id));
    }
    function rejected(id,message){
      const b=ids.get(id);paint(id,b);show(id,b,true);live.textContent=message;
    }
    function collision(id,v){const b=ids.get(id);return collides(v,lane[b.kind]);}
    function commit(id,proposed){
      const b=ids.get(id);
      if(proposed.a===b.a)return false;
      if(collision(id,proposed)){
        rejected(id,'Здесь уже есть блок того же типа. Время не изменено.');
        return false;
      }
      if(onMove(b.kind,b.i,proposed.a,proposed.b)!==true){
        rejected(id,'Блок нельзя поставить сюда. Время не изменено.');
        return false;
      }
      const original=lane[b.kind].find(other=>other.i===b.i);
      Object.assign(b,proposed);Object.assign(original,proposed);
      paint(id,b);pick(id);live.textContent=names[b.kind]+': '+label(b)+'. Сохрани условия дня, чтобы применить.';
      return true;
    }
    function nudge(delta){
      if(locked||!active)return;
      const b=ids.get(active);
      const a=Math.max(0,Math.min(END-(b.b-b.a),b.a+delta));const proposed={a,b:a+b.b-b.a,i:b.i};
      if(proposed.a===b.a){show(active,b);live.textContent='Достигнута граница суток.';return;}
      commit(active,proposed);
    }
    select.onchange=()=>pick(select.value);
    earlier.onclick=()=>nudge(-GRID);later.onclick=()=>nudge(GRID);
    for(const [id,r] of refs){
      paint(id,ids.get(id));if(locked)continue;
      r.g.onkeydown=e=>{
        if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
          e.preventDefault();pick(id,false);nudge(e.key==='ArrowLeft'?-GRID:GRID);
        }else if(e.key===' '||e.key==='Enter'){e.preventDefault();pick(id);}
      };
      r.g.onpointerdown=e=>{
        if(e.button!==0||!e.isPrimary||drag)return;
        const b=ids.get(id),pixels=gridByKind[b.kind].getBoundingClientRect().width;
        if(!pixels)return;
        e.preventDefault();pick(id);live.textContent='';
        drag={id,pointerId:e.pointerId,x:e.clientX,ratio:END/pixels,original:{...b},last:{...b},moved:false};
        r.g.setPointerCapture(e.pointerId);
        r.g.focus({preventScroll:true});
      };
      r.g.onpointermove=e=>{
        if(drag?.id!==id||drag.pointerId!==e.pointerId)return;
        const dx=e.clientX-drag.x;
        if(!drag.moved&&Math.abs(dx)<4)return;
        drag.moved=true;
        drag.last=shiftBlock(drag.original,dx*drag.ratio);
        const invalid=collision(id,drag.last);
        paint(id,drag.last,true,invalid);show(id,drag.last,invalid);
      };
      function finish(e,cancel){
        if(drag?.id!==id||drag.pointerId!==e.pointerId)return;
        const last=drag;drag=null;
        if(r.g.hasPointerCapture(e.pointerId))r.g.releasePointerCapture(e.pointerId);
        if(cancel||!last.moved||last.last.a===last.original.a){
          const b=ids.get(id);paint(id,b);show(id,b);
          if(cancel)live.textContent='Перенос отменён.';
        }else commit(id,last.last);
      }
      r.g.onpointerup=e=>{if(drag?.moved)r.g.onpointermove(e);finish(e,false);};
      r.g.onpointercancel=e=>finish(e,true);
      r.g.onlostpointercapture=e=>finish(e,true);
    }
    updateControls();if(active)show(active,ids.get(active));
  }
  const api={render,shiftBlock,collides};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.BrickMotion=api;
})(globalThis);

