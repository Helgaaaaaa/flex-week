(function install(root) {
  'use strict';
  const resources = [
    {id: 'cognitive', name: 'Умственный ресурс', hint: 'Концентрация и внимание', symbol: 'cognitive'},
    {id: 'physical', name: 'Физический ресурс', hint: 'Силы на активность', symbol: 'physical'}
  ];
  const svgNS = 'http://www.w3.org/2000/svg';
  let rendererCount = 0;
  function valueOf(raw) {
    if (raw === '' || raw == null || !Number.isFinite(Number(raw)) || Number(raw) < 0) return null;
    return Number(raw);
  }
  function scaleMax(min, raw) {
    const floor = valueOf(min) ?? 0;
    const value = valueOf(raw) ?? 0;
    return Math.max(100, Math.ceil((floor * 1.8) / 10) * 10, Math.ceil(value / 10) * 10);
  }
  function quality(value, min, max) {
    if (value === null) return {name:'Без оценки', tone:'unknown'};
    if (value < min) return {name:'Ниже минимума', tone:'under'};
    if (value === min) return {name:'На минимуме', tone:'low'};
    const available = (value-min)/Math.max(1,max-min);
    if (available < .24) return {name:'Небольшой запас', tone:'low'};
    if (available < .64) return {name:'Умеренный запас', tone:'steady'};
    return {name:'Хороший запас', tone:'high'};
  }
  function node(tag, name, content) {
    const el = document.createElement(tag);
    if (name) el.className = name;
    if (content !== undefined) el.textContent = content;
    return el;
  }
  function vector(tag, attrs={}) {
    const el = document.createElementNS(svgNS,tag);
    for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
    return el;
  }
  function icon(key) {
    const glyph = vector('svg',{viewBox:'0 0 24 24','aria-hidden':'true'});
    const d = key==='cognitive'
      ?'M12 3.5a3 3 0 0 0-5.3 2 3.7 3.7 0 0 0-2 6.4 4 4 0 0 0 2.4 6.7 2.6 2.6 0 0 0 4.9 1.2m0-16.3a3 3 0 0 1 5.3 2 3.7 3.7 0 0 1 2 6.4 4 4 0 0 1-2.4 6.7 2.6 2.6 0 0 1-4.9 1.2m0-16.3v16.3m-7.3-7.9c1.7-.5 3.2 0 3.9 1.2m10.7-1.2c-1.7-.5-3.2 0-3.9 1.2'
      :'m13.4 2.9-8 10.4h6l-.8 7.8 8-10.4h-6l.8-7.8z';
    glyph.append(vector('path',{d}));
    return glyph;
  }
  function render(resourceBox, adapter) {
    if (!resourceBox||!adapter) return;
    resourceBox.replaceChildren(
      node('h3','','Запас сил'),
      node('p','fc-muted em-description','Проведи по шкале, чтобы оценить состояние на этот день. Оценку можно оставить неизвестной.')
    );
    const run=++rendererCount;
    for (const r of resources) {
      const current=valueOf(adapter.read(r.id));
      const min=valueOf(adapter.getMin(r.id))??0;
      const max=scaleMax(min,current);
      let value=current;
      let last=current;
      const card=node('div','em-card');
      const heading=node('div','em-head');
      const glyph=node('span','em-icon'); glyph.append(icon(r.symbol));
      const stack=node('div','em-titles');
      const name=node('strong','em-name',r.name);
      name.id='em-label-'+run+'-'+r.id;
      stack.append(name,node('small','em-hint',r.hint));
      const status=node('span','em-status');status.setAttribute('aria-live','polite');
      heading.append(glyph,stack,status);
      const rail=node('div','em-rail');
      const picture=vector('svg',{viewBox:'0 0 1000 18',preserveAspectRatio:'none','aria-hidden':'true',class:'em-track'});
      const gid='em-gradient-'+run+'-'+r.id;
      const defs=vector('defs');
      const gradient=vector('linearGradient',{id:gid,x1:'0%',x2:'100%',y1:'0%',y2:'0%'});
      gradient.append(vector('stop',{offset:'0%',class:'em-stop-start'}),vector('stop',{offset:'100%',class:'em-stop-end'}));
      defs.append(gradient);
      const clipId='em-clip-'+run+'-'+r.id;
      const clip=vector('clipPath',{id:clipId});
      clip.append(vector('rect',{x:0,y:0,width:1000,height:18,rx:9}));defs.append(clip);
      const fill=vector('rect',{x:0,y:0,width:0,height:18,fill:'url(#'+gid+')','clip-path':'url(#'+clipId+')',class:'em-value-fill'});
      const threshold=vector('line',{x1:min/max*1000,x2:min/max*1000,y1:1,y2:17,class:'em-threshold'});
      picture.append(defs,vector('rect',{x:0,y:0,width:1000,height:18,rx:9,class:'em-base'}),fill,threshold);
      const slider=node('input','em-range');
      slider.type='range';slider.min='0';slider.max=String(max);slider.step='any';
      slider.setAttribute('aria-labelledby',name.id);slider.disabled=!!adapter.locked;
      rail.append(picture,slider);
      const foot=node('div','em-foot');
      const reading=node('small','em-reading');
      const remove=node('button','em-unknown');remove.type='button';remove.disabled=!!adapter.locked;
      foot.append(reading,remove);
      card.append(heading,rail,foot);resourceBox.append(card);
      function show(syncInput) {
        const q=quality(value,min,max);
        card.dataset.tone=q.tone;
        if(status.textContent!==q.name)status.textContent=q.name;
        const text=value===null?'Не указано':Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(value)+' ед.';
        reading.textContent=min>0?'Минимум '+Intl.NumberFormat('ru-RU').format(min)+' ед. · '+text:text;
        const sliderNumber = value??(last??min);
        if(syncInput)slider.value=String(sliderNumber);
        slider.setAttribute('aria-valuetext',value===null?'Без оценки; перемести ползунок, чтобы задать значение':q.name+', '+text);
        fill.setAttribute('width',String(value===null?0:Math.min(1000,value/max*1000)));
        remove.textContent=value===null?(last===null?'Задать ориентир':'Вернуть оценку'):'Не указывать';
      }
      slider.addEventListener('input',()=>{
        value=Math.round(Number(slider.value));last=value;
        adapter.write(r.id,String(value));
        show(true);
      });
      remove.addEventListener('click',()=>{
        value=value===null?(last??Math.min(max,Math.max(0,Math.ceil(min+(max-min)*.45)))):null;
        if(value!==null)last=value;
        adapter.write(r.id,value===null?'':String(value));
        show(true);
      });
      show(true);
    }
  }
  const api={render,valueOf,scaleMax,quality};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.EnergyMotion=api;
})(globalThis);
