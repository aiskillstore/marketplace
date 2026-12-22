let hoverId=null,hoverSheet=null;
const glowSprites=new Map();
function glow(ctx,x,y,r,color,alpha=1){
  if(!glowSprites.has(color)){
    const sprite=document.createElement("canvas");
    sprite.width=sprite.height=96;
    const g=sprite.getContext("2d"),grad=g.createRadialGradient(48,48,0,48,48,48);
    for(const [at,a] of [[0,"ff"],[.08,"bf"],[.22,"55"],[.5,"18"],[1,"00"]])grad.addColorStop(at,color+a);
    g.fillStyle=grad;g.fillRect(0,0,96,96);
    glowSprites.set(color,sprite);
  }
  ctx.globalAlpha=clamp(alpha);ctx.drawImage(glowSprites.get(color),x-r,y-r,r*2,r*2);ctx.globalAlpha=1;
}
function setupCanvas(canvas,w,h,dpr){
  const width=Math.round(w*dpr),height=Math.round(h*dpr);
  if(width!==canvas.width||height!==canvas.height){canvas.width=width;canvas.height=height}
  const ctx=canvas.getContext("2d");
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,w,h);
  return ctx;
}
const warmLine="#ffdc99";
function seamPath(ctx,scene,t,extension=0,axis=null){
  const first=axis?RAIL+.046:.16;
  ctx.beginPath();
  if(axis){
    const {x,y}=axis,ty=traceY(t,first)*scene.room;
    ctx.moveTo(x-1,y);
    ctx.bezierCurveTo(x+7,y,x+8,ty,first*scene.span,ty);
  }
  const steps=Math.max(72,Math.ceil((FACE-first)*scene.span/3));
  for(let j=0;j<=steps;j++){
    const u=mix(first,FACE,j/steps);
    vertex(ctx,scene,u,traceY(t,u));
  }
  shoulder(ctx,scene,t,extension);
}
function drawSeam(ctx,scene,t,extension,color,width,strength,axis){
  if(t<offsetLens.x||t>offsetLens.x+rangeLens.x)return;
  ctx.save();ctx.lineJoin="round";ctx.lineCap="round";
  ctx.setLineDash([]);
  seamPath(ctx,scene,t,extension,axis);
  const tint=ctx.createLinearGradient(0,0,scene.span,0);
  tint.addColorStop(.16,color+"00");tint.addColorStop(.267,color+(axis?"f4":"35"));
  tint.addColorStop(.5,color+"ee");tint.addColorStop(.74,color);tint.addColorStop(1,color+"eb");
  ctx.strokeStyle=tint;ctx.globalAlpha=strength;
  if(width>=2){
    ctx.shadowColor="#f5b77599";ctx.shadowBlur=3;
    ctx.lineWidth=width;ctx.stroke();
    ctx.shadowBlur=0;ctx.lineWidth=1.12;ctx.strokeStyle="#fff4db";ctx.globalAlpha=strength*.86;
  }else ctx.lineWidth=width;
  ctx.stroke();ctx.restore();
}
function markCurrent(ctx,scene,power){
  const id=state.id,p=stratumPoint(scene,id);
  if(!p||p.y<7||p.y>scene.room-7||power<.03)return;
  const color=sheetColor(id);
  const pnt=scene.currentTip={...p,id};
  const limit=scene.small?scene.w-6:state.drawer?scene.width-10:scene.w*.539;
  if(band[2]>0&&!scene.peer){
    ctx.save();
    ctx.lineWidth=1.35;ctx.lineCap="round";
    for(let j=-5;j<=5;j++){
      if(!j||!letterDepth.has(id+j)||!matches(id+j))continue;
      const q=stratumPoint(scene,id+j,EDGE);
      const gap=Math.abs(q.y-p.y);
      if(gap<5||gap>86||q.y<p.y&&q.y>p.y-RISE*scene.room&&q.x>p.x-reach*scene.span)continue;
      ctx.globalAlpha=(1-smooth(38,86,gap))*smooth(5,10,gap)*.75;
      ctx.strokeStyle=sheetColor(id+j);
      ctx.beginPath();ctx.moveTo(q.x+4,q.y);ctx.lineTo(q.x+10,q.y);ctx.stroke();
    }
    ctx.restore();
  }
  ctx.save();
  ctx.globalAlpha=Math.min(1,power*2);
  ctx.translate(p.x,p.y);ctx.rotate(Math.PI*.25);
  ctx.lineJoin="round";ctx.fillStyle="#13181e";ctx.strokeStyle="#fff2d7";ctx.lineWidth=1.55;
  ctx.beginPath();ctx.rect(-4.7,-4.7,9.4,9.4);ctx.fill();ctx.stroke();
  ctx.fillStyle=color;ctx.fillRect(-2.55,-2.55,5.1,5.1);
  ctx.restore();
  const date=new Date(times[id]);
  const text=state.level===2&&!DATA.anonymous&&!state.private?
    date.toISOString().slice(11,16):date.toLocaleDateString(studioLanguage(),{day:"numeric",month:"short",timeZone:"UTC"});
  ctx.save();
  ctx.font=(scene.small?12:14)+'px "Tenor Sans",system-ui';
  ctx.textBaseline="middle";ctx.textAlign="left";ctx.direction="ltr";
  const width=ctx.measureText(text).width;
  let x=p.x+13,y=p.y;
  if(scene.peer){
    const q=stratumPoint(scene,scene.peer.id);
    if(q&&q.y>=0&&q.y<=scene.room)y+=p.y>q.y?18:-18;
  }
  if(x+width>limit){x=limit-width;y=p.y+21}
  if(y<9)y=p.y+18;
  if(y>scene.room-9)y=p.y-18;
  ctx.globalAlpha=smooth(.3,.86,power);ctx.fillStyle="#fff0d0";
  ctx.shadowColor="#07090d";ctx.shadowBlur=5;
  ctx.fillText(text,x,y);
  pnt.text={x,y,right:x+width};
  ctx.restore();
}
function drawLight(scene){
  const ctx=setupCanvas(el("light"),scene.w,scene.h,scene.dpr);
  if(!layers.length)return;
  ctx.save();ctx.beginPath();ctx.rect(0,0,scene.w,scene.room);ctx.clip();
  const group=state.selection?.size>1;
  if(state.searchHits){
    const hits=state.searchHits.filter(i=>letterDepth.has(i));
    const step=Math.max(1,Math.ceil(hits.length/96));
    for(let i=0;i<hits.length;i+=step){
      const id=hits[i];
      drawSeam(ctx,scene,letterDepth.get(id),0,sheetColor(id),1.5,.96);
    }
  }else if(state.cut){
    const cut=state.cut,power=clamp(pull.x);
    if(outgoing?.group&&retreat[2]>0){
      for(const t of outgoing.limits)drawSeam(ctx,scene,t,retreat[2],"#f6e4c8",1.18,.72*clamp(withdraw.x));
    }
    if(cut.continuous){
      if(group){
        const [a,b]=cutBounds;
        for(const t of [a,b])drawSeam(ctx,scene,t,reach,"#f6e4c8",1.18,power*.96);
        const join=scene.axisJoin;
        if(join){
          const x=join.x+8;
          ctx.save();ctx.strokeStyle=warmLine;ctx.globalAlpha=.85*power;ctx.lineWidth=1;
          ctx.beginPath();ctx.moveTo(join.x,join.y);ctx.lineTo(x,join.y);
          for(const t of [a,b]){
            const y=traceY(t,RAIL+.044)*scene.room;
            ctx.moveTo(x,join.y);ctx.lineTo(x,y);ctx.lineTo(scene.span*(RAIL+.044),y);
          }
          ctx.stroke();ctx.restore();
        }
      }else{
        const nearby=outgoing?.neighbour;
        const strength=nearby?.62+.38*smooth(0,.65,power):Math.min(1,power*2.4);
        drawSeam(ctx,scene,letterDepth.get(state.id),reach,warmLine,2.35,strength,scene.axisJoin);
      }
    }else if(state.selection.size<=150){
      for(const id of state.selection)drawSeam(ctx,scene,letterDepth.get(id),0,warmLine,1.32,power);
    }
    if(scene.peer)connections(ctx,scene);
    if(!group)markCurrent(ctx,scene,power);
  }
  const id=state.previewId??hoverId;
  if(id!=null&&(!state.selection?.has(id)||state.searchHits)&&letterDepth.has(id)){
    ctx.save();
    if(reach>0){
      ctx.beginPath();ctx.rect(0,0,scene.w,scene.room);
      ctx.moveTo(projectX(FACE,traceY(cutBounds[0],FACE))*scene.span,traceY(cutBounds[0],FACE)*scene.room);
      shoulder(ctx,scene,cutBounds[0],0);
      shoulder(ctx,scene,cutBounds[0],reach,true);
      ctx.closePath();ctx.clip("evenodd");
    }
    drawSeam(ctx,scene,letterDepth.get(id),0,"#f0f4f6",1.4,.88);
    ctx.restore();
  }
  ctx.restore();
}
