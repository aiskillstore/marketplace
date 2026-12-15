(()=>{
const groups=@@GROUPS@@
const root=document.getElementById('collab-help'),q=s=>root.querySelector(s),buttons=[...root.querySelectorAll('button')]
let group=0,opened=new Set()
const add=(p,t,v)=>{const e=document.createElement(t);if(v)e.textContent=v;p.append(e);return e}
function save(){window.openai?.setWidgetState?.({modelContent:{category:buttons[group].textContent,expanded:[...opened]}})?.catch(()=>{})}
function draw(){
const term=q('input').value.trim().toLowerCase()
const rows=term?groups.flat().filter(r=>r.join(' ').toLowerCase().includes(term)):groups[group]
buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(!term&&i===group)))
q('nav small').textContent=rows.length+(term?(rows.length===1?' match':' matches'):' commands')
const main=q('main')
main.replaceChildren()
main.scrollTop=0
if(!rows.length)add(main,'p','No results. Try “progress”, “files” or “switch”.')
for(const [id,label,description,example,action] of rows){
  const row=add(main,'details'),heading=add(row,'summary')
  add(heading,'code',id)
  add(heading,'span',label)
  const body=add(row,'div')
  add(body,'p',description)
  const usage=add(body,'div')
  usage.className='usage'
  const meta=add(usage,'div')
  meta.className='usage-heading'
  add(meta,'small','Usage')
  add(usage,'code',example||id).className='example'
  const note=add(meta,'small',action||'Read-only view')
  if(action&&!action.startsWith('Read'))note.className='write'
  row.open=opened.has(id)
  heading.onclick=()=>{
    if(row.open)opened.delete(id)
    else opened.add(id)
    save()
  }
}
}
function restore(s){
  const v=s?.modelContent
  group=Math.max(0,buttons.findIndex(b=>b.textContent===v?.category))
  opened=new Set(Array.isArray(v?.expanded)?v.expanded:['STATUS'])
  draw()
}
buttons.forEach((b,i)=>b.onclick=()=>{q('input').value='';group=i;draw();save()})
q('input').oninput=draw
restore(window.openai?.widgetState)
window.addEventListener('openai:set_globals',e=>{const g=e.detail?.globals;if(g&&'widgetState' in g)restore(g.widgetState)})
})()
