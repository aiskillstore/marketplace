import {
  Download,Box,ScanLine,FileText,LockKeyhole,CircleHelp,Orbit,ChevronDown,ChevronRight,
  ChevronLeft,Mouse,Maximize,Minimize,Sun,Contrast,ScanSearch,Layers,ArrowUpRight,X,Plus,
  Minus,RotateCcw,Tags,Expand,Eye,EyeOff,Target,Focus,Info
} from 'lucide';
import {createScene,accents} from './scene.js';
import {slices,ratio} from './slices.js';

const icons={Download,Box,ScanLine,FileText,LockKeyhole,CircleHelp,Orbit,ChevronDown,
  ChevronRight,ChevronLeft,Mouse,Maximize,Minimize,Sun,Contrast,ScanSearch,Layers,
  ArrowUpRight,X,Plus,Minus,RotateCcw,Tags,Expand,Eye,EyeOff,Target,Focus,Info};
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k].map(([tag,attr])=>`<${tag} ${Object.entries(attr).map(([k,v])=>k+'="'+v+'"').join(' ')}/>`).join('')}</svg>`;
const tool=(key,ico,label,attrs='')=>`<button class="icon" data-tool="${key}" title="${label}" aria-label="${label}" ${attrs}>${icon(ico)}</button>`;
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const label=(sel,str)=>{
  $(sel).title=str;
  $(sel).setAttribute('aria-label',str);
};
const pad=n=>String(n).padStart(2,'0');
const data=JSON.parse($('#data').textContent);
const {series,title,lang}=data;
const keys=Object.keys(series).map(Number);
const parts=Object.values(data.objects||{}), stack=!parts.length;
const palette=['#ff9179','#ffc25a','#5edfff','#bcabf8','#80e4bb'];
const notes=(data.notes||[]).map((n,i)=>({...n,color:palette[i%palette.length]}));
const t=(en,ru)=>lang==='ru'?ru:en;
const middle=k=>Math.ceil(series[k].count/2);
const state={
  mode:'model',panel:notes.length?'notes':'series',active:0,part:-1,hidden:new Set(),
  seq:notes[0]?.series||keys[0],num:notes[0]?.frame||middle(keys[0]),marks:true
};
const seriesName=k=>[series[k].plane,series[k].name].filter(Boolean).join(' · ');
const frameName=(k,i)=>t(`Series ${k} · Slice ${i}`,`Серия ${k} · Срез ${i}`);
const details=s=>[
  s.cols+' × '+s.rows,
  s.thick&&t(`${s.thick} mm thick`,`Толщина ${s.thick} мм`),
  s.step&&t(`${s.step} mm step`,`Шаг ${s.step} мм`)
].filter(Boolean).join(' · ');
const countLabel=n=>t(n===1?'1 slice':n+' slices','Срезов '+n);
const stats=t(keys.length+' series','Серий '+keys.length)+' · '+countLabel(keys.reduce((a,k)=>a+series[k].count,0));
const warning=t('Not medical advice. Accuracy is not guaranteed. Consult a radiologist.',
                'Не медицинская консультация. Точность не гарантируется. Обратитесь к рентгенологу.');
const limits=stack?
  t('The stack shows up to eight slices in series order. Spacing is illustrative. Open MRI slices to see every image.',
    'В стопке до восьми срезов в порядке серии. Расстояния условны. Все кадры доступны в разделе «Срезы МРТ».'):
  t('The supplied surfaces are illustrative. Select a label to isolate a layer. Review the actual slices separately.',
    'Поверхности модели показаны для наглядности. Выберите метку, чтобы выделить слой. Сверяйтесь со срезами МРТ.');
const about=t('About Forma','О просмотрщике'), reportLabel=t('Study summary','Обзор исследования');
const modelLabel=stack?t('3D stack','3D-стопка'):t('3D model','3D-модель');
const scanLabel=t('MRI slices','Срезы МРТ');
const seriesLabel=t('Series','Серии'),notesLabel=t('Notes','Заметки'),layersLabel=t('Layers','Слои');
const views=[[t('Overview','Обзор'),stack?-.73:-.68],[t('Front','Спереди'),0],[t('Side','Сбоку'),Math.PI/2],[t('Back','Сзади'),Math.PI]];
const zoom=tool('minus','Minus',t('Zoom out','Отдалить'))+tool('plus','Plus',t('Zoom in','Приблизить'))+'<hr>';
const resetTool=tool('reset','RotateCcw',t('Reset view','Исходный вид'));

document.documentElement.lang=lang;
document.title='Forma · '+title;
all('[data-i]').forEach(n=>n.outerHTML=icon(n.dataset.i));
$('nav').innerHTML=`<button data-mode="model">${icon('Box')}${modelLabel}</button>
  <button data-mode="scan">${icon('ScanLine')}${scanLabel}</button>
  <button data-mode="text">${icon('FileText')}${t('Summary','Обзор')}</button>`;
$('#brandSub').textContent=t('MRI','МРТ');
$('#local').textContent=t('Offline','Локально');
$('#pdf b').textContent=t('Download','Скачать');
$('#alert span').textContent=warning;
$('#category').textContent=stack?t('Exploded view','Условное расстояние'):t('Anatomy atlas','Атлас анатомии');
$('.heading h1').textContent=title;
$('.heading h1').title=title;
$('#stats').textContent=stats;
$('.hint span').textContent=t('Drag to rotate  ·  Scroll to zoom','Тяните для вращения  ·  Колесо для масштаба');
$('#angle span').textContent=views[0][0];
$('#views').innerHTML=views.map(([name],i)=>`<button data-angle="${i}">${name}</button>`).join('');
$('#stageControls').innerHTML=zoom+resetTool+(stack?
  `<hr><input id="depth" type="range" min="1" value="1" aria-label="${t('Slice in stack','Срез в стопке')}"><strong id="depthNumber"></strong>`:
  tool('labels','Tags',t('Labels','Подписи'),'id="labelsBtn" aria-pressed="true"')+tool('layers','Layers',layersLabel));
$('#scanTools').innerHTML=zoom+resetTool+(notes.some(n=>Number.isFinite(n.x))?
  tool('marks','Target',t('Markers','Метки'),'id="marksBtn" aria-pressed="true"'):'');
$('.scanbar h2').textContent=scanLabel;
$('.scanbar p').textContent=title;
$('#brightness').textContent=t('Brightness','Яркость');
$('#contrastLabel').textContent=t('Contrast','Контраст');
for(const k of keys)$('#sequence').add(new Option(k+' · '+seriesName(k),String(k)));
$('#readmore span').textContent=reportLabel;
$('.dlgtitle h2').textContent=about;
$('#guide').innerHTML=`<p>${warning}</p>
  <p>${t('The images and PDF are embedded in this file. Keep private studies confidential.',
    'Изображения и PDF встроены в файл. Храните личные исследования в защищённом месте.')}</p>
  <h3>${modelLabel}</h3><p>${limits}</p>
  <p>${t('Drag or use arrow keys to rotate. Use the wheel or pinch to zoom. Home resets the view.',
    'Тяните мышью или используйте стрелки для вращения. Меняйте масштаб колесом или двумя пальцами. Home сбрасывает вид.')}</p>
  <h3>${scanLabel}</h3>
  <p>${t('Use the slider, arrow keys or wheel to browse. Swipe horizontally on a touch screen. Drag a zoomed image to pan.',
    'Листайте срезы ползунком, стрелками или колесом. На телефоне проведите пальцем вбок. Увеличенный снимок можно перемещать.')}</p>`;
$('#about summary').textContent=t('Libraries and licenses','Библиотеки и лицензии');
$('#credits').textContent=$('#licenses').textContent;
label('#help',about);
label('#close',t('Close','Закрыть'));
label('#pdf',t('Download PDF','Скачать PDF'));
label('#angle',t('Choose view','Выбрать ракурс'));
label('#frame',t('Slice','Срез'));
label('#back',t('Previous slice','Предыдущий срез'));
label('#next',t('Next slice','Следующий срез'));
label('#sequence',seriesLabel);
$('#scene').setAttribute('aria-label',t('3D view. Rotate with arrows. Home resets.','3D-вид. Стрелки вращают, Home сбрасывает вид.'));
$('#viewport').setAttribute('aria-label',t('MRI slice. Scroll or use the arrow keys.','Срез МРТ. Листайте колёсиком или стрелками.'));
$('#help').onclick=()=>$('#about').showModal();
$('#close').onclick=()=>$('#about').close();

const scan=slices({series,state,t,notes,details,frameChanged});
const scene=createScene({parts,series,state,t,pick,onFrame:frameChanged,drawSlice:scan.drawSlice,ratio});
if(!scene){
  $('[data-mode=model]').hidden=true;
  document.body.classList.add('nowebgl');
}

function toggleFull(full){
  $('#viewer').classList.toggle('full',full);
  $('#expand').innerHTML=icon(full?'Minimize':'Maximize');
  label('#expand',full?t('Collapse','Свернуть'):t('Expand','Развернуть'));
}
function toggleViews(show){
  $('#views').hidden=!show;
  $('#angle').setAttribute('aria-expanded',show);
}
$('#angle').onclick=()=>toggleViews($('#views').hidden);
$('#expand').onclick=()=>toggleFull(!$('#viewer').classList.contains('full'));
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){toggleViews(false);toggleFull(false)}
});

function mode(m){
  state.mode=m;
  toggleFull(false);
  all('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===m));
  $('#viewer').hidden=m==='text';$('#stage').hidden=m!=='model';$('#scans').hidden=m!=='scan';
  $('#report').hidden=m!=='text';
  if(m==='text'){
    if(!$('#report').childElementCount)renderReport();
    $('#report').scrollTop=0;
  }else{
    if(m==='scan'){
      if(state.panel==='layers')state.panel=notes.length?'notes':'series';
      scan.scan();
    }else{
      if(!stack&&notes.length&&state.panel==='series')state.panel='notes';
      scene.resize();
      scene.update();
      syncDepth();
    }
    renderPanel();
  }
  window.scrollTo(0,0);
}

function syncDepth(){
  if(!stack)return;
  $('#depth').max=series[state.seq].count;
  $('#depth').disabled=series[state.seq].count===1;
  $('#depth').value=state.num;
  $('#depthNumber').textContent=state.num+' / '+series[state.seq].count;
}
if(stack)$('#depth').oninput=e=>frameChanged(+e.target.value);
function frameChanged(i){
  const n=Math.max(1,Math.min(series[state.seq].count,i));
  if(n===state.num)return;
  state.num=n;
  if(state.mode==='scan')scan.scan();
  else{syncDepth();scene.update()}
  if(state.panel==='series'&&state.mode==='model')renderPanel();
  else syncLinks();
}

function setFrame(k,i){
  state.seq=k;state.num=i;
  scan.reset();
}
function selectSeries(k){
  const before=series[state.seq].count;
  const n=before===1?middle(k):Math.round((state.num-1)/(before-1)*(series[k].count-1))+1;
  setFrame(k,n);
  state.panel='series';
  if(state.mode==='scan')scan.scan();
  else if(stack){syncDepth();scene.update()}
  renderPanel();
}
$('#sequence').onchange=e=>selectSeries(+e.target.value);

function selectNote(i){
  const n=notes[i];
  state.panel='notes';state.active=i;
  state.marks=true;
  $('#marksBtn')?.setAttribute('aria-pressed',true);
  setFrame(n.series,n.frame);
  if(state.mode==='scan')scan.scan();
  else if(stack){syncDepth();scene.update()}
  renderPanel();
}
function pick(i){
  state.panel='layers';
  state.part=i;
  state.hidden.delete(i);
  if($('#viewer').classList.contains('full'))toggleFull(false);
  scene.update();
  const [x,,z]=parts[i].point||[0,0,1];
  scene.angle(Math.atan2(x,z),t('Detail','Детали'),.11,1.08);
  renderPanel();
  $('.structure.current')?.scrollIntoView({block:'nearest'});
}
function panel(p){
  state.panel=p;
  if(state.mode==='model')scene.update();
  renderPanel();
  $('.panelScroll').scrollTop=0;
}
function syncLinks(){
  all('[data-jump]').forEach(b=>b.classList.toggle('cur',b.dataset.jump===state.seq+','+state.num));
}

function renderPanel(){
  const {panel:p,mode:m,seq,num,part,hidden}=state;
  const tabs=[];
  if(notes.length)tabs.push(['notes','ScanSearch',notesLabel]);
  if(m==='scan'||stack||!notes.length)tabs.push(['series','ScanLine',seriesLabel]);
  if(m==='model'&&!stack)tabs.push(['layers','Layers',layersLabel]);
  $('#switch').hidden=tabs.length<2;
  $('#switch').innerHTML=tabs.map(([id,glyph,text])=>
    `<button data-panel="${id}" aria-pressed="${p===id}">${icon(glyph)}${text}</button>`).join('');
  const info=message=>`<div class="disclaimer">${icon('Info')}<span>${message}</span></div>`;
  if(p==='layers'){
    $('#panel').innerHTML=`<div class="partBlurb"><strong>${esc(parts[part]?.title||layersLabel)}</strong><p>${limits}</p></div>
      ${parts.map(({title,kind},i)=>`<div class="structure ${part===i?'current':''} ${hidden.has(i)?'invisible':''}">
        <button data-pick="${i}"><b style="background:${accents[kind]}"></b>${esc(title)}</button>
        <button class="icon" aria-label="${hidden.has(i)?t('Show','Показать'):t('Hide','Скрыть')} · ${esc(title)}" data-hide="${i}" ${!hidden.has(i)&&hidden.size===parts.length-1?'disabled':''}>${icon(hidden.has(i)?'EyeOff':'Eye')}</button>
      </div>`).join('')}
      <button id="showAll">${t('Show all layers','Показать все слои')}</button>`;
    return;
  }
  const isNote=p==='notes';
  const records=isNote?notes:keys.map(k=>({
    series:k,frame:seq===k?num:middle(k),color:accents[(k-1)%accents.length],
    title:seriesName(k),text:details(series[k])
  }));
  const current=isNote?state.active:keys.indexOf(seq);
  $('#panel').innerHTML=`<div class="summaryTitle">
    ${isNote?t('Slice notes','Заметки к срезам'):t('MRI series','Серии МРТ')}
    <span class="tally">${pad(records.length)}</span>
  </div>
  <div class="cards">${records.map(({series:k,frame:i,title,text,color},j)=>{
    const open=j===current;
    const sub=isNote?frameName(k,i):countLabel(series[k].count);
    return `<section style="--c:${color}" class="card ${open?'activeCard':''}">
      <button class="noteHead" data-choose="${j}" aria-pressed="${open}">
        <span class="index">${pad(isNote?j+1:k)}</span><span>${esc(title)}<small>${sub}</small></span>${icon(open?'Focus':'ChevronRight')}
      </button>
      ${open?`<div class="detail">
        <p>${esc(text)}</p>
        ${m==='model'?`<button class="preview" title="${t('Open slice','Открыть срез')}" data-jump="${k},${i}">
          <canvas id="mini"></canvas>
          <span class="scanTag">${icon('ScanLine')}${frameName(k,i)}</span>
          <span class="maximize">${icon('Expand')}</span>
        </button>
        <div class="detailBar"><button class="openScan" data-jump="${k},${i}">${t('Open slice','Открыть срез')} ${icon('ArrowUpRight')}</button></div>`:
        `<div class="links">
          ${isNote?`<button data-jump="${k},${i}">${icon('Target')}${frameName(k,i)}</button>`:''}
          ${scene?`<button id="return3d">${icon('Box')}${modelLabel}</button>`:''}
        </div>`}
      </div>`:''}
    </section>`;
  }).join('')}</div>
  ${m==='model'?info(limits):!scene?info(t('WebGL 2 is unavailable. The 3D view is disabled.','WebGL 2 недоступен. 3D-вид отключён.')):''}`;
  if(m==='model'){
    const n=records[current];
    scan.drawSlice($('#mini'),n.series,n.frame,isNote?[n]:[]);
    $('#mini').style.setProperty('--fy',(n.y!=null?100*n.y/series[n.series].rows:50)+'%');
  }
  syncLinks();
}

function renderReport(){
  const cards=[];
  function group(items,name){
    if(!items.length)return '';
    return `<h2>${name}</h2>${items.map(({series:k,frame:i,title,text},j)=>{
      const idx=cards.length;
      cards.push(items[j]);
      return `<section class="finding">
        <button class="reportscan" data-open="${idx}" aria-label="${frameName(k,i)}">
          <canvas id="r${idx}"></canvas><span>${frameName(k,i)}</span>
        </button>
        <div><h3>${esc(title)}</h3><p>${esc(text)}</p>
          <button class="openScan" data-open="${idx}">${t('Open slice','Открыть срез')} ${icon('ArrowUpRight')}</button>
        </div>
      </section>`;
    }).join('')}`;
  }
  $('#report').innerHTML=`<div class="paper">
    <div class="eyebrow"><span class="spot"></span>Forma · ${reportLabel}</div>
    <h1>${esc(title)}</h1><p class="subtitle">${stats}</p>
    <div class="caution">${warning}</div><p>${limits}</p>
    ${group(notes,notesLabel)}
    ${group(keys.map(k=>({series:k,frame:middle(k),title:t('Series','Серия')+' '+k+' · '+seriesName(k),
      text:countLabel(series[k].count)+' · '+details(series[k])})),seriesLabel)}
  </div>`;
  all('[data-open]').forEach(b=>b.onclick=()=>{
    const idx=+b.dataset.open,n=cards[idx];
    if(idx<notes.length){
      state.panel='notes';state.active=idx;state.marks=true;
      $('#marksBtn')?.setAttribute('aria-pressed',true);
    }else state.panel='series';
    setFrame(n.series,n.frame);
    mode('scan');
  });
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting)continue;
      const canvas=entry.target;
      observer.unobserve(canvas);
      const n=cards[Number(canvas.id.slice(1))];
      scan.drawSlice(canvas,n.series,n.frame,[n]);
    }
  },{root:$('#report'),rootMargin:'500px'});
  cards.forEach((n,j)=>{
    const canvas=$('#r'+j);
    canvas.style.aspectRatio=String(ratio(series[n.series]));
    observer.observe(canvas);
  });
}

document.addEventListener('click',ev=>{
  if(!ev.target.closest('#angle'))toggleViews(false);
  const btn=ev.target.closest('button');
  if(!btn)return;
  const d=btn.dataset;
  if(d.mode)mode(d.mode);
  if(btn.id==='return3d')mode('model');
  if(d.panel)panel(d.panel);
  if(d.angle!=null){
    const [name,a]=views[+d.angle];
    scene.angle(a,name,+d.angle===0?undefined:0);
  }
  if(d.choose!=null){
    if(state.panel==='notes')selectNote(+d.choose);
    else selectSeries(keys[+d.choose]);
    if(window.innerWidth<=860&&state.mode==='model')window.scrollTo(0,0);
    else $('.activeCard')?.scrollIntoView({block:'nearest'});
  }
  if(d.jump){
    setFrame(...d.jump.split(',').map(Number));
    if(state.panel==='notes'){
      state.marks=true;
      $('#marksBtn')?.setAttribute('aria-pressed',true);
    }
    mode('scan');
  }
  if(d.pick!=null)pick(+d.pick);
  if(d.hide!=null){
    const i=+d.hide;
    if(state.hidden.has(i))state.hidden.delete(i);
    else if(state.hidden.size<parts.length-1)state.hidden.add(i);
    if(state.hidden.has(state.part))state.part=-1;
    scene.update();
    renderPanel();
  }
  if(btn.id==='showAll'){
    state.hidden.clear();state.part=-1;
    scene.action('reset');scene.update();renderPanel();
  }
  if(d.tool){
    if(state.mode==='scan')scan.action(d.tool);
    else if(d.tool==='layers'){toggleFull(false);panel('layers')}
    else scene.action(d.tool);
  }
});
$('#readmore').onclick=()=>mode('text');
$('#pdf').hidden=!$('#documentPDF').textContent;
$('#pdf').onclick=()=>{
  const link=document.createElement('a');
  const bytes=Uint8Array.from(atob($('#documentPDF').textContent),s=>s.charCodeAt(0));
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  link.href=url;link.download='Forma-MRI.pdf';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
};
new ResizeObserver(()=>{
  document.body.style.setProperty('--top-height',$('#top').offsetHeight+'px');
}).observe($('#top'));
mode(scene?'model':'scan');
document.fonts.ready.then(()=>scene?.resize());
