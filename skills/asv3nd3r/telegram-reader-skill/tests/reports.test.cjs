'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {run}=require('../scripts/read.cjs')
global.fetch=async()=>{throw Error('Unexpected network request')}
const channel='@demo',prefix='https://t.me/demo/',url=prefix+'42'
const span=(cls,value)=>'<span class="'+cls+'">'+value+'</span>'
const reaction=(label,count)=>span('tgme_reaction','<b>'+label+'</b>'+count)
const paid=span('tgme_reaction tgme_reaction_paid','4')
const custom=span('tgme_reaction','<tg-emoji emoji-id="9876543210987654321"></tg-emoji>3')
const body=text=>span('tgme_widget_message_text',text)
const post=(id,views,rx='',cls='')=>'<div class="'+cls+'" data-post="demo/'+id+'">'+body('Body 🌱 '+id)+
  (views==null?'':span('tgme_widget_message_views',views))+span('tgme_widget_message_reactions',rx)+
  span('tgme_widget_message_from_author','Signed')+'</div>'
const feed=post('42','12.3K',reaction('🔥',10)+paid+custom)+post(41,'0',reaction('👍',0))+
  post(40,null)+post(39,'1 200',reaction('🔥','?'))+post(38,'9M',paid,'service_message')
const widget=(u,count,entries='')=>'<div class="tgme_post_discussion_header_wrap">'+span('js-header',count+' comments')+
  '<a href="'+u+'">Post</a></div>'+entries
const entry=(id,parent='',text='Text')=>'<div class="js-widget_message" data-post-id="'+id+'">'+
  '<div class="tgme_widget_message_bubble">'+(parent?'<a class="js-reply_to" data-reply-to="'+parent+'"></a>':'')+
  span('tgme_widget_message_author_name','Person '+id)+body(text)+
  span('tgme_widget_message_reactions',reaction('🔥',2))+
  '<a class="tgme_widget_message_date" href="'+url+'?comment='+id+'"><time datetime="2026-01-01T00:00:00Z"></time></a></div></div>'
