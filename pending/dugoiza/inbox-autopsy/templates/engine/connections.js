function connections(ctx,scene){
  const rel=scene.peer;
  const p=stratumPoint(scene,state.id),q=stratumPoint(scene,rel.id);
  const k=clamp(orbit.x);
  if(!q||!p||!k||q.y<0||q.y>scene.room||p.y<0||p.y>scene.room)return;
  const color="#efd09c",source=warmLine;
  const dy=Math.abs(q.y-p.y),pad=Math.min(scene.span*.132,20+dy*.19);
  const far=Math.max(p.x,q.x)+pad;
  const curve=t=>{
    const r=1-t;
    return {x:r*r*r*p.x+3*r*t*far+t*t*t*q.x,y:p.y+(q.y-p.y)*t*t*(3-2*t)};
  };
  const path=new Path2D();
  path.moveTo(p.x,p.y);
  for(let i=1;i<=52;i++){const n=curve(k*i/52);path.lineTo(n.x,n.y)}
  ctx.save();
  const grad=ctx.createLinearGradient(p.x,p.y,q.x,q.y);
  grad.addColorStop(0,source);grad.addColorStop(.52,"#f5e4ca");grad.addColorStop(1,color);
  ctx.strokeStyle=grad;ctx.lineWidth=4;ctx.globalAlpha=.08*k;ctx.stroke(path);
  ctx.globalAlpha=k*.85;ctx.lineWidth=1.25;
  if(!rel.direct&&rel.method!=="demo"&&rel.method!=="agent")ctx.setLineDash([4,3.4]);
  ctx.stroke(path);ctx.setLineDash([]);
  const head=curve(k);
  glow(ctx,head.x,head.y,18,color,k*.77);
  if(k>.86){
    drawSeam(ctx,scene,letterDepth.get(rel.id),0,color,1.42,k*.91);
    const date=id=>new Date(times[id]).toLocaleDateString(studioLanguage(),{year:"numeric",month:"short",timeZone:"UTC"}).replace(" г.","");
    const stamp=date(rel.id);
    ctx.font=(scene.small?11:13)+'px "Tenor Sans",system-ui';ctx.textBaseline="middle";
    const size=ctx.measureText(stamp).width;
    const y=clamp(q.y+(q.y>p.y?15:-15),10,scene.room-12);
    const left=q.x+10;
    const room=scene.width*(scene.small?.992:state.drawer?.mode&&state.drawer.mode!=="agent"?.98:.544);
    if(left+size<room&&dy>20){
      ctx.fillStyle=color;ctx.fillText(stamp,left,y);
      scene.relationLabel={x:left,y,w:size,id:rel.id};
    }
    scene.relationTarget={...q,id:rel.id};
  }
  {
    ctx.save();ctx.translate(head.x,head.y);
    ctx.fillStyle="#211919";ctx.beginPath();ctx.arc(0,0,4.5,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle=color;ctx.lineWidth=1.2;ctx.stroke();
    ctx.beginPath();ctx.fillStyle="#fff6dc";ctx.arc(0,0,2,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  ctx.restore();
}
