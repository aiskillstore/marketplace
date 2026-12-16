const el = id => document.getElementById(id);
const DATA = JSON.parse(el("autopsy-payload").textContent);
const archive = DATA.stratigraphy;
const raw = Uint8Array.fromBase64?Uint8Array.fromBase64(archive.index):Uint8Array.from(atob(archive.index),c=>c.charCodeAt(0));
const view = new DataView(raw.buffer);
const count = raw.length/16;
const times = new Float64Array(count).fill(NaN);
const names = ["Все","С чего началось","Счета и оплаты","Люди и знакомства","Идеи и проекты","Рассылки"];
const modes = ["archive","detonators","money","synchronicity","knowledge","spam"];
const inks = ["#ccdeee","#f3c368","#6fdfb2","#7cd8fc","#b8a0ff","#879ab8"];
const months = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
const state = {private:!!DATA.anonymous,level:0,filter:0,year:0,month:1,day:1,chosen:null,id:null,drawer:null,periodMode:false};
const fmt = n => n.toLocaleString(studioLanguage());
const noun = n => (n%100>=11 && n%100<=14)?"писем":({1:"письмо",2:"письма",3:"письма",4:"письма"}[n%10]||"писем");
const byLetter = new Map();
for(const f of DATA.findings) for(const ev of f.evidence){
  if(!byLetter.has(ev.index)) byLetter.set(ev.index,[]);
  byLetter.get(ev.index).push(f);
}
for(const m of archive.months){
  const start = Date.parse(String(m.year).padStart(4,"0")+"-"+String(m.month).padStart(2,"0")+"-01T00:00:00Z");
  for(let i=m.offset;i<m.offset+m.total;i++) times[i]=start+view.getUint32(i*16+8,true)*1000;
}
function letter(i){
  const [sender,subject,snippet,link]=archive.letters?.[i]||[];
  return {id:i,key:view.getBigUint64(i*16,true).toString(16).padStart(16,"0"),
    date:isNaN(times[i])?"":new Date(times[i]).toISOString(),
    primary:Minerals.primary(i),mask:raw[i*16+13],flags:raw[i*16+14],score:raw[i*16+15],
    sender,subject,snippet,link};
}
function matches(i,filter=state.filter){
  return Minerals.matches(i,filter);
}
function setDate(i){
  const d=new Date(times[i]);
  state.year=d.getUTCFullYear();state.month=d.getUTCMonth()+1;state.day=d.getUTCDate();
}
function randomUnit(n){
  let x=Math.imul(n^0x9e3779b9,0x85ebca6b);
  x=Math.imul(x^x>>>16,0xc2b2ae35);
  return ((x^x>>>13)>>>0)/4294967296;
}
let layers=[],years=[];
function calendar(){
  const {year,month,level}=state;
  const first=archive.months[0]?.year,last=archive.months.at(-1)?.year;
  if(first===undefined) return [];
  const size=[last-first+1,12,new Date(Date.UTC(year,month,0)).getUTCDate()][level];
  const result=Array.from({length:size},(_,k)=>{
    const value=level?k+1:first+k;
    const label=[String(value),months[k],String(value).padStart(2,"0")][level];
    return {value,label,ids:[],threads:0,seed:level===0?value:year*400+(level===1?value*32:month*32+value)};
  });
  for(const m of archive.months){
    if(level && year!==m.year || level===2 && month!==m.month) continue;
    if(!level)result[m.year-first].threads=archive.threads?.[m.year]||0;
    if(level===1)result[m.month-1].threads=m.active_threads||0;
    for(let i=m.offset;i<m.offset+m.total;i++){
      const day=Math.floor(view.getUint32(i*16+8,true)/86400);
      result[[m.year-first,m.month-1,day][level]].ids.push(i);
    }
  }
  const max=Math.log1p(Math.max(1,...result.map(l=>l.ids.length)));
  let weight=0;
  for(const l of result){
    l.total=l.ids.length;
    l.density=Math.log1p(l.total)/max;
    l.weight=l.total?.25+.75*l.density:.085;
    weight+=l.weight;
    const shares=Array(names.length).fill(0),days=new Set();
    let urgent=0,quarantine=0;
    for(const id of l.ids){
      days.add(Math.floor(times[id]/86400000));
      shares[Minerals.primary(id)]++;
      urgent+=raw[16*id+14]&1;
      quarantine+=(raw[16*id+14]>>1)&1;
    }
    l.shares=shares.map(n=>n/(l.total||1));
    l.urgent=urgent/(l.total||1);l.quarantine=quarantine/(l.total||1);
    l.activity=Math.min(1,days.size/[240,25,1][level]);
    l.dialogs=Math.min(1,Math.log1p(l.threads||l.total)/5);
  }
  let y=-2.9;
  for(const l of result){
    l.bottom=y;y+=5.28*l.weight/weight;l.top=y;l.mid=(y+l.bottom)/2;
  }
  if(!level)years=result;
  else{
    const parent=years.find(l=>l.value===year);
    if(parent?.total){
      const pitch=(parent.top-parent.bottom)/parent.total;
      let start=level===2?parent.ids.findIndex(i=>new Date(times[i]).getUTCMonth()+1===month):0;
      for(const l of result){
        l.bottom=parent.bottom+start*pitch;
        start+=l.total;
        l.top=parent.bottom+start*pitch;
        l.mid=(l.bottom+l.top)/2;
      }
    }
  }
  return result;
}
function preferred(l){
  let best=null,score=-1;
  for(const i of l.ids){
    if(!matches(i))continue;
    const s=raw[i*16+15]+(byLetter.has(i)?65:0)+(state.filter&&raw[i*16+12]===state.filter?400:0);
    if(s>score){score=s;best=i}
  }
  return best;
}
function pick(l,id=preferred(l),ids=id==null?[]:[id],period=false){
  const step=!period&&!state.periodMode&&state.id!=null&&id!=null&&Math.abs(id-state.id)===1&&state.selection?.size===1&&ids.length===1;
  const changed=state.id!==id||state.selection?.size!==ids.length||state.periodMode!==period;
  if(changed)beginSlide(step,id,period);
  state.periodMode=period&&id!=null;
  state.chosen=l;state.id=id;
  state.selection=new Set(ids);
  if(id!=null)setDate(id);
  if(l)state[["year","month","day"][state.level]]=l.value;
  state.cut=makeCut();
  if(changed){
    pull.x=reduce.matches?1:.001;pull.v=step?1.65:0;orbit.x=orbit.v=0;
  }
  refresh();
}
function focusLetter(id){
  if(!Number.isFinite(times[id]))return;
  if(!matches(id))state.filter=0;
  setDate(id);
  if(!layers.some(l=>l.ids.includes(id)))layers=calendar();
  pick(layers.find(l=>l.value===[state.year,state.month,state.day][state.level]),id);
}
function zoom(level){
  if(!layers.length||level<0||level>2)return;
  if(level===state.level){
    if(state.chosen) openPeriod();
    return;
  }

  if(state.id==null&&level>state.level){
    const id=preferred(state.chosen||{ids:[]})??layers.map(preferred).find(i=>i!=null);
    if(id==null)return;
    setDate(id);
  }
  state.level=level;
  layers=calendar();
  const l=layers.find(l=>l.value===[state.year,state.month,state.day][level])||layers[0];
  if(state.periodMode)selectLayer(l,state.id);
  else pick(l,l.ids.includes(state.id)?state.id:preferred(l));

}
function openPeriod(){
  const l=state.chosen;
  if(!l)return;
  const label=[l.label, l.label+" "+state.year, l.label+" · "+months[state.month-1]+" "+state.year][state.level];
  selectLayer(l);
  openDrawer("period",{label,ids:[...state.selection]});
}
