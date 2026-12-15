(()=>{
@@CHECKPOINTS@@
const {data,home}=@@DATA@@
const root=document.getElementById('stack-demo'),q=s=>root.querySelector(s),pick=q('select'),box=q('details')
for(const k of Object.keys(data))pick.append(new Option(k,k))
function show(key){
 pick.value=Object.prototype.hasOwnProperty.call(data,key)?key:home
 const d=data[pick.value]
 q('h2').textContent=d.title
 q('.spot').textContent=d.access
 q('small').textContent=[d.path,'Revision '+d.rev].join(' · ')
 q('main strong').textContent=d.name||'Unnamed checkpoint'
 q('#st-summary').textContent=d.summary
 q('#st-next').textContent=d.next
 q('summary').textContent='Checkpoint history ('+d.history.length+')'
 q('ol').replaceChildren(...d.history.map(checkpointRow))
 q('button').disabled=pick.value===home
}
function save(){window.openai?.setWidgetState?.({modelContent:{preview:pick.value},privateContent:{history:box.open}})?.catch(()=>{})}
function restore(s){show(s?.modelContent?.preview);box.open=!!s?.privateContent?.history}
restore(window.openai?.widgetState)
pick.onchange=()=>{show(pick.value);save()}
q('button').onclick=()=>{show(home);save()}
q('summary').onclick=()=>setTimeout(save,0)
window.addEventListener('openai:set_globals',e=>{const g=e.detail?.globals;if(g&&'widgetState' in g)restore(g.widgetState)})
const opts={spacing:10}
if(globalThis.Tweak){const t=new Tweak({container:q('article'),onChange:()=>root.style.setProperty('--space',opts.spacing+'px')});t.addSlider(opts,'spacing',{label:'Section spacing',min:8,max:24,unit:'px'})}
})()
