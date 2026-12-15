function lifecycleFilter(root,rows,change){
 const bar=document.createElement('div')
 bar.className='lifecycle'
 bar.setAttribute('role','group')
 bar.setAttribute('aria-label','Stack visibility')
 const group=state=>state==='archived'?'Archived':['completed','abandoned'].includes(state)?'Completed':'Active'
 let filter='Active'
 const matches=state=>filter==='All'||group(state)===filter
 function select(label){
  filter=label
  for(const b of bar.children)b.setAttribute('aria-pressed',String(b.value===filter))
 }
 for(const label of ['Active','Completed','Archived','All']){
  const button=document.createElement('button')
  button.type='button'
  button.value=label
  button.textContent=label+' · '+rows.filter(state=>label==='All'||group(state)===label).length
  button.onclick=()=>{select(label);change()}
  bar.append(button)
 }
 root.querySelector('header').after(bar)
 select(filter)
 return {matches,reset:()=>select('Active')}
}
