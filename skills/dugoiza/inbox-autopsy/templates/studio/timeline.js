let labels=[],axisLayers;
function layoutAxis(scene){
  const {width:w,small,room}=scene;
  const x=scene.span*RAIL;
  const period=el("period");
  period.style.left=Math.max(7+period.offsetWidth,x-(small?8:clamp(w*.020,17,42)+12))+"px";

  const axis=el("timeline");
  axis.style.setProperty("--rail",x+"px");
  axis.style.height=room+"px";
  const active=layers.indexOf(state.chosen);
  const chosenDepth=l=>l!==state.chosen||!state.cut?depthOf(l.mid):
    state.cut.continuous&&state.cut.first>=l.ids[0]&&state.cut.last<=l.ids.at(-1)?
    (bounds(state.cut.first)[1]+bounds(state.cut.last)[0])*.5:letterDepth.get(state.id);
  const position=l=>traceY(chosenDepth(l),RAIL)*room;
  const bottom=small?room-40:Math.max(50,room-Math.max(128,scene.h*.04+103));
  const below=small?43:68,above=small?31:46;
  const order=layers.filter(l=>l.total||l===state.chosen).reverse();
  const anchor=order.indexOf(state.chosen),last=order.length-1;
  const upper=small?18:31,lower=bottom+(small?12:29);
  const pitch=(bottom-upper-above-below)/Math.max(1,last-2);
  const space=last<3?34:clamp(Math.floor(pitch),small?25:26,small?29:34);
  const pack=anchor>=0&&upper+space*last+below+above-2*space<=bottom;
  const packedY=active<0?-200:clamp(position(state.chosen),
    pack&&anchor>0?upper+(anchor-1)*space+above:upper,
    pack&&anchor<last?lower-(last-anchor-1)*space-below:Math.max(upper,bottom));
  if(zoomTransit&&zoomTransit.rail==null)zoomTransit.rail=previousRail??packedY;
  const middle=zoomTransit?mix(zoomTransit.rail,packedY,smooth(0,1,zoomTransit.progress)):packedY;
  previousRail=middle;
  if(active>=0&&!state.searchHits)scene.axisJoin={x,y:middle,t:chosenDepth(state.chosen)};
  const yValues=new Map();
  if(pack){
    let y=middle;
    for(let j=anchor-1;j>=0;j--){
      y=clamp(position(order[j]),upper+j*space,y-(j===anchor-1?above:space));
      yValues.set(order[j],y);
    }
    y=middle;
    for(let j=anchor+1;j<=last;j++){
      y=clamp(position(order[j]),y+(j===anchor+1?below:space),lower-(last-j)*space);
      yValues.set(order[j],y);
    }
  }
  let prev=-90;
  for(let j=layers.length-1;j>=0;j--){
    const l=layers[j],b=labels[j],here=l===state.chosen;
    const y=here?middle:yValues.get(l)??position(l);
    const crowded=y>middle?y-middle<below:middle-y<above;
    b.hidden=!here&&(!l.total||!pack&&(y<13||y>lower||crowded||y-prev<space));
    b.setAttribute("aria-pressed",here);
    b.style.opacity=here||!zoomTransit?"":String(smooth(.16,.84,zoomTransit.progress));
    if(b.hidden)continue;
    if(here)period.style.top=(y+(small?11:24))+"px";
    b.style.height=(here?32:Math.min(32,space))+"px";
    b.style.top=y+"px";b.style.left=x+"px";
    prev=y;
  }
}
let previousRail;
function rebuildAxis(){
  if(axisLayers===layers)return;
  axisLayers=layers;
  const scale=el("scale-label");
  scale.hidden=!state.level;
  scale.textContent=[null,String(state.year),months[state.month-1].slice(0,3)+" "+state.year][state.level];
  const axis=el("timeline");
  axis.replaceChildren();
  labels=layers.map(l=>{
    const b=document.createElement("button");
    b.textContent=state.level===1?l.label.slice(0,3):l.label;
    b.setAttribute("aria-label",l.label+", "+l.total+" "+noun(l.total));
    b.onclick=()=>selectLayer(l);b.ondblclick=()=>zoom(state.level+1);
    axis.prepend(b);
    return b;
  });
}
let storyFade;
function story(){
  const l=state.chosen,i=state.id;
  const card=el("story");
  card.hidden=!l;
  el("rest").hidden=!!l||!layers.length;
  el("period").hidden=!l;

  state.link=null;
  if(!l){
    MailReader.preview(null);
    el("excerpt").textContent="";
    return;
  }
  storyFade?.cancel();
  if(renderer&&!reduce.matches)storyFade=el("headline").animate(
    [{opacity:.72,transform:"translateY(3px)"},{opacity:1,transform:"translateY(0)"}],
    {duration:180,easing:"cubic-bezier(.2,.8,.2,1)"});
  const r=i==null?null:letter(i);
  el("distribution").replaceChildren();el("distribution").hidden=true;
  el("detail-zoom").hidden=true;
  const f=byLetter.get(i)?.find(v=>!state.filter||v.vein===modes[state.filter]);
  const chain=f&&(DATA.causal_chains||[]).find(c=>c.finding_id===f.id && c.steps[0]?.index===i);
  const choices=related(i),primary=choices[0],group=state.selection.size>1;
  const accent=state.filter||r?.primary||0;
  stage.style.setProperty("--accent",r?sheetColor(i):inks[accent]);
  const visible=state.filter?l.ids.filter(i=>matches(i)):l.ids,n=visible.length;
  const here=visible.indexOf(i)+1;
  const position=fmt(here)+" / "+fmt(n);
  for(const [key,step] of [["prev",-1],["next",1]]){
    const control=el(key);
    control.disabled=state.periodMode&&!adjacentPeriod(step);
    const label=state.periodMode?(step<0?"Предыдущий период":"Следующий период"):
      (step<0?"Предыдущее письмо":"Следующее письмо");
    control.setAttribute("aria-label",label);
    control.title=label+(step<0?" (↓)":" (↑)");
  }
  el("nearby").hidden=group||n<2||!here;
  el("nearby").textContent=position;
  el("nearby").setAttribute("aria-label","Письма рядом · "+here+" из "+n);
  el("eyebrow").textContent=r?[character(i),state.filter&&state.filter!==r.primary?names[state.filter]:""].filter(Boolean).join(" · "):names[accent];
  if(r)el("eyebrow").prepend(mineral(accent));
  el("eyebrow").toggleAttribute("data-original",!group&&Minerals.customName(accent));
  let title=state.private?"Письмо № "+(i+1):r?.subject||"Без темы";
  if(chain?.word_count&&!state.private){
    const k=chain.word_count;
    const words=k%100>=11&&k%100<=14?"слов":({1:"слово",2:"слова",3:"слова",4:"слова"}[k%10]||"слов");
    title=k+" "+words+", с которых всё началось";
  }
  const discovery=primary?.method==="agent"&&times[primary.id]>times[i]&&primary.topic&&state.followed?.to===i;
  if(discovery)title=primary.topic;
  const review=!group&&reviewFor(i);
  if(review?.title)title=review.title;
  card.classList.toggle("reviewed",!!review);
  el("headline").toggleAttribute("data-original",!!r&&!group&&!state.private);
  el("excerpt").toggleAttribute("data-original",!!r&&!group&&!state.private);
  el("headline").dataset.length=title.length>86?"long":title.length>54?"medium":"short";
  el("headline").textContent=r?title:l.total?"Нет совпадений":"Писем нет";
  const date=r?new Date(r.date).toLocaleDateString(studioLanguage(),{timeZone:"UTC",day:"numeric",month:"long",year:"numeric"}):"";
  el("when").textContent=r?date+(state.level===2&&!DATA.anonymous?" · "+r.date.slice(11,16)+" UTC":""):l.label;
  el("excerpt").textContent="";
  MailReader.preview(r&&!group?r:null,review);
  card.classList.toggle("has-link",!!primary&&!group);
  el("read").textContent=f&&!review&&!discovery?(chain?"Проследить цепочку":"Открыть находку"):"Открыть письмо";
  el("task").hidden=!r||state.private;
  el("read").hidden=!r;
  el("read").onclick=()=>f&&!review&&!discovery?openDrawer("finding",f):openDrawer("letter",i);
  const period=el("period");
  const indexed=!group&&here&&n>1;
  period.classList.toggle("indexed",!!indexed);
  period.textContent=indexed?position:n?fmt(n)+" "+noun(n):"Все категории";
  period.setAttribute("aria-label",indexed?"Письма рядом · "+here+" из "+n:period.textContent);
  period.title=n?"Письма за период":"Все категории";
  period.onclick=()=>n?openPeriod():filterBy(0);
  el("tools").hidden=!r;
  state.link=primary;
  el("relations").hidden=!primary||group;
  if(primary&&!group){
    const dest=primary.id;
    const linked=el("linked");
    const topic=primary.topic?.replace(/^Тема[: ]+/, "");
    linked.replaceChildren();
    const label=document.createElement("span");
    const interval=document.createElement("em");
    interval.textContent=intervalOf(i,dest)+" · ";
    label.append(interval,linkDate(dest)+" · "+reason(primary));
    const subject=document.createElement("strong");
    subject.textContent=letter(dest).subject||topic||"Без темы";
    if(review){
      label.textContent=linkDate(i)+"  →  "+linkDate(dest);
      linked.append(label);
    }else linked.append(label,subject);
    linked.style.setProperty("--dest",sheetColor(dest));
    linked.setAttribute("aria-label","Перейти к письму · "+linkDate(dest)+" · "+reason(primary));
    linked.title=primary.topic||letter(dest).subject||"Открыть связанное письмо";
    linked.onclick=()=>followLink(dest);
    el("all-links").textContent=(review?"Почему связаны":"Все связи")+" · "+choices.length;
    el("all-links").onclick=()=>openDrawer("relations",i);
  }
  el("replies").textContent=r&&!primary&&!group&&responseCounts[i]?responseLabel([...state.selection]):"";
  if(state.selection.size>1){
    const size=state.selection.size;
    el("eyebrow").textContent=state.periodMode?new Date(times[i]).toLocaleDateString(studioLanguage(),
      {timeZone:"UTC",year:"numeric",month:state.level?"long":undefined,day:state.level===2?"numeric":undefined}):"Выделено";
    el("headline").dataset.length="short";
    el("headline").textContent=fmt(size)+" "+studioT(noun(size));
    const ids=[...state.selection];
    el("replies").textContent="";
    const dateOf=j=>new Date(times[j]).toLocaleDateString(studioLanguage(),{timeZone:"UTC"});
    el("when").textContent=dateOf(ids[0])+" — "+dateOf(ids.at(-1));
    el("excerpt").textContent="";
    const dist=el("distribution");dist.hidden=false;
    const parts=Array(names.length).fill(0);
    for(const id of ids)parts[Minerals.primary(id)]++;
    const chart=document.createElement("div");dist.append(chart);
    for(const [j,n] of parts.entries()){
      if(!n)continue;
      const strip=document.createElement("i");chart.append(strip);
      strip.style.background=inks[j];strip.style.flex=n;
      const name=j?names[j]:"Переписка";
      strip.title=name+" · "+fmt(n);
      const label=document.createElement("span");
      label.toggleAttribute("data-original",Minerals.customName(j));
      label.style.setProperty("--swatch",inks[j]);label.append(mineral(j),strip.title);dist.append(label);
    }
    const expand=el("detail-zoom");
    expand.hidden=state.level>=2;
    expand.textContent=state.level?"Показать дни":"Показать месяцы";
    expand.onclick=()=>zoom(state.level+1);
    el("read").textContent="Открыть выборку";el("read").onclick=openSelection;
  }
}
function openSelection(){
  openDrawer("period",{ids:[...state.selection],label:"Выбранные письма"});
}
