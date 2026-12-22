function bodySize(id){
  const n=state.private?null:archive.word_counts?.[id];
  return n==null?.5:clamp(Math.log1p(n)/Math.log(601));
}
function ledgeLength(id){
  if(!archive.word_counts?.length)return .5;
  const size=offset=>bodySize(clamp(id+offset,0,archive.word_counts.length-1));
  return (size(-2)+4*size(-1)+8*size(0)+4*size(1)+size(2))/18;
}
function edgeAt(t){
  if(t>=cutBounds[0]&&t<=cutBounds[1])return EDGE+reach;
  return EDGE+(t>=retreat[0]&&t<=retreat[1]?retreat[2]:0);
}
function bounds(id){
  const mid=letterDepth.get(id);
  if(mid==null)return [-2,-2];
  const row=rowAt(mid)?.row;
  const radius=row?(row.top-row.bottom)/(10.56*row.total):0;
  return [mid-radius,mid+radius];
}
let outgoing=null,inspectionId=null,readingOffset=0;
function beginSlide(neighbour,nextId,period){
  extraction=reduce.matches||nextId==null?null:{elapsed:0,duration:period?.48:neighbour?.31:.4};
  if(!neighbour)readingOffset=0;
  else readingOffset=clamp(readingOffset+Math.sign(nextId-state.id)*(Math.abs(readingOffset)<.001?1:.52),-4.85,4.85);
  if(!reduce.matches&&reach>.002&&cutBounds[0]>=0){
    outgoing={limits:cutBounds.slice(),reach,band,localRange,support,travel:foldTravel,neighbour,level:state.level,group:state.selection?.size>1};
    withdraw.x=1;withdraw.v=0;
  }else outgoing=null;
}
function setProfile(room){
  if(typeof zoomTransit==="undefined"||!zoomTransit)profileRidge();
  const sel=state.cut;
  const left=sel?bounds(sel.last)[0]:-2,right=sel?bounds(sel.first)[1]:-2;
  cutBounds=[left,right];
  const local=t=>clamp((t-offsetLens.x)/rangeLens.x);
  const a=local(left),b=local(right),single=sel?.continuous&&state.selection.size===1;
  const k=sel?.continuous&&b>a&&!state.searchHits?clamp(pull.x):0;
  const back=outgoing&&!state.searchHits?clamp(withdraw.x):0;
  if(!back)outgoing=null;
  retreat=back?[...outgoing.limits,outgoing.reach*back]:[-2,-2,0];
  const same=back&&single&&outgoing.neighbour&&outgoing.level===state.level;
  const open=same?1:k;
  let lo=a,hi=b,desired=b-a;
  if(single&&k){
    const pitch=(right-left)/rangeLens.x;
    const target=Math.min(.077,(innerWidth<=760?15:16)/(.763*room));
    if(pitch>0&&pitch<target){
      const row=rowAt((left+right)*.5)?.row;
      const mid=(left+right)*.5,step=right-left;
      const center=mid+readingOffset*step;
      lo=local(Math.max(depthOf(row.top),center-6*step));
      hi=local(Math.min(depthOf(row.bottom),center+6*step));
      if(same&&outgoing.band[2]>0&&Math.abs(outgoing.localRange[0]-lo)<pitch*10){
        const slide=smooth(.08,.96,k);
        lo=mix(outgoing.localRange[0],lo,slide);
        hi=mix(outgoing.localRange[1],hi,slide);
      }
      desired=Math.min(.41,(hi-lo)*target/pitch);
    }
  }else if(k)desired+=Math.max(0,.066-(b-a)*.35);
  const span=Math.max(0,desired-(hi-lo)),pad=clamp(span*1.22,.085,.46);
  const start=Math.max(0,lo-pad),end=Math.min(1,hi+pad);
  const add=open*Math.min(span,(lo-start+end-hi)*.67);
  const leftAdd=clamp(add*.5,add-(end-hi)*.67,(lo-start)*.67);
  support=[start,end];localRange=[lo,hi];
  band=[lo-leftAdd,hi+add-leftAdd,add,(a+b)*.5];
  inspection=[0,0,0,0];inspectionSupport=[0,0];
  if(back&&!same&&outgoing.band[2]&&k&&end>=outgoing.support[0]&&start<=outgoing.support[1]){
    const blend=(next,old)=>next.map((v,j)=>mix(v,old[j],back));
    band=blend(band,outgoing.band);
    localRange=blend(localRange,outgoing.localRange);
    support=blend(support,outgoing.support);
  }else if(back&&!same&&outgoing.band[2]){
    const [u,v]=outgoing.localRange;
    inspectionSupport=outgoing.support;
    inspection=[mix(u,outgoing.band[0],back),mix(v,outgoing.band[1],back),u,v];
  }else if(typeof hoverSpread!=="undefined"&&hoverSpread.x>0&&inspectionId!=null&&!state.drawer){
    const [u,v]=bounds(inspectionId),mid=local((u+v)*.5);
    if(!k||mid<start-.07||mid>end+.07){
      const pitch=(v-u)/rangeLens.x;
      const extra=clamp((10/(room*.763)-pitch)*1.45,0,.037)*hoverSpread.x;
      const x=clamp(mid-1.5*pitch),y=clamp(mid+1.5*pitch);
      inspectionSupport=[Math.max(0,x-.085),Math.min(1,y+.085)];
      if(extra>0&&mid>0&&mid<1)inspection=[x-Math.min(extra,x*.58),y+Math.min(extra,(1-y)*.58),x,y];
    }
  }
  foldTravel=single?mix(same?outgoing.travel:0,sel.curve*.060,k):0;
  const liftAmount=typeof lift==="undefined"?0:clamp(lift.x);
  const amount=single?(.073+.089*sel.weight)+liftAmount*(.044+.036*sel.weight):.061+.059*(sel?.weight||0);
  reach=k*amount;
  if(single&&k){
    const center=(left+right)*.5;
    const thickness=Math.abs(traceY(right,FACE)-traceY(left,FACE))*room;
    const half=(right-left)*.5*Math.min(1,3.6/Math.max(1,thickness));
    cutBounds=[center-half,center+half];
  }
}
function traceY(t,u){
  let lo=-.16,hi=1.22;
  for(let i=0;i<18;i++){
    const mid=(lo+hi)*.5;
    if(horizon(u,mid)<t)lo=mid;else hi=mid;
  }
  return (lo+hi)*.5;
}
const depthOf=y=>(2.38-y)/5.28;
function rowAt(t){
  const y=2.38-t*5.28;
  let lo=0,hi=years.length;
  while(lo<hi){
    const mid=(lo+hi)>>1;
    if(years[mid].top<y)lo=mid+1;else hi=mid;
  }
  const row=years[lo];
  if(!row||!row.total||y<row.bottom)return null;
  const pos=row.total*(y-row.bottom)/(row.top-row.bottom);
  const slot=clamp(Math.floor(pos),0,row.total-1);
  return {row,slot,id:row.ids[slot],phase:pos-slot};
}
let letterDepth=new Map(),sectionImage=null,depthLayers;
function prepareSection(){
  const group=state.selection?.size>1&&!state.cut?.continuous?state.selection:null;
  if(depthLayers!==layers){
    depthLayers=layers;
    letterDepth=new Map();
    for(const l of layers)for(let j=0;j<l.total;j++)
      letterDepth.set(l.ids[j],depthOf(mix(l.bottom,l.top,(j+.5)/l.total)));
  }
  if(sectionImage?.years===years&&sectionImage.filter===state.filter&&sectionImage.selection===group&&
    sectionImage.search===state.searchHits&&sectionImage.private===state.private)return;
  const found=state.searchHits?new Set(state.searchHits):null;
  // A short year directory followed by one texel per letter. The overview
  // and the magnified view address the same records, even below one pixel.
  const treeSize=2**Math.ceil(Math.log2(Math.max(1,count)));
  const width=512,height=Math.max(1,Math.ceil((count*3+years.length+treeSize*2)/width));
  const values=new Float32Array(width*height*4),groups=Minerals.groups();
  const swatches=inks.map(c=>parseInt(c.slice(1),16));
  const materials=[0,...groups.map(g=>g.material==="agate"?1:g.material==="quartz"?2:0)];
  const keys=Object.keys(SPECIMENS);
  const minerals=[0,...groups.map(g=>keys.indexOf(g.mineral)+1)];
  for(const [j,l] of years.entries()){
    values.set([depthOf(l.top),depthOf(l.bottom),l.total,years.length+(l.ids[0]||0)],j*4);
    for(const id of l.ids){
      const i=(years.length+id)*4,category=Minerals.primary(id);
      values[i]=raw[id*16+14]&2?0xff8e9b:swatches[category];
      values[i+1]=2*materials[category]+bodySize(id);
      values[i+2]=minerals[category]+Math.min(.999999,randomUnit(id));
      values[i+3]=found?(found.has(id)?3:0):matches(id)?(group?.has(id)?2:1):0;
    }
  }
  const bodyEnd=(years.length+count)*4;
  for(let base=years.length*4;base<bodyEnd;base+=4){
    let r=0,g=0,b=0,total=0;
    for(let k=-4;k<=4;k++){
      const from=base+4*k;
      if(from<years.length*4||from>=bodyEnd||values[from+1]<2)continue;
      const w=(5-Math.abs(k))**2;
      const color=values[from];
      r+=w*(color>>16);g+=w*(color>>8&255);b+=w*(color&255);total+=w;
    }
    const index=base+4*count,div=255*Math.max(1,total);
    values[index]=r/div;values[index+1]=g/div;values[index+2]=b/div;
    values[index+3]=Math.min(1,total/65);
  }
  const tree=4*(years.length+count*2);
  for(let id=0;id<count;id++){
    const src=(years.length+id)*4,dst=tree+(treeSize+id)*4;
    const color=values[src],accent=values[src+1]>=2;
    const status=values[src+3];
    const light=(status===0?.22:status>=2?1.42:1)*(accent?1.84:.76)*(.84+.32*(values[src+2]%1));
    values[dst]=(color>>16)*light/255;
    values[dst+1]=(color>>8&255)*light/255;
    values[dst+2]=(color&255)*light/255;
    values[dst+3]=accent?1:0;
  }
  for(let i=treeSize-1;i>0;i--){
    const parent=tree+4*i,left=tree+8*i;
    for(let c=0;c<4;c++)values[parent+c]=(values[left+c]+values[left+c+4])*.5;
  }
  const guides=tree+8*treeSize;
  for(const year of years){
    let last=-1,prior=-1;
    const setGuide=(i,previous,next)=>{
      const id=year.ids[i],src=(years.length+id)*4;
      const gap=Math.min(i-previous,next-i);
      if(gap<3)return;
      const start=Math.max(0,Math.floor((i+previous)/2)+1);
      const end=Math.min(year.total-1,Math.floor((i+next)/2));
      for(let j=start;j<=end;j++){
        values.set([id+.5,values[src],gap,1],guides+year.ids[j]*4);
      }
    };
    for(let i=0;i<year.total;i++){
      const id=year.ids[i],src=(years.length+id)*4;
      if(!values[src+3]||(!state.filter&&!found&&values[src+1]<2))continue;
      if(last>=0)setGuide(last,prior<0?-year.total:prior,i);
      prior=last;last=i;
    }
    if(last>=0)setGuide(last,prior<0?-year.total:prior,year.total*2);
  }
  sectionImage={values,width,height,treeSize,years,search:state.searchHits,private:state.private,filter:state.filter,selection:group};
}
function sectionHit(x,y){
  const v=y/scene.room,u=x/scene.span,t=sampleDepth(u,v);
  if(u<.025||t<offsetLens.x||t>offsetLens.x+rangeLens.x||u>projectX(edgeAt(t),v,edgeAt(t)-EDGE)+1.5/scene.span)return null;
  const target=rowAt(t);
  if(!target||!letterDepth.has(target.id)||!matches(target.id))return {muted:true};
  return {...target,b:scene.strata};
}
function stratumPoint(scene,id,u){
  const t=letterDepth.get(id);
  if(t==null)return null;
  const x=u??edgeAt(t,id);
  const v=x>=EDGE?traceY(t,FACE)-RISE:traceY(t,x);
  return {x:projectX(x,v,Math.max(0,x-EDGE))*scene.span,y:scene.room*v};
}
function sectionCanvas(ctx,scene){
  if(!layers.length)return;
  const {span,room,dpr}=scene,texture=el("rock-preview");
  const n=Math.min(1024,Math.ceil(room*.8*dpr)),pitch=room*.763/n;
  const {values}=sectionImage;
  const wash=(x0,x1,stops)=>{
    const g=ctx.createLinearGradient(x0*span,0,x1*span,0);
    for(const [at,c] of stops)g.addColorStop(at,c);
    ctx.fillStyle=g;
    ctx.fillRect(0,0,scene.w,room);
  };
  function stone(y,h,opacity){
    if(!texture.naturalWidth)return;
    ctx.save();ctx.globalCompositeOperation="overlay";ctx.globalAlpha=opacity;
    ctx.drawImage(texture,0,y,span*1.25,h);ctx.restore();
  }
  ctx.save();ctx.beginPath();ctx.rect(0,0,scene.w,room);ctx.clip();
  ctx.save();ctx.beginPath();
  for(let i=0;i<=60;i++)vertex(ctx,scene,FACE*i/60,roof(FACE*i/60));
  shoulder(ctx,scene,offsetLens.x,0);
  for(let i=60;i>=0;i--)vertex(ctx,scene,EDGE*i/60,roof(EDGE*i/60-.2)-RISE);
  ctx.clip();
  wash(0,1,[[0,"#08090b"],[.33,"#27313c"],[.7,"#778da8"],[1,"#3c4756"]]);
  stone(0,room*.32,.94);ctx.restore();
  ctx.save();ctx.beginPath();
  contour(ctx,scene,offsetLens.x+rangeLens.x);
  ctx.lineTo(EDGE*span,room);ctx.lineTo(0,room);ctx.clip();
  ctx.fillStyle="#1a232f";ctx.fillRect(0,0,span,room);
  stone(room*.72,room*.34,.85);ctx.restore();
  const ridge=new Path2D(),wall=new Path2D();
  const cols=40,heights=Array.from({length:cols+1},(_,j)=>roof(j*FACE/cols));
  ctx.lineJoin="round";ctx.lineWidth=pitch*1.75;
  let previousId;
  for(let i=0;i<n;i++){
    const s=(i+.5)/n,t=offsetLens.x+rangeLens.x*archiveDepth(s);
    const hit=rowAt(t),id=hit?.id,at=(years.length+id)*4;
    const ink=values[at]||0x697083,accent=values[at+1]>=2;
    const seed=values[at+2]%1||.4;
    const lit=values[at+3]>=2,muted=!values[at+3];
    const tint=(accent?.71:.37)+.15*seed;
    const shade=muted?.14:lit?1:tint*(id===previousId?.84:1);
    previousId=id;
    ctx.strokeStyle="rgb("+[(ink>>16)*shade,(ink>>8&255)*shade,(ink&255)*shade].join(",")+")";
    ctx.beginPath();
    for(let j=0;j<=cols;j++){
      const u=j*FACE/cols;
      let v=heights[j]+.763/n;
      v+=(s-terrain(u,v))*.763;
      heights[j]=v;
      vertex(ctx,scene,u,v);
    }
    const v=heights[cols],x=projectX(FACE,v),extension=edgeAt(t)-EDGE;
    ridge.lineTo(x*span,v*room);
    wall.lineTo(x*span,v*room);
    if(extension)ctx.lineTo((x+extension)*span,v*room);
    ctx.lineTo((x+extension+EDGE-FACE)*span,(v-RISE)*room);
    ctx.stroke();
  }
  wall.lineTo(scene.w,room);wall.lineTo(scene.w,0);wall.closePath();
  ctx.save();ctx.globalCompositeOperation="source-atop";
  wash(0,1,[[0,"#04060ae6"],[.26,"#04061077"],[.55,"#0c0e1508"],[.74,"#fff5ed20"],[1,"#00000010"]]);
  ctx.clip(wall);ctx.fillStyle="#09080c65";ctx.fillRect(0,0,scene.w,room);ctx.restore();
  ctx.save();ctx.beginPath();contour(ctx,scene,offsetLens.x);
  contour(ctx,scene,offsetLens.x+rangeLens.x,EDGE,true);ctx.clip();
  stone(0,room,.48);ctx.restore();
  ctx.strokeStyle="#fffbf42b";ctx.lineWidth=5;ctx.stroke(ridge);
  ctx.strokeStyle="#fff6ec48";ctx.lineWidth=1;ctx.stroke(ridge);
  function ledge(t,extension){
    if(extension<=0)return;
    const hit=rowAt(t);
    if(!hit)return;
    const y=traceY(t,FACE)*room;
    ctx.save();ctx.beginPath();shoulder(ctx,scene,t,0);shoulder(ctx,scene,t,extension,true);ctx.closePath();
    ctx.fillStyle=sheetColor(hit.id);ctx.fill();ctx.clip();
    stone(y-RISE*room,RISE*room,.74);
    const shadow=ctx.createLinearGradient(0,y,extension*span*.50,y+extension*span*.50*span*(EDGE-FACE)/(RISE*room));
    shadow.addColorStop(0,"#090707cf");shadow.addColorStop(.64,"#110e0909");
    ctx.fillStyle=shadow;ctx.fill();ctx.restore();
  }
  ledge(retreat[0],retreat[2]);ledge(cutBounds[0],reach);
  ctx.globalCompositeOperation="destination-out";
  wash(0,.38,[[0,"#000"],[.46,"#0007"],[1,"#0000"]]);
  ctx.restore();
}