const discussion=widget(url,3,entry(101)+entry(102,101)+entry(103))
const example=async u=>u.includes('?embed=')?discussion:feed
const load=(...args)=>run([channel,...args],example)
const read=(...args)=>run([url,'--comments','all',...args],example)
const bytes=x=>Buffer.byteLength(JSON.stringify(x))+1
const range=n=>Array.from({length:n},(_,i)=>i)
function folder(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'Reader reports 🌎 '))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  return path.join(dir,'test.json')
}
test('Table preserves displayed labels, service flags, large IDs and paid stars without bodies',async()=>{
  const r=await load('--table')
  assert.deepEqual(r.fields,['id','date','views','reactions','service'])
  assert.deepEqual(r.rows[0],['42',null,'12.3K',[['🔥','10'],[null,'4','stars'],[null,'3','custom','9876543210987654321']],false])
  assert.deepEqual(r.rows[2],['40',null,null,null,false])
  assert.equal(r.urlPrefix,prefix)
  assert.equal(r.rows[4].at(-1),true)
  assert.doesNotMatch(JSON.stringify(r),/Body|Signed/)
})
test('Post field order is explicit and no unrequested text or metrics leak through',async()=>{
  const a=await load('--table','--fields','signature,views')
  assert.deepEqual(a.fields,['id','signature','views','service'])
  assert.deepEqual(a.rows[1],['41','Signed','0',false])
  const b=await load('--stats-only','--fields','views')
  assert.deepEqual(b.posts[0],{url,views:'12.3K'})
  const c=await load('--fields','signature')
  assert.deepEqual(c.posts[0],{url,text:'Body 🌱 42',signature:'Signed'})
})
test('Counts up to 20 stay opt-in, preserve unknowns and stop on the first failure',async()=>{
  const batch=range(20).map(i=>post(42-i,'1')).join('')
  for (const mode of ['--table','--summary']) {
    let calls=0
    const r=await run([channel,mode,'--limit','20','--comment-count'],async u=>{
      calls++
      if(calls===1)return batch
      if(calls===2)return widget(url,'0')
      if(calls===3)return 'Disabled'
      throw Error('Preview HTTP 429.')
    })
    assert.equal(calls,4)
    if(mode==='--table'){
      assert.equal(r.rows.length,20)
      assert.deepEqual(r.rows[0].slice(-3),['count','0',null])
      assert.deepEqual(r.rows[1].slice(-3),['unavailable',null,null])
      assert.deepEqual(r.rows[2].slice(-3),['error',null,'Preview HTTP 429.'])
      assert.deepEqual(r.rows.at(-1).slice(-3),['skipped',null,null])
    } else {
      assert.equal(r.summary.comments.known,1)
      assert.equal(r.summary.comments.unknown,19)
      assert.equal(r.summary.comments.median,0)
      assert.equal(r.summary.commentErrors.length,18)
    }
  }
})
test('Summary separates missing, zero, abbreviated and paid metrics, excluding service rows',async()=>{
  const {summary:s}=await load('--summary')
  assert.equal(s.posts,4)
  assert.equal(s.excludedService,1)
  assert.deepEqual(s.views,{known:3,unknown:1,rounded:1,sum:13500,median:1200,top:{url,value:12300}})
  assert.deepEqual(s.reactions,{known:2,unknown:2,rounded:0,sum:13,median:6.5,top:{url,value:13}})
  assert.equal(s.stars.sum,4)
  assert.equal(s.stars.known,1)
  assert.equal(s.comments,undefined)
})
test('Decimal comma, thin space, rounded and invalid counters stay distinguishable',async()=>{
  const {summary:s}=await run([channel,'--summary'],async()=>['1,2K','3\u202f005','2.1M','1,2,3','1 2'].map((x,i)=>post(i+1,x)).join(''))
  assert.equal(s.views.sum,2104205)
  assert.equal(s.views.rounded,2)
  assert.equal(s.views.unknown,2)
  assert.equal(s.views.median,3005)
  assert.equal(s.reactions.sum,null)
  assert.equal(s.reactions.top,null)
  assert.equal(s.reactions.median,null)
})
test('Report modes skip description requests and keep partial preview warnings',async()=>{
  for (const mode of ['--summary','--table']){
    let n=0
    const r=await run([channel,mode],async()=>{n++;return '<div data-post="demo/1">'+span('message_media_not_supported','Unsupported')+'</div>'})
    assert.equal(n,1)
    assert.match(r.warning,/Only 1/)
  }
})
test('Comment metadata selection works across lists, compact rows and trees',async()=>{
  const [p]=(await read('--fields','author')).posts
  assert.deepEqual(p.comments.items[1],{url:url+'?comment=102',text:'Text',author:'Person 102'})
  assert.equal(p.reactions,undefined)
  for(const format of ['--compact','--threads']){
    const [row]=(await read(format,'--fields','author,date')).posts
    assert.deepEqual(row.comments.details['102'],{author:'Person 102',date:'2026-01-01T00:00:00Z'})
    assert.doesNotMatch(JSON.stringify(row),/reaction|Signed|views/)
    if(format==='--threads')assert.deepEqual(row.comments.threads[1],['101 Text','102 Text'])
  }
})
test('Saved feed reports apply after filtering, with no network and no fabricated counts',async t=>{
  const file=folder(t)
  await load('--save',file)
  const replay=(...a)=>run(['--from',file,...a])
  const r=await replay('--summary','--search','42')
  assert.equal(r.summary.views.sum,12300)
  assert.equal(r.matched,1)
  assert.equal(r.scanned,5)
  assert.equal(r.summary.comments,undefined)
  const empty=await replay('--table','--search','missing','--fields','views')
  assert.deepEqual(empty.rows,[])
  assert.equal(empty.urlPrefix,prefix)
  await assert.rejects(replay('--fields','signature'))
  await assert.rejects(replay('--fields','author'))
})
test('Saved comment fields respect the original capture and preserve parent context',async t=>{
  const file=folder(t)
  await read('--save',file)
  const replay=(...a)=>run(['--from',file,...a])
  await assert.rejects(replay('--fields','author'))
  await assert.rejects(replay('--summary'))
  const d=(await replay('--threads','--fields','date')).posts[0].comments
  assert.deepEqual(d.details['102'],{date:'2026-01-01T00:00:00Z'})
  await read('--meta','--save',file+'2')
  const c=(await run(['--from',file+'2','--thread','101','--fields','author'])).posts[0].comments
  assert.deepEqual(c.details['102'],{author:'Person 102'})
  assert.equal(c.loaded,2)
})
test('Invalid fields, modes, budgets and oversized requests fail before I/O',async()=>{
  let calls=0
  for(const a of [['--fields',''],['--fields','date,date'],['--fields','constructor'],['--fields','author'],
    ['--table','--summary'],['--table','--links'],['--summary','--fields','views'],['--fields','views','--meta'],
    ['--max-bytes','250'],['--max-bytes','1e5'],['--max-bytes','33554433'],['--max-bytes','500','--save','x'],
    ['--table','--comment-count','--limit','21'],['--summary','--comment-count','--limit','21']])
    await assert.rejects(run([channel,...a],async()=>{calls++;return feed}))
  assert.equal(calls,0)
})
test('Byte cap includes LF, leaves exact fits unchanged and retains complete post rows',async()=>{
  const data=await load('--stats')
  assert.deepEqual(await load('--stats','--max-bytes',String(bytes(data))),data)
  for(const flags of [['--stats'],['--table']]){
    const html=range(20).map(i=>post(i+1,'3K',reaction('🌿',8))).join('')
    const out=await run([channel,...flags,'--limit','20','--max-bytes','520'],async()=>html)
    assert.ok(bytes(out)<=520)
    assert.equal(out.output.reason,'max_bytes')
    assert.equal(out.output.available,20)
    assert.equal(out.output.returned,(out.posts||out.rows).length)
    assert.ok(out.output.returned>0 && out.output.returned<20)
  }
})
test('A cap cannot leak omitted names, split branches or corrupt Unicode',async()=>{
  const html=widget(url,20,range(20).map(i=>entry(101+i,i%2?100+i:'','🍒'.repeat(30))).join(''))
  for(const flags of [['--threads'],['--compact'],[],['--top-threads','8']]){
    const out=await run([url,'--comments','all','--meta',...flags,'--max-bytes','1600'],async u=>u.includes('?')?html:feed)
    assert.ok(bytes(out)<=1600)
    assert.equal(out.output.status,'partial')
    const c=out.posts[0].comments
    assert.equal(c.status,'partial')
    assert.equal(c.total,'20')
    assert.ok(c.loaded>0 && c.loaded<20)
    if(c.threads){
      assert.equal(c.loaded,c.threads.length*2)
      for(const pair of c.threads)assert.equal(pair.length,2)
      if(c.threadSizes) assert.equal(c.threadSizes.length,c.threads.length)
    }
    if(c.details) assert.equal(Object.keys(c.details).length,c.loaded)
    assert.doesNotMatch(JSON.stringify(out),/�/)
  }
})
test('A single oversized record returns an explicit partial notice, never a broken record',async()=>{
  const r=await run([url,'--max-bytes','256'],async()=>post(42,1).replace('Body','🌱'.repeat(300)))
  assert.equal(r.reason,'max_bytes')
  assert.equal(r.status,'partial')
  assert.ok(bytes(r)<=256)
})
test('A capped offline index and filtered discussion retain only returned IDs',async t=>{
  const file=folder(t)
  const html=widget(url,30,range(30).map(i=>entry(101+i,i%2?100+i:'','needle '+'x'.repeat(90))).join(''))
  await run([url,'--comments','all','--meta','--save',file],async u=>u.includes('?')?html:feed)
  for (const flags of [['--index','15'],['--threads','--fields','author','--search','needle']]) {
    const r=await run(['--from',file,...flags,'--max-bytes','1200'])
    assert.ok(bytes(r)<=1200)
    assert.equal(r.output.reason,'max_bytes')
    if(r.index){
      assert.equal(r.index.length,r.output.returned)
      assert.equal(r.output.available,15)
    } else {
      const c=r.posts[0].comments
      assert.equal(c.matched,30)
      assert.equal(c.matchIds.length,c.loaded)
      assert.deepEqual(new Set(c.matchIds),new Set(Object.keys(c.details)))
      assert.equal(c.loaded,2*r.output.returned)
    }
  }
})
test('A summary that cannot fit reports the limit instead of changing the sample',async()=>{
  const r=await load('--summary','--max-bytes','256')
  assert.equal(r.reason,'max_bytes')
  assert.equal(r.summary,undefined)
})
test('One-post reports with saved HTML and widget stay offline',async()=>{
  const flags=['t.me/sample_feed/42','--comment-count','--html',path.join(__dirname,'preview.html'),
    '--widget',path.join(__dirname,'discussion.html')]
  const alwaysFail=async()=>{throw Error('No external access')}
  const table=await run([...flags,'--table','--fields','views'],alwaysFail)
  assert.deepEqual(table.rows,[['42','12.3K','count','73']])
  const {summary}=await run([...flags,'--summary'],alwaysFail)
  assert.equal(summary.comments.sum,73)
  assert.equal(summary.views.rounded,1)
  assert.equal(summary.reactions.sum,42)
})
