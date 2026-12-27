
export function inventory(lock,prod=false){
  if(![2,3].includes(lock?.lockfileVersion)||!lock.packages||typeof lock.packages!=='object'||Array.isArray(lock.packages))
    throw Error('Choose an npm package-lock.json v2 or v3 with a packages map.');
  const found=new Map();
  let skipped=0;
  // Treat ambiguous provenance conservatively, even when a duplicate is dev-only.
  const localOnly=new Set();
  for(const [path,p] of Object.entries(lock.packages)){
    if(!/(^|\/)node_modules\//.test(path))continue;
    const actual=path.split(/(?:^|\/)node_modules\//).pop();
    const name=p?.name??actual,version=p?.version;
    if(typeof name!=='string'||typeof version!=='string')continue;
    if((p.private!==undefined&&p.private!==false)||p.link||name!==actual||
       !/^[a-z0-9][a-z0-9._~-]*$/.test(name)||
       p.resolved!=='https://registry.npmjs.org/'+name+'/-/'+name+'-'+version+'.tgz')
      localOnly.add(name+'@'+version);
  }
  for(const [path,p] of Object.entries(lock.packages)){
    if(!/(^|\/)node_modules\//.test(path)||prod&&p?.dev===true)continue;
    const name=p?.name??path.split(/(?:^|\/)node_modules\//).pop(),version=p?.version;
    if(p?.link||typeof name!=='string'||name.length>214||!/^(@[a-z0-9][\w.~-]*\/)?[a-z0-9._~-][\w.~-]*$/i.test(name)
      ||typeof version!=='string'||!/^\d[\w.+~-]{0,63}$/.test(version)){skipped++;continue}
    const id=name+'@'+version;
    const row=found.get(id)??{name,version,labels:new Set(),dev:true};
    row.labels.add(typeof p.license==='string'&&p.license.trim()?p.license.trim().slice(0,250):'Missing');
    row.dev=row.dev&&p.dev===true;
    found.set(id,row);
  }
  const rows=Array.from(found.values(),r=>{
    const license=Array.from(r.labels).sort().join(' / ');
    const status=r.labels.size>1?'Mixed records':license==='Missing'?'Missing':/\b(?:AGPL|LGPL|GPL|MPL|EPL|SSPL|BUSL|UNLICENSED)\b/i.test(license)?'Review label':'Declared';
    return {name:r.name,version:r.version,license,status,dev:r.dev,localOnly:localOnly.has(r.name+'@'+r.version)};
  });
  rows.sort((a,b)=>Number(a.status==='Declared')-Number(b.status==='Declared')||a.name.localeCompare(b.name)||a.version.localeCompare(b.version));
  return {rows,skipped};
}
export function toCSV(rows){
  function cell(x){
    let s=String(x).replace(/[\x00-\x1f]/g,' ');
    if(/^\s*[=+@-]/.test(s))s="'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  }
  return ['package,version,license,status,devOnly',...rows.map(r=>[r.name,r.version,r.license,r.status,r.dev].map(cell).join(','))].join('\r\n')+'\r\n';
}
export function batch(rows){
  if(!rows.length||rows.length>50)throw Error('Select 1–50 versions.');
  if(rows.some(r=>r.localOnly!==false))throw Error('Local-only packages cannot be included. Select unscoped packages with standard public npm tarball URLs.');
  return {packages:rows.map(({name,version})=>({ecosystem:'npm',name,version}))};
}
