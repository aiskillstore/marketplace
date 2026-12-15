(()=>{
const {data,unavailable}=@@DATA@@
const root=document.getElementById('artifact-preview'),q=s=>root.querySelector(s),pick=q('select')
const statuses=['All','Delivered','Changed','Missing']
if(unavailable.length)q('footer').append(' · Unavailable: '+unavailable.join(', '))
const initial=Object.values(data)[0]?.[0]?.key
let status='All',opened=new Set([initial].filter(Boolean))
const add=(parent,tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;parent.append(el);return el}
for(const project of Object.keys(data))pick.append(new Option(project,project))
function save(){window.openai?.setWidgetState?.({modelContent:{project:pick.value,status},privateContent:{opened:[...opened]}})?.catch(()=>{})}
function draw(){
const entries=Object.entries(data).filter(([k])=>pick.value==='all'||pick.value===k)
const items=entries.flatMap(x=>x[1])
q('nav').replaceChildren()
for(const label of statuses){
const count=items.filter(a=>label==='All'||a.group===label).length
const b=add(q('nav'),'button',label+' · '+count)
b.setAttribute('aria-pressed',String(status===label))
b.onclick=()=>{status=label;draw();save()}
}
const main=q('main')
main.replaceChildren()
for(const [project,rows] of entries){
const list=rows.filter(a=>status==='All'||a.group===status)
if(!list.length)continue
add(add(main,'h3',project),'small',list.length+(list.length===1?' file':' files'))
for(const a of list){
const d=add(main,'details'),s=add(d,'summary')
add(s,'code',a.path)
add(s,'span',a.status)
const panel=add(d,'aside',a.goal)
add(panel,'small',[a.stack,a.kind,a.version||'No version recorded',a.group==='Delivered'?'File found':a.group].join(' · '))
d.open=opened.has(a.key)
s.onclick=()=>{if(d.open)opened.delete(a.key);else opened.add(a.key);save()}
}
}
if(!main.children.length)add(main,'p',status==='Missing'?'No missing files in this selection.':'No matching artifacts recorded.')
}
function restore(s){
const v=s?.modelContent
pick.value=Object.hasOwn(data,v?.project)?v.project:'all'
status=statuses.includes(v?.status)?v.status:'All'
opened=new Set(Array.isArray(s?.privateContent?.opened)?s.privateContent.opened:[initial].filter(Boolean))
draw()
}
pick.onchange=()=>{draw();save()}

restore(window.openai?.widgetState)
window.addEventListener('openai:set_globals',e=>{const g=e.detail?.globals;if(g&&'widgetState' in g)restore(g.widgetState)})
})()
