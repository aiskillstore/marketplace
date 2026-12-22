const stage=document.querySelector("main");
let renderer,scene,returnFocus;
function useCanvas(){
  const old=el("crystal"),next=old.cloneNode(false);
  delete next.dataset.thread;delete next.dataset.material;
  old.replaceWith(next);
  renderer?.destroy();
  renderer=createFallback(next);next.dataset.engine="canvas2d";redraw();
}
function startStudio(){
  const canvas=el("crystal");
  const c=archive.coverage;
  el("archive").textContent=(DATA.anonymous?"Обезличено":c.source==="demo"?"Демо":c.complete?"":"Выборка")+((DATA.anonymous||c.source==="demo"||!c.complete)?" · ":"")+fmt(count)+" "+noun(count);
  el("privacy").hidden=!!DATA.anonymous;
  el("archive").onclick=()=>openDrawer("archive");
  const startYear=archive.months[0]?.year,endYear=archive.months.at(-1)?.year;
  const picker=el("date-picker");
  picker.hidden=startYear==null;
  picker.textContent=startYear===endYear?String(startYear):startYear+"–"+endYear;
  picker.onclick=()=>openDrawer("years");
  el("nearby").onclick=()=>openDrawer("neighbours",state.id);
  el("privacy").onclick=togglePrivacy;
  const field=el("search");
  field.onfocus=field.onclick=()=>{if(state.drawer?.mode!=="agent")openDrawer("agent",field.value)};
  el("finder").onclick=()=>field.focus();
  el("findings").querySelector("span").textContent=fmt(DATA.findings.length);
  el("findings").onclick=el("resume").onclick=()=>openDrawer("findings");
  el("help").onclick=()=>openDrawer("help");
  el("task").onclick=()=>openDrawer("task",[...state.selection]);
  el("fold").onclick=()=>pick(null,null);
  el("prev").onclick=()=>stepArchive(-1);
  el("next").onclick=()=>stepArchive(1);
  el("multi").onclick=()=>{
    state.multi=!state.multi;
    el("multi").setAttribute("aria-pressed",state.multi);
    el("selection-guide").hidden=!state.multi;
  };
  el("empty").onclick=()=>openDrawer("archive");
  buildFilters();
  el("edit-rocks").onclick=()=>Minerals.openEditor();
  document.addEventListener("mineralschange",()=>{
    sectionImage=null;
    buildFilters();
    if(state.id!=null&&!matches(state.id))filterBy(0);
    else refresh();
  });
  [...el("zoom").children].forEach((b,i)=>b.onclick=()=>zoom(i));
  if(navigator.platform.includes("Mac"))document.querySelector("kbd").textContent="⌘ K";
  bindInteraction();
  const initial=firstDiscovery();
  if(Number.isFinite(times[initial]))focusLetter(initial);
  else if(Number.isFinite(times[0]))focusLetter(0);
  else {el("empty").hidden=false;el("empty").textContent=count?"Дата неизвестна · "+count+" →":"В архиве пока нет писем";refresh()}
  if(state.cut){
    extraction=null;
    pull.x=pull.target=1;
    orbit.x=orbit.target=1;
  }
  const resize=new ResizeObserver(redraw);
  for(const node of [stage,el("story"),el("rest")])resize.observe(node);
  window.addEventListener("resize",redraw);
  document.addEventListener("visibilitychange",()=>{
    cancelAnimationFrame(frame);frame=previous=0;
    redraw();
  });
  renderer=createFallback(canvas);
  el("rock-preview").addEventListener("load",redraw,{once:true});
  canvas.dataset.engine="canvas2d";
  paint();
  performance.mark("archive-ready");
  requestAnimationFrame(()=>el("timeline").classList.add("ready"));
  const load=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>initQuartz(canvas)));
  if(el("mineral-textures"))load();
  else document.addEventListener("DOMContentLoaded",load,{once:true});
}
function refresh(){
  el("peek").hidden=true;hoverId=null;hoverSheet=null;
  if(!state.chosen){state.multi=false;el("multi").setAttribute("aria-pressed",false);el("selection-guide").hidden=true}
  if(state.cut)state.cut=makeCut();
  const p=el("privacy");
  p.setAttribute("aria-pressed",state.private);
  p.querySelector("span").textContent=state.private?"Показать личное":"Скрыть личное";
  p.title=p.textContent.trim();p.setAttribute("aria-label",p.title);
  [...el("filters").children].forEach((b,i)=>b.setAttribute("aria-pressed",state.filter===i));
  [...el("zoom").children].forEach((b,i)=>{b.setAttribute("aria-pressed",state.level===i);b.disabled=!layers.length});
  prepareSection();rebuildAxis();story();
  if(reduce.matches&&renderer){
    aim();for(const spring of springs)spring.step(0);
    paint();
  }else {
    el("light").setAttribute("aria-busy","true");
    redraw();
  }
}
function filterBy(i){
  if(i>5&&state.filter===i){Minerals.openEditor(modes[i]);return}
  if(state.filter===i){openDrawer(modes[i]);return}
  state.filter=i;
  let l=state.chosen;
  if(i&&(!l||preferred(l)==null))l=layers.find(row=>row.ids.some(id=>raw[16*id+12]===i))||layers.find(row=>preferred(row)!=null)||l;
  if(l&&state.periodMode)selectLayer(l);
  else if(l)pick(l);else refresh();
  if(i&&(!l||state.id==null)){
    if(i>5)Minerals.openEditor(modes[i]);
    else openDrawer(modes[i]);
  }
}
function openDrawer(mode,arg){
  if(!state.drawer)returnFocus=mode==="agent"?el("light"):document.activeElement;
  const searching=mode==="agent";
  el("findings").setAttribute("aria-expanded",mode==="findings");
  document.body.classList.toggle("search-open",searching);
  el("search").setAttribute("aria-expanded",searching);
  el("peek").hidden=true;hoverId=null;state.searchHits=null;state.previewId=null;
  if(!searching)el("search").value="";
  state.drawer={mode,arg};
  const desk=el("drawer");
  desk.dataset.mode=mode;
  desk.style.setProperty("--sheet",state.id==null?inks[0]:sheetColor(state.id));
  const point=state.id!=null&&scene?stratumPoint(scene,state.id):null;
  desk.style.transformOrigin="left "+(point?clamp((point.y+stage.offsetTop)/innerHeight,.05,.92)*100+"%":"50%");
  document.body.classList.toggle("drawer-open",!searching);
  el("drawer").inert=false;el("drawer").hidden=false;showDrawer(mode,arg);redraw();
}
function closeDrawer(){
  el("findings").setAttribute("aria-expanded","false");
  state.drawer=null;state.searchHits=null;state.previewId=null;
  el("search").value="";
  el("search").setAttribute("aria-expanded","false");el("search").oninput=el("search").onkeydown=null;
  const d=el("drawer");d.inert=true;
  document.body.classList.remove("drawer-open","search-open");
  (returnFocus?.isConnected?returnFocus:el("light")).focus({preventScroll:true});redraw();
}
function paint(){
  prepareSection();scene=compose();
  if(state.selection?.size===1&&!state.searchHits)scene.peer=state.link;
  try{renderer.draw(scene)}catch(e){
    if(el("crystal").dataset.engine==="canvas2d")throw e;
    console.warn(e);useCanvas();renderer.draw(scene);
  }
  layoutAxis(scene);drawLight(scene);
  const desk=el("drawer");
  const moving=[offsetLens,rangeLens,pull,withdraw,panel,lift].some(s=>s.x!==s.target||s.v);
  el("light").setAttribute("aria-busy",moving);
  if(!state.drawer&&panel.x===0){desk.hidden=true;desk.replaceChildren()}
  if(!desk.hidden){
    const search=state.drawer?.mode==="agent",k=search?1:clamp(panel.x);
    desk.style.opacity=String(clamp(k*1.8));
    desk.style.transform=search?"translateX(-50%)":k===1?"none":scene.small?
      "translate3d(0,"+((1-k)*70)+"px,0)":"translate3d("+((1-k)*36)+"px,0,0) scale("+(.968+.032*k)+")";
  }
}
function buildFilters(){
  const filters=el("filters");
  filters.replaceChildren();
  el("edit-rocks").hidden=state.private;
  names.forEach((name,i)=>{
    const b=document.createElement("button");b.dataset.vein=modes[i];
    b.toggleAttribute("data-original",Minerals.customName(i));
    b.hidden=!!i&&!Minerals.groups()[i-1].enabled;
    b.append(mineral(i),name);
    b.onclick=()=>filterBy(i);filters.append(b);
  });
}
