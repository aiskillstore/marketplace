(()=>{
@@LIFECYCLE@@
const {data,home}=@@DATA@@
const root=document.getElementById('project-map')
const q=selector=>root.querySelector(selector)
const buttons=[...root.querySelectorAll('[data-p]')]
const panel=q('details')
let selected
const visibility=lifecycleFilter(root,Object.values(data).flatMap(p=>p.stacks.map(([k])=>p.states?.[k])),()=>show(selected))
function show(key){
  selected=Object.hasOwn(data,key)?key:home
  const project=data[selected]
  const path=[]
  for(let k=selected;Object.hasOwn(data,k)&&!path.includes(k);k=data[k].parent) path.unshift(k)
  buttons.forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.p===selected))
    button.classList.toggle('ancestor',path.includes(button.dataset.p))
  })
  q('header button').disabled=selected===home
  q('.path').textContent=path.join('  ›  ')
  q('h2').textContent=project.name
  q('p').textContent=project.goal
  const stacks=project.stacks.filter(([k])=>visibility.matches(project.states?.[k]))
  q('summary').textContent=stacks.length===1?'1 stack':stacks.length+' stacks'
  if(project.attention&&visibility.matches('active'))q('summary').textContent+=' · Needs attention: '+project.attention
  q('.stacks').replaceChildren(...stacks.map(([name,access])=>{
    const row=document.createElement('section'),status=document.createElement('small')
    status.textContent=[project.states?.[name],access].filter(Boolean).join(' · ')
    row.append(name,status)
    return row
  }))
}
function save(){
  window.openai?.setWidgetState?.({modelContent:{project:selected},privateContent:{expanded:panel.open}})?.catch(()=>{})
}
function restore(state){
  show(state?.modelContent?.project)
  panel.open=state?.privateContent?.expanded===true
}
buttons.forEach(button=>button.onclick=()=>{panel.open=false;show(button.dataset.p);save()})
q('header button').onclick=()=>{
  panel.open=false
  show(home)
  buttons.find(b=>b.dataset.p===home)?.focus()
  save()
}
q('summary').onclick=()=>setTimeout(save,0)
restore(window.openai?.widgetState)
window.addEventListener('openai:set_globals',event=>{
  const globals=event.detail?.globals
  if(globals&&'widgetState' in globals)restore(globals.widgetState)
})
})()
