(()=>{
@@LIFECYCLE@@
const data=@@DATA@@
const root=document.getElementById('collab-review'),q=s=>root.querySelector(s)
const pick=q('select'),items=q('.items')
const labels={mine:'This chat',other:'Other chat',available:'Available',reserved:'Reserved'}
const add=(p,tag,value,cls)=>{
 const node=document.createElement(tag)
 if(cls)node.className=cls
 if(value!=null)node.textContent=value
 p.append(node)
 return node
}
const filters=[
 ['All stacks',()=>true],
 ['Needs attention',r=>r.attention],
 ['Held by another chat',r=>r.access==='other'],
 ['Available',r=>r.access==='available'],
 ['Blocked',r=>r.lifecycle==='blocked'],
 ['Paused or snoozed',r=>r.snoozed||r.lifecycle==='paused'],

]
const visibility=lifecycleFilter(root,data.rows.map(r=>r.lifecycle),()=>{pick.selectedIndex=0;draw();save()})
for(const [label] of filters)pick.append(new Option(label,label))
q('.overview small').textContent=data.project||'All projects'
q('footer span').textContent='As of '+new Date(data.as_of).toLocaleString()
const open=new Set()
function save(){
 window.openai?.setWidgetState?.({modelContent:{filter:pick.value},privateContent:{expanded:[...open].slice(-20)}})?.catch(()=>{})
}
function draw(){
 items.replaceChildren()
 q('main').scrollTop=0
 const rows=data.rows.filter(r=>visibility.matches(r.lifecycle))
 const attention=rows.filter(r=>r.attention).length
 q('.overview strong').textContent=attention?'Needs attention · '+attention:'No stacks need attention'
 filters.forEach(([label,match],i)=>pick.options[i].textContent=label+' · '+rows.filter(match).length)
 for(const row of rows.filter(filters[pick.selectedIndex][1])){
  const key=JSON.stringify([row.project,row.branch])
  const d=add(items,'details',null,row.attention?'attention':'')
  const s=add(d,'summary')
  add(s,'span',row.attention?'!':'○','mark').setAttribute('aria-hidden','true')
  if(row.attention)s.setAttribute('aria-label',row.branch+' · Needs attention · '+row.activity+' · '+row.age)
  const name=add(s,'div',null,'name')
  add(name,'strong',row.branch)
  add(name,'small',[data.project?null:row.project,labels[row.access],row.lifecycle,row.snoozed?'snoozed':null].filter(Boolean).join(' · '))
  const age=add(s,'div',row.activity,'age')
  add(age,'small',row.age)
  const list=add(d,'dl')
  for(const [field,value] of [
    ['Goal',row.goal===row.checkpoint?null:row.goal],['Revision '+row.revision,row.checkpoint],['Next',row.next],['Blocker',row.blocker],
    ['Last activity',row.last_activity?new Date(row.last_activity).toLocaleString()+' · '+row.source:'Unknown']
  ])if(value){add(list,'dt',field);add(list,'dd',value)}
  add(d,'p',row.suggestion)
  d.open=open.has(key)
  s.onclick=()=>{if(d.open)open.delete(key);else open.add(key);save()}
 }
 if(!items.children.length)add(items,'p',data.rows.length?'No stacks match this filter.':'No stacks.')
}
function restore(state){
 const filter=state?.modelContent?.filter
 pick.value=filters.some(([label])=>label===filter)?filter:filters[0][0]
 open.clear()
 if(Array.isArray(state?.privateContent?.expanded))for(const key of state.privateContent.expanded)open.add(key)
 draw()
}
pick.onchange=()=>{draw();save()}
restore(window.openai?.widgetState)
window.addEventListener('openai:set_globals',e=>{const g=e.detail?.globals;if(g&&'widgetState' in g)restore(g.widgetState)})
})()
