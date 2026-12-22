function selectLayer(l,anchor=null){
  const ids=l.ids.filter(i=>matches(i));
  pick(l,ids.includes(anchor)?anchor:preferred(l),ids,true);
}
function adjacentPeriod(step){
  for(let j=layers.indexOf(state.chosen)+step;j>=0&&j<layers.length;j+=step)
    if(layers[j].ids.some(i=>matches(i)))return layers[j];
  return null;
}
function stepArchive(step){
  if(!state.periodMode)return stepLetter(step);
  const next=adjacentPeriod(step);
  if(next)selectLayer(next);
}
function locate(x,y){
  if(y<0||y>scene.room)return {};
  const active=scene.currentTip;
  if(active&&(Math.hypot(x-active.x,y-active.y)<(scene.small?14:10)||
     active.text&&Math.abs(y-active.text.y)<11&&x>=active.text.x-4&&x<=active.text.right+4))
    return {id:active.id,b:scene.strata};
  if(active&&reach>0&&x<=active.x){
    const fraction=(active.x-x)/(scene.span*(EDGE-FACE));
    const center=active.y+RISE*scene.room*fraction;
    if(fraction<1&&Math.abs(y-center)<(scene.small?10:7)&&x>projectX(EDGE,y/scene.room)*scene.span)
      return {id:active.id,b:scene.strata};
  }
  const tip=scene.relationTarget,label=scene.relationLabel;
  if(tip&&(Math.hypot(x-tip.x,y-tip.y)<(scene.small?17:11)||label&&x>label.x-5&&x<label.x+label.w+5&&Math.abs(y-label.y)<13))
    return {linked:true,id:tip.id,b:scene.strata};
  return sectionHit(x,y)||{};
}
function bindInteraction(){
  const surface=el("light");
  let drag,lastWheel=-Infinity;
  let wheelRemainder=0,wheelFrame=0,wheelInput=-Infinity;
  function resetWheel(){
    if(wheelFrame)cancelAnimationFrame(wheelFrame);
    wheelFrame=wheelRemainder=0;
    lastWheel=-Infinity;
  }
  document.addEventListener("pointerdown",resetWheel,true);
  document.addEventListener("keydown",resetWheel,true);
  function advanceWheel(time){
    wheelFrame=0;
    if(state.drawer||drag||document.hidden){wheelRemainder=0;return}
    if(Math.abs(wheelRemainder)<1)return;
    if(time-lastWheel>=(state.periodMode?160:85)){
      const step=Math.sign(wheelRemainder);
      wheelRemainder-=step;
      lastWheel=time;
      stepArchive(-step);
    }
    if(Math.abs(wheelRemainder)>=1)wheelFrame=requestAnimationFrame(advanceWheel);
  }
  surface.onpointerdown=e=>{
    if(e.button!==0||!scene||!e.isPrimary)return;
    if(state.drawer?.mode==="agent"){closeDrawer();return}
    const target=locate(e.offsetX,e.offsetY);
    drag={x:e.clientX,y:e.clientY,target};
    surface.setPointerCapture(e.pointerId);
  };
  surface.onpointermove=e=>{
    if(!scene||state.drawer?.mode==='agent')return;
    const dx=e.clientX-drag?.x,dy=e.clientY-drag?.y;
    if(drag&&Math.hypot(dx,dy)>4)drag.moved=true;
    if(drag?.moved&&!drag.mode){
      const {b,id}=drag.target;
      if(id!=null&&dx>Math.abs(dy)*1.3){
        drag.mode="pull";
        drag.initial=[...(state.selection||[])];
        addSheet(id,e.shiftKey,state.multi||e.ctrlKey||e.metaKey);
        el("peek").hidden=true;
      }else drag.mode="range";
    }
    if(drag?.mode==="pull"){
      manualPull=clamp(dx/(scene.w*(scene.small?.24:.19)));

      surface.style.cursor="grabbing";redraw();return;
    }
    const target=locate(e.offsetX,e.offsetY);
    const {hit,b}=target;
    hoverId=target.id??null;
    hoverSheet=target;
    if(e.pointerType!=="touch"||drag?.moved)peek(target,e.offsetX,e.offsetY,drag?.target.id);
    surface.style.cursor=hit?"pointer":b?.loose?"grab":b?"pointer":"default";
    redraw();
  };
  surface.onpointerleave=()=>{el("peek").hidden=true;hoverId=null;hoverSheet=null;redraw()};
  function cancel(){
    manualPull=null;
    if(drag?.mode==="pull")selectMail(drag.initial);
    drag=null;el("peek").hidden=true;redraw();
  }
  surface.onpointercancel=cancel;
  surface.onpointerup=e=>{
    if(!drag)return;
    const {target:{b,id,hit,muted,linked:dragLink},moved,mode,initial}=drag;drag=null;
    if(mode==="pull"){
      if(manualPull<.13)selectMail(initial);
      const read=manualPull>=.95&&state.selection.size===1;
      manualPull=null;redraw();if(read)openDrawer("letter",state.id);return;
    }
    if(muted)return;
    if(dragLink&&!moved){followLink(id);return}
    el("peek").hidden=true;
    if(moved){
      const end=locate(e.offsetX,e.offsetY).id;
      if(id!=null&&end!=null){
        const range=[];
        for(let i=Math.min(id,end);i<=Math.max(id,end);i++)if(matches(i))range.push(i);
        selectMail(range,end);
      }
      return;
    }
    if(!b){if(state.drawer)closeDrawer();return}
    if(id==null)return;
    if(!state.multi&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&state.selection?.size===1&&state.id===id&&e.detail<2){
      openDrawer("letter",id);
    }else addSheet(id,e.shiftKey,state.multi||e.ctrlKey||e.metaKey);
  };
  surface.ondblclick=e=>{
    const {id}=locate(e.offsetX,e.offsetY);
    if(id==null||state.drawer)return;
    focusLetter(id);
    if(state.level===2)openPeriod();else zoom(state.level+1);
  };
  stage.addEventListener("wheel",e=>{
    if(e.ctrlKey||!e.deltaY||state.drawer||e.target.closest('#story,#rest'))return;
    e.preventDefault();
    if(e.shiftKey){
      wheelRemainder=0;
      if(performance.now()-lastWheel<340)return;
      lastWheel=performance.now();zoom(state.level-Math.sign(e.deltaY));return;
    }
    el("peek").hidden=true;hoverId=null;hoverSheet=null;
    const now=performance.now();
    if(now-wheelInput>180&&Math.abs(wheelRemainder)<1||wheelRemainder*e.deltaY<0){
      wheelRemainder=0;
      lastWheel=-Infinity;
    }
    wheelInput=now;
    const discrete=e.deltaMode!==0||Math.abs(e.deltaY)>=96;
    const units=discrete?Math.sign(e.deltaY):e.deltaY/60;
    const limit=discrete?3:1;
    wheelRemainder=clamp(wheelRemainder+units,-limit,limit);
    if(!wheelFrame)advanceWheel(now);
  },{passive:false});
  document.addEventListener("keydown",e=>{
    if((e.ctrlKey||e.metaKey)&&e.code==="KeyK"){
      e.preventDefault();openDrawer("agent","");return;
    }
    if(e.key==="Escape"){
      if(drag){cancel();return}
      if(state.drawer)closeDrawer();
      else if(state.level)zoom(state.level-1);
      else pick(null,null);
      return;
    }
    if(state.drawer||e.ctrlKey||e.metaKey||!layers.length)return;
    if(e.key==="+"||e.key==="=")zoom(state.level+1);
    if(e.key==="-")zoom(state.level-1);
    if(e.target===surface&&e.key==="Enter")openPeriod();
    if(/^[1-9]$/.test(e.key)&&layers[+e.key-1])selectLayer(layers[+e.key-1]);
    if(["ArrowUp","ArrowDown"].includes(e.key)){
      e.preventDefault();
      const direction=e.key==="ArrowUp"?1:-1;
      if(e.shiftKey&&state.id!=null)addSheet(clamp(state.id+direction,0,count-1),true,false);
      else stepArchive(direction);
    }
  });
}
