const pristine = document.documentElement.cloneNode(true);
pristine.querySelector("#autopsy-payload").textContent="";
pristine.querySelectorAll('script[id^="ia-"]').forEach(node=>node.remove());
function saveAnonymous(){
  if(document.readyState==="loading"){
    document.addEventListener("DOMContentLoaded",saveAnonymous,{once:true});
    return;
  }
  const binary=raw.slice(),records=new DataView(binary.buffer);
  for(let i=0;i<count;i++){
    records.setBigUint64(16*i,BigInt(i+1),true);
    const seconds=records.getUint32(16*i+8,true);
    records.setUint32(16*i+8,Math.floor(seconds/86400)*86400,true);
  }
  const chunks=[];
  for(let i=0;i<binary.length;i+=8192)chunks.push(String.fromCharCode(...binary.subarray(i,i+8192)));
  const coverage={};
  for(const key of ["discovered","indexed_unique","duplicates","undated","failed","limited","complete"]){
    const value=archive.coverage[key];
    if(typeof value==="boolean"||Number.isSafeInteger(value))coverage[key]=value;
  }
  const safe={
    anonymous:true,schema_version:2,
    stratigraphy:{index:btoa(chunks.join("")),coverage,
      months:archive.months.map(({year,month,total,offset})=>({year,month,total,offset})),
      edges:archive.edges.map(([a,b,k])=>[Number(a),Number(b),Number(k)])},
    findings:DATA.findings.map(f=>({vein:modes.slice(0,6).includes(f.vein)?f.vein:"",category:showDrawer.safeCategoryId(f.category),
      evidence:f.evidence.map(ev=>({index:Number(ev.index)}))}))
  };
  const doc=pristine.cloneNode(true);
  doc.querySelector("body").append(el("mineral-textures").cloneNode(true));
  doc.querySelector("#autopsy-payload").textContent=JSON.stringify(safe).replaceAll("<","\\u003c");
  const blob=new Blob(["<!doctype html>\n",doc.outerHTML],{type:"text/html;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download="archive-anonymous.html";a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function togglePrivacy(){
  MailReader.clear();
  state.private=!state.private;
  if(state.private&&!state.drawer){
    const panel=el("drawer");
    panel.replaceChildren();panel.hidden=true;
  }
  if(state.drawer?.mode==="minerals")closeDrawer();
  Minerals.privacyChanged();buildFilters();sectionImage=null;
  el('search').value='';state.searchHits=null;
  if(state.drawer)openDrawer(state.drawer.mode,state.drawer.mode==="agent"?"":state.drawer.arg);
  refresh();
  document.dispatchEvent(new Event("privacychange"));
}
