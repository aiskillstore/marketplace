(()=>{
const root=document.getElementById('road-preview'),q=s=>root.querySelector(s),buttons=[...root.querySelectorAll('button')]
const views=@@VIEWS@@
let index=0
const expanded=views.map(v=>v[2].flatMap((row,n)=>row[1]===1?[n]:[]))
function save(){window.openai?.setWidgetState?.({modelContent:{scope:views[index][0]},privateContent:{expanded}})?.catch(()=>{})}
function draw(i){
index=i
buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
const [title,next,items]=views[i]
q('h2').textContent=title
q('main small').textContent=items.filter(x=>!x[1]).length+' of '+items.length+' complete'
q('footer').textContent=next
if(!items.length){
 q('main small').textContent=''
 q('section').textContent=i?'No project milestones recorded.':'No checklist for this stack.'
 q('.track').replaceChildren()
 return
}
q('section').replaceChildren()
q('.track').replaceChildren()
items.forEach(([name,state,note],j)=>{
const el=t=>document.createElement(t),d=el('details'),s=el('summary'),mark=el('span'),tag=el('small'),p=el('p'),bar=el('i')
d.className=bar.className=['done','active','later'][state]
mark.textContent=['✓','◉','○'][state]
tag.textContent=['Done',i?'In progress':'In review','Planned'][state]
p.textContent=note
s.append(mark,name,tag)
d.append(s,p)
if(!note){const row=el("div");row.className=bar.className;row.append(mark,name,tag);q("section").append(row);q(".track").append(bar);return}
d.open=expanded[i].includes(j)
s.onclick=()=>setTimeout(()=>{expanded[i]=Array.from(q('section').children).flatMap((x,n)=>x.open?[n]:[]);save()},0)
q('section').append(d)
q('.track').append(bar)
})
}
function restore(s){const a=s?.privateContent?.expanded;if(Array.isArray(a)&&a.length===2&&a.every(Array.isArray))expanded.splice(0,2,...a);draw(s?.modelContent?.scope===views[1][0]||(!s?.modelContent?.scope&&!views[0][2].length)?1:0)}
buttons.forEach((b,i)=>b.onclick=()=>{draw(i);save()})
restore(window.openai?.widgetState)
window.addEventListener('openai:set_globals',e=>{const g=e.detail?.globals;if(g&&'widgetState' in g)restore(g.widgetState)})
})()
