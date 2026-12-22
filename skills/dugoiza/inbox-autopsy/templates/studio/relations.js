const relationIndex=new Map();
function recordRelation(a,b,method,topic=""){
  if(a===b||!Number.isFinite(times[a])||!Number.isFinite(times[b]))return;
  if(!relationIndex.has(a))relationIndex.set(a,new Map());
  const list=relationIndex.get(a),prior=list.get(b);
  const direct=method==="reply"||!!prior?.direct;
  const rank={terms:1,model:2,reply:3,agent:4,demo:4};
  if(!prior||rank[method]>=rank[prior.method])list.set(b,{id:b,method,topic,direct});
  else if(direct)prior.direct=true;
}
for(const [a,b,k] of archive.edges){
  if(k)for(const [x,y] of [[a,b],[b,a]])recordRelation(x,y,"reply");
}
for(const [a,b,label,method] of archive.topics||[]){
  recordRelation(a,b,method,label);recordRelation(b,a,method,label);
}
function related(id){
  if(id==null||state.private)return [];
  const links=relationIndex.get(id);
  if(!links)return [];
  const next=DATA.reviews&&reviewFor(id)?.links?.[0]?.key;
  const rank=r=>(next&&letter(r.id).key===next?200:id===state.followed?.to&&state.followed.from===r.id?100:0)+({agent:16,demo:16,model:6,reply:11,terms:2}[r.method]||0)+
    (Math.abs(times[id]-times[r.id])>31536e6?5:0);
  return [...links.values()].sort((a,b)=>rank(b)-rank(a)||
    Math.abs(times[id]-times[b.id])-Math.abs(times[id]-times[a.id]));
}
function reason(r,id=state.id){
  if(r.direct||r.method==="reply"){
    const title=times[r.id]<times[id]?"Ответ на письмо":"Прямой ответ";
    return r.method==="agent"?title+" · тема ИИ":title;
  }
  return {demo:"Связь в демо",agent:"Связь по теме · ИИ",model:"Похожий смысл · ИИ",terms:"Общие слова"}[r.method]||"Общая тема";
}
function linkDate(id){
  return new Date(times[id]).toLocaleDateString(studioLanguage(),{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
}
function followLink(id){
  state.followed={from:state.id,to:id};
  if(state.drawer)closeDrawer();
  if(!letterDepth.has(id)){state.level=0;layers=calendar()}
  focusLetter(id);
}
function deflection(id){
  const target=related(id)[0];
  if(!target)return 0;
  const days=(times[target.id]-times[id])/864e5;
  return Math.sign(days)*Math.min(.52,.074+.042*Math.log2(1+Math.abs(days)));
}
let featured;
function discoveries(){
  if(state.private)return [];
  if(featured)return featured;
  const choices=[];
  for(const [a,links] of relationIndex)for(const {id:b,method,topic,direct} of links.values()){
    if(times[a]>times[b]||times[a]===times[b]&&a>b)continue;
    const score=({agent:100,demo:100,reply:44,model:38,terms:26}[method]||0)+
      Math.min(14,Math.log2(1+(times[b]-times[a])/864e5))+(byLetter.has(a)?6:0);
    choices.push({a,b,method,topic,direct,score});
  }
  choices.sort((a,b)=>b.score-a.score||a.a-b.a);
  const used=new Set();featured=[];
  for(const c of choices){
    if(used.has(c.a)||used.has(c.b))continue;
    featured.push(c);used.add(c.a);used.add(c.b);
    if(featured.length===3)break;
  }
  return featured;
}
function firstDiscovery(){
  if(!state.private&&DATA.focus){
    const index=archive.letters?.findIndex((r,i)=>letter(i).key===DATA.focus);
    if(Number.isFinite(times[index])){
      const primary=related(index)[0];
      if(primary)state.followed={from:primary.id,to:index};
      return index;
    }
  }
  const pick=discoveries()[0];
  if(pick)state.followed={from:pick.b,to:pick.a};
  return pick?.a??DATA.findings[0]?.evidence[0]?.index??0;
}
function intervalOf(a,b){
  const diff=Math.abs(times[a]-times[b]),d=Math.floor(diff/864e5);
  if(!d)return "В тот же день";
  const years=Math.floor(d/365.2425);
  const n=years||d;
  const variants=years?["год","года","лет"]:["день","дня","дней"];
  const word=n%100>=11&&n%100<=14?variants[2]:variants[n%10===1?0:[2,3,4].includes(n%10)?1:2];
  return (times[b]>=times[a]?"Спустя ":"")+n+" "+word+(times[b]<times[a]?" назад":"");
}
function reviewFor(i){
  return !state.private&&!DATA.anonymous&&i!=null?DATA.reviews?.[letter(i).key]:null;
}
function relationProof(a,b){
  const forward=reviewFor(a)?.links?.find(l=>l.key===letter(b).key);
  if(forward)return forward;
  const other=reviewFor(b);
  const reverse=other?.links?.find(l=>l.key===letter(a).key);
  return reverse?{reason:reverse.reason,quote:other.quote}:null;
}
