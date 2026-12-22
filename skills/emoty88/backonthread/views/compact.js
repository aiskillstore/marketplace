(()=>{
@@LIFECYCLE@@
@@CHECKPOINTS@@
const {data,home}=@@DATA@@
const root=document.getElementById('stack-demo'),q=s=>root.querySelector(s),pick=q('select'),box=q('details')
const keys=Object.keys(data).filter(k=>data[k].access!=='Unassigned'||data[k].lifecycle)
const visibility=lifecycleFilter(root,keys.map(k=>data[k].lifecycle),()=>{box.open=false;show(pick.value);save()})
const back=q('footer button')
const empty={title:'No matching stacks',access:'',path:'',rev:'—',history:[],summary:'',next:''}
function show(key){
 const visible=keys.filter(k=>visibility.matches(data[k].lifecycle))
 if(!keys.includes(home))visible.unshift(home)
 pick.replaceChildren(...visible.map(k=>new Option(k+(data[k].lifecycle?' · '+data[k].lifecycle:''),k)))
 pick.value=visible.includes(key)?key:visible.includes(home)?home:visible[0]||''
 const d=data[pick.value]||empty
 q('h2').textContent=d.title
 q('.spot').textContent=d.access
 q('small').textContent=[d.lifecycle,d.path,'Revision '+d.rev,d.activity].filter(Boolean).join(' · ')
 q('main strong').textContent=d.name||'Unnamed checkpoint'
 q('#st-summary').textContent=d.summary
 q('#st-next').textContent=d.next
 q('summary').textContent='Checkpoint history ('+d.history.length+')'
 q('ol').replaceChildren(...d.history.map(checkpointRow))
 back.disabled=pick.value===home
}
function save(){window.openai?.setWidgetState?.({modelContent:{preview:pick.value},privateContent:{history:box.open}})?.catch(()=>{})}
function restore(s){show(s?.modelContent?.preview);box.open=!!s?.privateContent?.history}
restore(window.openai?.widgetState)
pick.onchange=()=>{show(pick.value);save()}
back.onclick=()=>{visibility.reset();show(home);save()}
q('summary').onclick=()=>setTimeout(save,0)
window.addEventListener('openai:set_globals',e=>{const g=e.detail?.globals;if(g&&'widgetState' in g)restore(g.widgetState)})
const opts={spacing:10}
if(globalThis.Tweak){const t=new Tweak({container:q('article'),onChange:()=>root.style.setProperty('--space',opts.spacing+'px')});t.addSlider(opts,'spacing',{label:'Section spacing',min:8,max:24,unit:'px'})}
})()
