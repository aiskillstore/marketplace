const $=s=>document.querySelector(s);
const cache=new Map();
const tasks=new WeakMap();

// DICOM Pixel Spacing is row spacing first. When unavailable use square pixels.
export function ratio({spacing,rows,cols}){
  return cols/rows*(spacing?.[0]&&spacing?.[1]?spacing[1]/spacing[0]:1);
}

async function readFrame(k,i){
  const id='s'+k+'-'+i;
  if(!cache.has(id)){
    const encoded=document.getElementById(id).textContent;
    const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    cache.set(id,new Response(stream).arrayBuffer().then(a=>new Uint16Array(a)));
    if(cache.size>24)cache.delete(cache.keys().next().value);
  }
  return cache.get(id);
}

export function slices({series,state,t,notes,details,frameChanged}){
  let scale=1,tx=0,ty=0;
  const film=$('#film'),viewport=$('#viewport');

  async function drawSlice(canvas,k,i,targets=[],windowed=false){
    const token={};
    tasks.set(canvas,token);
    let data;
    try{
      data=await readFrame(k,i);
    }catch{
      if(tasks.get(canvas)===token){
        const warning=$('#alert span');
        warning.dataset.message??=warning.textContent;
        warning.textContent=warning.dataset.message+' '+t('Image unavailable. Use a current browser.','Срез недоступен. Используйте современный браузер.');
      }
      return;
    }
    if(tasks.get(canvas)!==token)return;
    const s=series[k];
    // Keep the full resolution in the slice viewer. Bound memory in previews,
    // the report and the WebGL textures, while preserving physical aspect.
    let cols=s.cols,rows=s.rows;
    if(!windowed){
      const aspect=ratio(s),side=Math.min(1024,Math.max(cols,rows));
      cols=Math.max(1,Math.round(side*Math.min(1,aspect)));
      rows=Math.max(1,Math.round(side*Math.min(1,1/aspect)));
    }
    canvas.width=cols;canvas.height=rows;
    const ctx=canvas.getContext('2d'),buf=ctx.createImageData(cols,rows);
    const sx=cols/s.cols,sy=rows/s.rows;
    const width=windowed?s.ww*100/Number($('#contrast').value):s.ww;
    const center=windowed?s.wc-Number($('#light').value)*s.ww/150:s.wc;
    for(let y=0,j=0;y<rows;y++){
      const row=Math.floor((y+.5)/sy)*s.cols;
      for(let x=0;x<cols;x++,j+=4){
        const pixel=data[row+Math.floor((x+.5)/sx)];
        const value=width<=1?(pixel>center-.5?255:0):((pixel-center+.5)/(width-1)+.5)*255;
        buf.data[j]=buf.data[j+1]=buf.data[j+2]=value;buf.data[j+3]=255;
      }
    }
    ctx.putImageData(buf,0,0);
    for(const {x,y,r,color} of targets){
      if(!Number.isFinite(x)||!Number.isFinite(y))continue;
      ctx.beginPath();
      const radius=r||s.cols*.04;
      ctx.ellipse(x*sx,y*sy,radius*sx,radius*sy,0,0,2*Math.PI);
      ctx.strokeStyle='#0009';ctx.lineWidth=cols*.009;ctx.stroke();
      ctx.strokeStyle=color;ctx.lineWidth=cols*(windowed?.0035:.0065);ctx.stroke();
    }
  }

  function transform(){
    const dx=(film.offsetWidth*(scale-1))/2,dy=(film.offsetHeight*(scale-1))/2;
    tx=Math.min(dx,Math.max(-dx,tx));ty=Math.min(dy,Math.max(-dy,ty));
    film.style.transform=`translate(${tx}px,${ty}px) scale(${scale})`;
    viewport.style.cursor=scale>1?'grab':'auto';
  }
  function reset(){
    scale=1;tx=ty=0;$('#light').value='0';$('#contrast').value='100';transform();
  }
  function scan(){
    const {seq,num,marks}=state,s=series[seq];
    $('#sequence').value=seq;
    $('#frame').max=s.count;$('#frame').value=num;
    $('#counter').textContent=num+' / '+s.count;
    $('#back').disabled=num===1;$('#next').disabled=num===s.count;
    $('#scanInfo').textContent=details(s);
    const targets=marks?notes.filter(n=>n.series===seq&&n.frame===num&&Number.isFinite(n.x)):[];
    $('#scanKey').replaceChildren(...targets.map(n=>{
      const el=document.createElement('span');
      el.textContent='◯  '+n.title;
      el.style.color=n.color;
      return el;
    }));
    film.style.aspectRatio=String(ratio(s));
    film.style.width=`min(100cqw, ${100*ratio(s)}cqh)`;
    transform();
    drawSlice($('#slice'),seq,num,targets,true);
  }
  function step(n){frameChanged(state.num+n)}
  $('#back').onclick=()=>step(-1);
  $('#next').onclick=()=>step(1);
  $('#frame').oninput=e=>frameChanged(+e.target.value);
  $('#contrast').oninput=$('#light').oninput=scan;
  new ResizeObserver(transform).observe(viewport);
  viewport.onwheel=e=>{e.preventDefault();step(Math.sign(e.deltaY))};
  document.addEventListener('keydown',e=>{
    if(state.mode!=='scan'||e.target.matches('input,select')||$('#about').open)return;
    if(['ArrowRight','ArrowDown','ArrowUp','ArrowLeft'].includes(e.key)){
      e.preventDefault();
      step(['ArrowRight','ArrowDown'].includes(e.key)?1:-1);
    }
  });
  let drag;
  viewport.onpointerdown=e=>{drag=e;viewport.setPointerCapture(e.pointerId)};
  viewport.onpointermove=e=>{
    if(!drag)return;
    if(scale>1){tx+=e.x-drag.x;ty+=e.y-drag.y;transform();drag=e}
    else if(Math.abs(e.x-drag.x)>40){step(Math.sign(drag.x-e.x));drag=e}
  };
  viewport.onpointerup=viewport.onpointercancel=()=>drag=null;
  function action(key){
    if(key==='reset')reset();
    if(key==='marks'){
      state.marks=!state.marks;
      $('#marksBtn').setAttribute('aria-pressed',state.marks);
    }
    if(key==='plus'||key==='minus')scale=Math.min(5,Math.max(1,scale*(key==='plus'?1.3:1/1.3)));
    scan();
  }
  return {scan,reset,action,drawSlice};
}
