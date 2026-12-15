(()=>{
const data=@@DATA@@
const root=document.getElementById('catalog-demo'),q=s=>root.querySelector(s),pick=q('select')
const types=['all',...new Set(data.map(c=>c.type))]
for(const k of new Set(data.map(c=>c.origin)))pick.append(new Option(k,k))
let type='all',opened=new Set()
const add=(parent,tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;parent.append(el);return el}
function save(){window.openai?.setWidgetState?.({modelContent:{origin:pick.value,type,expanded:[...opened]}})?.catch(()=>{})}
function draw(){
const rows=data.filter(c=>pick.value==='all'||c.origin===pick.value)
const nav=q('nav'),main=q('main')
nav.replaceChildren()
main.replaceChildren()
for(const t of types){
const n=rows.filter(c=>t==='all'||c.type===t).length
const b=add(nav,'button',t[0].toUpperCase()+t.slice(1)+' · '+n)
b.setAttribute('aria-pressed',String(type===t))
b.onclick=()=>{type=t;draw();save()}
}
for(const item of rows.filter(c=>type==='all'||type===c.type)){
const d=add(main,'details'),s=add(d,'summary'),line=add(s,'div')
line.className='row'
add(line,'code',item.id)
add(line,'small','v'+item.version+' · '+item.origin)
add(s,'p',item.purpose)
const dl=add(d,'dl')
for(const [title,value] of [['Usage',item.usage],['Location',item.location],['Dependencies',item.dependencies.join(' · ')||'None recorded'],['Changes',item.changes]]){
add(dl,'dt',title);add(dl,'dd',value)
}
d.open=opened.has(item.id)
s.onclick=()=>{if(d.open)opened.delete(item.id);else opened.add(item.id);save()}
}
if(!main.children.length)add(main,'p','No components match this origin and type.')
}
function restore(s){
const v=s?.modelContent
pick.value=data.some(c=>c.origin===v?.origin)?v.origin:'all'
type=types.includes(v?.type)?v.type:'all'
opened=new Set(Array.isArray(v?.expanded)?v.expanded:data.filter(c=>c.id==='collab-view').map(c=>c.id))
draw()
}
pick.onchange=()=>{draw();save()}
restore(window.openai?.widgetState)
window.addEventListener('openai:set_globals',e=>{const g=e.detail?.globals;if(g&&'widgetState' in g)restore(g.widgetState)})
})()
