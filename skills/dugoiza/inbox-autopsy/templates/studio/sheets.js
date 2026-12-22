const responseCounts=new Uint32Array(count);
for(const [a,b,confirmed] of archive.edges)if(confirmed)responseCounts[a]++;
function responseLabel(ids){
  const n=ids.reduce((s,i)=>s+responseCounts[i],0);
  return n+" "+((n%100<11||n%100>14)&&n%10===1?"ответ":(n%100<11||n%100>14)&&[2,3,4].includes(n%10)?"ответа":"ответов");
}
function makeCut(){
  if(!state.chosen||state.id==null||!state.selection.size)return null;
  let first=Infinity,last=-1,length=0;
  const size=state.selection.size;
  for(const id of state.selection){
    first=Math.min(first,id);last=Math.max(last,id);length+=size===1?ledgeLength(id):bodySize(id);
  }
  return {first,last,continuous:last-first+1===size,curve:size===1?deflection(first):0,
    weight:size===1?length:clamp(.35*length/size+.14+.068*Math.log2(size))};
}
function selectMail(ids,anchor=ids.at(-1)){
  ids=ids.filter(i=>Number.isFinite(times[i])).sort((a,b)=>a-b);
  if(ids.some(i=>!matches(i)))state.filter=0;
  if(!ids.length){pick(null,null);return}
  if(!ids.includes(anchor))anchor=ids.at(-1);
  setDate(anchor);
  const first=letter(ids[0]).date,last=letter(ids.at(-1)).date;
  const level=first.slice(0,4)!==last.slice(0,4)?0:first.slice(5,7)!==last.slice(5,7)?1:2;
  if(level<state.level||!layers.some(l=>l.ids.includes(anchor))){
    state.level=Math.min(state.level,level);layers=calendar();
  }
  pick(layers.find(l=>l.ids.includes(anchor)),anchor,ids);
}
function stepLetter(step){
  const origin=state.id??layers.find(l=>l.total)?.ids[0]??0;
  for(let i=origin+step;i>=0&&i<count;i+=step){
    if(matches(i)&&Number.isFinite(times[i])){focusLetter(i);return}
  }
}
function addSheet(i,range,toggle){
  if(!Number.isInteger(i)||!matches(i))return;
  const current=new Set(state.selection);
  if(range&&state.id!=null){
    for(let j=Math.min(i,state.id);j<=Math.max(i,state.id);j++)if(matches(j))current.add(j);
  }else if(toggle){
    if(current.has(i))current.delete(i);else current.add(i);
  }else {current.clear();current.add(i)}
  selectMail([...current].sort((a,b)=>a-b),i);
}
function sheetColor(i){return raw[16*i+14]&2?"#ff8e9b":inks[Minerals.primary(i)]}
function character(i){return raw[i*16+14]&64?"Черновик":raw[i*16+14]&2?"Карантин":names[Minerals.primary(i)]==="Все"?"Переписка":names[Minerals.primary(i)]}
function peek(target,x,y,from){
  const tip=el("peek"),id=target?.id;
  tip.hidden=id==null||target.linked||state.selection?.has(id)&&from==null;
  if(tip.hidden)return;
  const r=letter(id);
  tip.style.setProperty("--sheet",sheetColor(id));
  const side=scene.small?x+18:Math.max(x+18,scene.span*(EDGE+reach+.036));
  tip.style.left=clamp(side,12,stage.clientWidth-255)+"px";
  tip.style.top=clamp(scene.small&&y>136?y-128:y+14,8,scene.room-133)+"px";
  const label=state.private?"Письмо № "+(id+1):r.subject||"Без темы";
  const title=label.length>44?label.slice(0,43)+"…":label;
  let n=0;
  if(from!=null)for(let j=Math.min(from,id);j<=Math.max(from,id);j++)if(matches(j))n++;
  const nwords=state.private?null:archive.word_counts?.[id];
  const link=related(id)[0];
  const words=nwords==null?"":fmt(nwords)+" сл.";
  const direction=link?(times[link.id]>times[id]?"↗ ":"↘ ")+linkDate(link.id):"";
  tip.textContent=from!=null?"Выбрать · "+n:
    character(id)+" · "+new Date(r.date).toLocaleDateString(studioLanguage(),{timeZone:"UTC"})+"\n"+title+"\n"+[words,responseLabel([id]),direction].filter(Boolean).join(" · ");
}
