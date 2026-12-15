(()=>{
@@CHECKPOINTS@@
const {data,home}=@@DATA@@
const r=document.getElementById('stack-tree'),q=s=>r.querySelector(s),all=s=>Array.from(r.querySelectorAll(s)),groups=all('nav details'),buttons=all('[data-k]'),hist=q('main details')
let key=home
function label(){q('#expand').textContent=groups.every(g=>g.open)?'Collapse all':'Expand all'}
function show(k){
 key=Object.prototype.hasOwnProperty.call(data,k)?k:home
 const d=data[key]
 buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k===key)))
 const selected=buttons.find(b=>b.dataset.k===key)
 q('h2').textContent=selected?.textContent==='Main'?d.title:selected?.textContent||d.title
 q('.meta').textContent=d.access+' · Revision '+d.rev
 q('#key').textContent=key
 q('#path').textContent=d.path
 q('#summary').textContent=d.summary
 q('#home').hidden=key===home
 q('#home').textContent=buttons.some(b=>b.dataset.k===home)?'Back to this chat':'Clear preview'
 q('#next span').textContent=d.next
 q('main summary').textContent='Checkpoint history ('+d.history.length+')'
 q('ol').replaceChildren(...d.history.map(checkpointRow))
 label()
}
function save(){window.openai?.setWidgetState?.({modelContent:{preview:key},privateContent:{branches:groups.map(g=>g.open),history:hist.open}})?.catch(()=>{})}
function restore(s){groups.forEach((g,i)=>g.open=s?.privateContent?.branches?.[i]??g.hasAttribute("data-start"));hist.open=!!s?.privateContent?.history;show(s?.modelContent?.preview)}
buttons.forEach(b=>b.onclick=()=>{hist.open=false;show(b.dataset.k);save()})
all('summary').forEach(s=>s.onclick=()=>setTimeout(()=>{label();save()},0))
q('#expand').onclick=()=>{const open=!groups.every(g=>g.open);groups.forEach(g=>g.open=open);label();save()}
q('#home').onclick=()=>{for(const g of groups)if(buttons.some(b=>b.dataset.k===home&&g.contains(b)))g.open=true;show(home);save()}
restore(window.openai?.widgetState)
window.addEventListener('openai:set_globals',e=>{const g=e.detail?.globals;if(g&&'widgetState' in g)restore(g.widgetState)})
const options={height:30}
if(globalThis.Tweak){const t=new Tweak({container:q('article'),onChange:()=>r.style.setProperty('--size',options.height+'px')});t.addSlider(options,'height',{label:'Row height',min:28,max:48,unit:'px'})}
})()
