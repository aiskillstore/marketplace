const Minerals = (() => {
  const stones = ['amber','malachite','aquamarine','amethyst','obsidian'];
  const colors = ['#E5AC60','#5DAD91','#70BCD0','#BC96D7','#99879E'];
  const stoneNames = ['Янтарь','Малахит','Аквамарин','Аметист','Обсидиан'];
  const textures = ['agate','slate','quartz'];
  const builtins = modes.slice(1).map((id,i)=>({
    id,name:['Истоки','Финансы','Люди','Проекты','Рассылки'][i],mineral:stones[i],color:colors[i],
    material:['agate','agate','quartz','quartz','slate'][i],enabled:true,
    description:'',sender:'',terms:[],from:'',to:'',keys:[]
  }));
  const string = value=>typeof value==='string'?value:'';
  const strings = value=>Array.isArray(value)?value.filter(v=>typeof v==='string'):[];
  function normalized(p){
    if(!p||typeof p!=='object'||Array.isArray(p)||('groups' in p&&!Array.isArray(p.groups)))throw Error('profile');
    const map=new Map(builtins.map(g=>[g.id,{...g}]));
    for(const g of p.groups||[]){
      if(!g||typeof g.id!=='string'||!g.id.trim()||g.id==='archive')throw Error('group id');
      const base=map.get(g.id)||{...builtins[0],id:g.id,name:g.id};
      map.set(g.id,{...base,name:string(g.name).trim()||base.name,
        mineral:stones.includes(g.mineral)?g.mineral:base.mineral,
        material:textures.includes(g.material)?g.material:base.material,
        color:/^#[0-9a-f]{6}$/i.test(g.color)?g.color:base.color,enabled:g.enabled!==false,
        description:string(g.description),sender:string(g.sender),terms:strings(g.terms).map(t=>t.trim()).filter(Boolean),
        from:string(g.from),to:string(g.to),keys:strings(g.keys).filter(k=>/^[0-9a-f]{16}$/.test(k))});
    }
    return {...p,request:string(p.request),groups:[...map.values()]};
  }
  let archiveHash=2166136261;
  for(let i=0;i<count;i++)for(let j=0;j<8;j++)archiveHash=Math.imul(archiveHash^raw[16*i+j],16777619);
  const baseProfile=JSON.stringify(DATA.profile||{});
  const storage='inbox-autopsy:minerals:v7:'+count+':'+(archiveHash>>>0).toString(16);
  let profile=normalized(DATA.anonymous?{}:DATA.profile||{});
  if(!DATA.anonymous&&!DATA.showcase)try{
    const saved=localStorage.getItem(storage);
    if(saved){const record=JSON.parse(saved);if(record.base===baseProfile)profile=normalized(record.profile)}
  }catch{}
  const groups=()=>state.private||DATA.anonymous?builtins:profile.groups;
  let memberships=[],primaryIndex=new Uint32Array(count);
  function rebuild(){
    const list=groups(), privateMode=state.private||DATA.anonymous;
    names.splice(1,Infinity,...list.map(g=>g.name));
    modes.splice(1,Infinity,...list.map(g=>g.id));
    inks.splice(0,Infinity,'#BDB3A5',...list.map(g=>g.color));
    if(state.filter>=names.length)state.filter=0;
    const rules=list.map(g=>({sender:g.sender.trim().toLowerCase(),terms:g.terms.map(t=>t.toLowerCase()),keys:new Set(g.keys)}));
    memberships=Array.from({length:count},(_,i)=>{
      const mask=raw[i*16+13],base=raw[i*16+12], result=[];
      const key=privateMode?'':view.getBigUint64(i*16,true).toString(16).padStart(16,'0');
      const review=privateMode?null:DATA.reviews?.[key];
      const row=privateMode?[]:archive.letters?.[i]||[];
      const sender=privateMode?'':[row[0],archive.senders?.[i]].join(' ').toLowerCase();
      const words=[row[1],row[2],review?.summary].filter(Boolean).join(' ').toLowerCase();
      const date=Number.isFinite(times[i])?new Date(times[i]).toISOString().slice(0,10):'';
      let custom=0;
      list.forEach((g,j)=>{
        if(!g.enabled)return;
        const r=rules[j];
        const matchedRule=(r.sender||r.terms.length||g.from||g.to)&&(!r.sender||sender.includes(r.sender))&&
          (!r.terms.length||r.terms.some(t=>words.includes(t)))&&(!g.from||date>=g.from)&&(!g.to||date&&date<=g.to);
        const assigned=r.keys.has(key)||Array.isArray(review?.groups)&&review.groups.includes(g.id)||matchedRule;
        if(assigned&&!custom)custom=j+1;
        if(assigned||j<5&&(mask&(1<<j)||base===j+1))result.push(j+1);
      });
      const inferred=!privateMode&&typeof MessageBrief!=="undefined"&&!(raw[i*16+14]&2)&&(base===0||base===5||base===4&&!(raw[i*16+14]&16))
        ?MessageBrief.theme(i):0;
      if(inferred&&list[inferred-1]?.enabled&&!result.includes(inferred))result.push(inferred);
      primaryIndex[i]=custom||(inferred&&result.includes(inferred)?inferred:result.includes(base)?base:result[0]||0);
      return result;
    });
  }
  function saveProfile(){
    if(state.private||DATA.anonymous)throw Error('private');
    try{localStorage.setItem(storage,JSON.stringify({base:baseProfile,profile}));return true}catch{return false}
  }
  function setLanguage(language,labels={}){
    if(state.private||DATA.anonymous)return false;
    profile={...profile,language,labels};
    return saveProfile();
  }
  function persist(){
    const stored=saveProfile();
    rebuild();document.dispatchEvent(new Event('mineralschange'));return stored;
  }
  function openEditor(id){if(!state.private&&!DATA.anonymous)openDrawer('minerals',{id})}
  function assign(id,keys){
    const group=groups().find(g=>g.id===id);
    if(!group||state.private||DATA.anonymous)return false;
    group.keys=[...new Set([...group.keys,...strings(keys).filter(k=>/^[0-9a-f]{16}$/.test(k))])];
    return persist();
  }
  function renderEditor(id){
    const wrap=document.createElement('section');wrap.className='rock-editor';
    if(state.private||DATA.anonymous)return wrap;
    const t=s=>window.studioT?.(s)||s;
    const add=(tag,parent=wrap,text='')=>{const e=document.createElement(tag);parent.append(e);if(text)e.textContent=t(text);return e};
    const label=(title,tag,parent)=>{const box=add('label',parent);add('span',box,title);const control=add(tag,box);control.setAttribute('aria-label',t(title));return control};
    const option=(select,value,text,personal=false)=>{const o=add('option',select);o.value=value;o.textContent=personal?text:t(text)};
    const action=(parent,title,fn)=>{const b=add('button',parent,title);b.type='button';b.onclick=fn;return b};
    const chooser=label('Группа','select',wrap);
    for(const g of groups())option(chooser,g.id,g.name,true);
    option(chooser,'','Новая группа');
    chooser.value=id===undefined?groups()[0].id:id;
    const form=add('form'),controls=add('div',form);controls.className='rock-fields';
    const name=label('Название','input',controls);name.required=true;name.maxLength=100;
    const stone=label('Порода','select',controls);stones.forEach((s,i)=>option(stone,s,stoneNames[i]));
    const color=label('Цвет','input',controls);color.type='color';
    const material=label('Материал','select',controls);textures.forEach((s,i)=>option(material,s,['Агат','Сланец','Кварц'][i]));
    const desc=label('Описание темы для ИИ','textarea',form);
    desc.maxLength=1000;
    const sender=label('Отправитель содержит','input',form);sender.maxLength=320;
    const terms=label('Любое из слов через запятую','input',form);
    const dates=add('div',form);dates.className='rock-fields';
    const from=label('С даты','input',dates),to=label('По дату','input',dates);from.type=to.type='date';
    const enabled=label('Использовать группу','input',form);enabled.type='checkbox';
    const request=label('Запрос для агента','textarea',form);
    request.maxLength=4000;
    const submit=add('button',form,'Применить');submit.type='submit';
    const status=add('p');status.setAttribute('role','status');
    const assignButton=action(form,'Применить к выбранным письмам',()=>{
      const keys=[...(state.selection||[])].map(i=>letter(i).key);
      if(keys.length)status.textContent=t(assign(chooser.value,keys)?'Письма добавлены в группу':'Применено на сеанс. Сохраните JSON.');
    });
    const show=()=>{
      assignButton.disabled=!chooser.value||!state.selection?.size;
      const g=groups().find(g=>g.id===chooser.value)||{...builtins[0],name:''};
      name.value=g.name;stone.value=g.mineral;color.value=g.color;material.value=g.material;
      desc.value=g.description;sender.value=g.sender;terms.value=g.terms.join(', ');from.value=g.from;to.value=g.to;
      enabled.checked=g.enabled;request.value=profile.request;status.textContent='';
    };
    chooser.onchange=show;show();
    stone.onchange=()=>color.value=colors[stones.indexOf(stone.value)];
    form.onsubmit=e=>{
      e.preventDefault();
      if(!name.value.trim()||from.value&&to.value&&from.value>to.value){status.textContent=t('Проверьте название и даты');return}
      const id=chooser.value||'group-'+crypto.randomUUID();
      const old=profile.groups.find(g=>g.id===id);
      const g={id,name:name.value.trim(),mineral:stone.value,color:color.value,material:material.value,description:desc.value,
        sender:sender.value.trim(),terms:terms.value.split(',').map(s=>s.trim()).filter(Boolean),from:from.value,to:to.value,
        enabled:enabled.checked,keys:old?.keys||[]};
      if(old)Object.assign(old,g);else{profile.groups.push(g);option(chooser,id,g.name,true)}
      chooser.value=id;assignButton.disabled=!state.selection?.size;chooser.selectedOptions[0].textContent=g.name;profile.request=request.value;
      status.textContent=t(persist()?'Настройки сохранены':'Применено на сеанс. Сохраните JSON.');
    };
    const files=add('div');files.className='rock-actions';
    action(files,'Сохранить JSON',()=>{
      const url=URL.createObjectURL(new Blob([JSON.stringify({profile},null,2)],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download='archive-profile.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
    const file=add('input',files);file.type='file';file.accept='.json,application/json';file.hidden=true;
    action(files,'Загрузить JSON',()=>file.click());
    file.onchange=async()=>{
      try{
        const json=JSON.parse(await file.files[0].text()),p=json.profile??json;
        if(!Array.isArray(p.groups)||state.private||DATA.anonymous)throw Error('invalid');
        const imported=normalized(p);profile=imported;
        const stored=persist();chooser.replaceChildren();for(const g of groups())option(chooser,g.id,g.name,true);
        option(chooser,'','Новая группа');show();status.textContent=t(stored?'Настройки загружены':'Применено на сеанс. Сохраните JSON.');
      }catch{status.textContent=t('Не удалось загрузить профиль')}
      file.value='';
    };
    return wrap;
  }
  rebuild();
  return {groups,primary:i=>state.filter&&memberships[i]?.includes(state.filter)?state.filter:primaryIndex[i]||0,matches:(i,f)=>!f||!!memberships[i]?.includes(f),
    idsFor:i=>(memberships[i]||[]).map(n=>groups()[n-1].id),openEditor,renderEditor,assign,
    customName:i=>i>0&&groups()[i-1]?.name!==builtins[i-1]?.name,
    setLanguage,privacyChanged:rebuild,profile:()=>state.private||DATA.anonymous?null:structuredClone(profile)};
})();
window.Minerals=Minerals;
function mineral(i){
  const g=Minerals.groups()[i-1], chip=document.createElement('span');
  chip.className='rock-icon rock-'+(g?.mineral||'stack');chip.setAttribute('aria-hidden','true');
  chip.style.setProperty('--rock',g?.color||'#838F9E');return chip;
}
