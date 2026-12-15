(()=>{
const {data,home}=@@DATA@@
const root=document.getElementById('hist-demo'),q=s=>root.querySelector(s),pick=q('select')
if(!data[home])pick.append(new Option('Choose a stack',home))
for(const k of Object.keys(data))pick.append(new Option(k,k))
q('footer span').textContent=data[home]?'Current stack · '+home:home
@@CHECKPOINTS@@
let key=home,reverse=true,opened=[]
function save(){window.openai?.setWidgetState?.({modelContent:{stack:key},privateContent:{reverse,opened}})?.catch(()=>{})}
function draw(){
pick.value=key
q('ol').replaceChildren()
q('#sort').hidden=!data[key]?.length
if(!data[key]?.length){
 q('main small').textContent=data[key]?'Stack unavailable':'Select a stack to preview its history.'
 return
}
const list=data[key].slice()
if(reverse)list.reverse()
const count=(n,label)=>n+' '+label+(n===1?'':'s')
q('main small').textContent=count(list.length,'checkpoint')+' · '+count(list.filter(c=>c.event==='return').length,'return')
q('#sort').textContent=reverse?'Newest first ↓':'Oldest first ↑'
q('ol').classList.toggle('oldest-first',!reverse)
const labels={new:'Start',start:'Start',checkpoint:'Saved',call:'↳ Enter',return:'↰ Return',park:'Parked',move:'Move',close_parked:'Closed'}
for(const c of list){
const row=checkpointRow({...c,expandable:true,label:labels[c.event]||c.event})
q('ol').append(row)
const d=row.querySelector('details'),s=d.querySelector('summary')
const add=(parent,tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;parent.append(el);return el}
if(c.summary && c.summary!==c.text)add(d,'p',c.summary)
if(c.next_action){const a=add(d,'aside');add(a,'b',c.event==='return'?'Parent return point':'Next action at this checkpoint');a.append(c.next_action)}
d.open=opened.includes(c.revision)
s.onclick=()=>{opened=opened.filter(x=>x!==c.revision);if(!d.open)opened.push(c.revision);save()}
}
}
function restore(state){
key=Object.hasOwn(data,state?.modelContent?.stack)?state.modelContent.stack:home
reverse=state?.privateContent?.reverse!==false
opened=Array.isArray(state?.privateContent?.opened)?state.privateContent.opened:[data[key]?.at(-1)?.revision].filter(Boolean)
draw()
}
pick.onchange=()=>{key=pick.value;opened=[data[key]?.at(-1)?.revision].filter(Boolean);draw();save()}
q('#sort').onclick=()=>{reverse=!reverse;draw();save()}
restore(window.openai?.widgetState)
window.addEventListener('openai:set_globals',e=>{const g=e.detail?.globals;if(g&&'widgetState' in g)restore(g.widgetState)})
})()
