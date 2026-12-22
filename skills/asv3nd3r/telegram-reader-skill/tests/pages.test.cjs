'use strict'
// Public widget simulation only. All requests pass through a bounded local fixture.
const test = require('node:test')
const assert = require('node:assert/strict')
globalThis.fetch = async () => { throw Error('No network in pagination tests') }
const {run} = require('../scripts/read.cjs')

const post = 'https://t.me/sample_feed/42'
const endpoint = 'https://t.me/api/method?api_hash=Example_123456'
const form = {peer:'TESTPEER_775001599', top_msg_id:'900', discussion_hash:'EXAMPLEHASH_264783'}
const range = (first,last) => Array.from({length:last-first+1},(_,i)=>i+first)
const text = value => '<div class="tgme_widget_message_text js-message_text">'+value+'</div>'
const feed = '<div data-post="sample_feed/42">'+text('Synthetic post')+'</div>'
const entry = (id,href=post) =>
  '<div class="tgme_widget_message js-widget_message" data-post-id="'+id+'">'+
  '<div class="tgme_widget_message_bubble">'+text('Example '+id)+
  '<a class="tgme_widget_message_date" href="'+href+'?comment='+id+'"></a></div></div>'
const fragment = (ids,before) =>
  (before ? '<div class="js-messages_more tme_messages_more" data-before="'+before+'"></div>' : '') +
  ids.map(i=>entry(i)).join('')
const widget = (total,ids,before,api) =>
  '<div class="tgme_post_discussion_header_wrap"><h3><span class="js-header">'+total+
  ' comments</span> on <a href="'+post+'">this post</a></h3></div>'+
  '<div class="tgme_post_discussion js-message_history">'+fragment(ids,before)+'</div>'+
  '<form class="js-new_message_form">'+Object.entries(form).map(([k,v])=>
    '<input type="hidden" name="'+k+'" value="'+v+'">').join('')+'</form>'+
  '<script>TWidgetAuth.init('+JSON.stringify({api_url:api})+');</script>'
const response = (total,html) => JSON.stringify({ok:true,comments_cnt:total,comments_html:html})
const ids = c => c.items.map(o=>o.url.split('?comment=')[1])
const expected = (low,high) => range(low,high).reverse().map(String)
async function scenario({total=53,first=range(4,53),before=4,limit='all',api=endpoint,pages=[]}={}) {
  const calls=[]
  const out=await run([post,'--comments',String(limit)],async (url,fields)=>{
    calls.push([String(url),fields])
    if (calls.length===1) return feed
    if (calls.length===2) return widget(total,first,before,api)
    const page=pages[calls.length-3]
    if (!page) throw Error('Unexpected extra fetch')
    if (page instanceof Error) throw page
    return typeof page==='string' ? page : response(total,fragment(...page))
  })
  assert.equal(calls[0][0],'https://t.me/s/sample_feed/42')
  const embed=new URL(calls[1][0])
  assert.equal(embed.origin+embed.pathname,post)
  assert.equal(embed.searchParams.get('comments_limit'),'50')
  assert.ok(calls.length<=pages.length+2,'unnecessary API request')
  for (const [url,fields] of calls.slice(2)) {
    assert.equal(url,endpoint)
    assert.equal(fields.method,'loadComments')
    for(const [key,value] of Object.entries(form))assert.equal(String(fields[key]),value)
  }
  assert.doesNotMatch(JSON.stringify(out),/Example_123456|TESTPEER|EXAMPLEHASH|api_hash|discussion_hash/)
  return {c:out.posts[0].comments,cursors:calls.slice(2).map(([,f])=>String(f.before_id))}
}

test('All pages use widget cursors, remove overlap and keep newest-first order',async()=>{
  const {c,cursors}=await scenario({pages:[[[3,4,2],2],[[1]]]})
  assert.deepEqual(cursors,['4','2'])
  assert.equal(c.status,'complete')
  assert.equal(c.total,'53')
  assert.equal(c.pages,3)
  assert.deepEqual(ids(c),expected(1,53))
  assert.ok(c.items.every(r=>r.text==='Example '+r.url.split('?comment=')[1]))
})
test('Requested limit above 50 truncates only the oldest excess and stops early',async()=>{
  const {c,cursors}=await scenario({limit:51,pages:[[[2,3],2]]})
  assert.deepEqual(cursors,['4'])
  assert.deepEqual(ids(c),expected(3,53))
  assert.equal(c.status,'partial')
  assert.equal(c.total,'53')
  assert.equal(c.pages,2)
})
test('Exactly 50 comments requires no request to load older messages',async()=>{
  const {c}=await scenario({limit:50})
  assert.deepEqual(ids(c),expected(4,53))
})
test('A stale cursor never causes a repeat request or false completion',async()=>{
  const {c,cursors}=await scenario({pages:[[[3],4]]})
  assert.deepEqual(cursors,['4'])
  assert.equal(c.status,'partial')
  assert.deepEqual(ids(c).slice(0,50),expected(4,53))
})
test('A network failure preserves all verified pages and the original total',async()=>{
  const {c,cursors}=await scenario({pages:[[[2,3],2],new Error('HTTP 429')]})
  assert.deepEqual(cursors,['4','2'])
  assert.equal(c.status,'partial')
  assert.equal(c.total,'53')
  assert.deepEqual(ids(c),expected(2,53))
})
test('An unavailable or malformed next page cannot erase the first page',async()=>{
  for (const bad of ['<html>Unavailable</html>',JSON.stringify({ok:false,error:'Unavailable'}),response(53,'')]) {
    const {c}=await scenario({pages:[bad]})
    assert.equal(c.status,'partial')
    assert.deepEqual(ids(c),expected(4,53))
  }
})
test('Comments linking to a different post never enter the result',async()=>{
  const {c}=await scenario({pages:[response(53,entry(3,'https://t.me/sample_feed/43'))]})
  assert.equal(c.status,'partial')
  assert.deepEqual(ids(c),expected(4,53))
})
test('Unexpected API origins or paths never receive widget parameters',async()=>{
  for(const api of ['https://example.invalid/api/method?api_hash=X','https://t.me/send?api_hash=X']) {
    const {c}=await scenario({api})
    assert.equal(c.status,'partial')
    assert.deepEqual(ids(c),expected(4,53))
  }
})
test('Invalid limits and channel-wide all are rejected before any request',async()=>{
  let calls=0
  for(const [link,n] of [[post,'2001'],[post,'0'],[post,'1.5'],['t.me/sample_feed','all']])
    await assert.rejects(run([link,'--comments',n],async()=>{calls++;return feed}))
  assert.equal(calls,0)
})

test('740 unique replies in 15 pages with exact old-to-new cursor boundaries',async()=>{
  const pages=[]
  for(let hi=690;hi>0;hi-=50){
    const lo=Math.max(1,hi-49)
    pages.push([range(lo,hi),lo===1?undefined:lo])
  }
  const {c,cursors}=await scenario({total:740,first:range(691,740),before:691,pages})
  assert.deepEqual(ids(c),expected(1,740))
  assert.equal(c.pages,15)
  assert.equal(cursors.length,14)
  assert.equal(c.status,'complete')
})
test('A thread that changes size during the read cannot silently look complete',async()=>{
  const {c}=await scenario({pages:[response(54,fragment([1,2,3]))]})
  assert.equal(c.total,'54')
  assert.equal(c.status,'partial')
  assert.equal(c.reason,'total_changed')
  assert.equal(c.items.length,53)
})
test('Do not silently merge conflicting copies of one reply',async()=>{
  const changed=fragment([2,3,4],2).replace('Example 4','Edited')
  const {c}=await scenario({pages:[response(53,changed)]})
  assert.equal(c.status,'partial')
  assert.deepEqual(ids(c),expected(4,53))
})
test('A missing cursor never makes a truncated thread complete',async()=>{
  const {c,cursors}=await scenario({before:null})
  assert.equal(c.status,'partial')
  assert.equal(c.items.length,50)
  assert.deepEqual(cursors,[])
})
test('All respects the 2000 item cap and never requests the next page',async()=>{
  const pages=[]
  for(let hi=1951;hi>1;hi-=50) pages.push([range(hi-49,hi),hi-49])
  const {c}=await scenario({total:2001,first:range(1952,2001),before:1952,pages})
  assert.equal(c.status,'partial')
  assert.equal(c.reason,'safety_limit')
  assert.equal(c.items.length,2000)
  assert.equal(c.pages,40)
})
test('Compact rows retain comment IDs as strings, text, newlines and media',async()=>{
  const h=widget(2,['9007199254740993','9007199254740994'],null,endpoint)
    .replace(text('Example 9007199254740993'),'<a class="tgme_widget_message_video_player"></a>')
    .replace(text('Example 9007199254740994'),text('A<br>B'))
  const o=await run([post,'--comments','all','--compact'],async u=>u.includes('embed')?h:feed)
  const c=o.posts[0].comments
  assert.equal(c.status,'complete')
  assert.deepEqual(c.rows,[['9007199254740994','A\nB'],['9007199254740993','','video']])
  assert.equal(c.linkPrefix,post+'?comment=')
  assert.equal(c.items,undefined)
  await assert.rejects(run([post,'--comment-count','--compact']))
})
test('Offline all reads exactly the supplied widget and never calls the network',async()=>{
  const file=f=>require('node:path').join(__dirname,f)
  let calls=0
  const out=await run([post,'--comments','all','--html',file('preview.html'),'--widget',file('discussion.html')],async()=>{calls++;throw Error('Unexpected request')})
  assert.equal(calls,0)
  assert.equal(out.posts[0].comments.status,'partial')
  assert.equal(out.posts[0].comments.reason,'offline_first_page')
})

test('Visible controls for newer replies prevent false completeness',async()=>{
  const html=widget(2,[2,3],null,endpoint)+'<div class="js-messages_more" data-after="3"></div>'
  const out=await run([post,'--comments','all'],async u=>u.includes('embed')?html:feed)
  assert.equal(out.posts[0].comments.status,'partial')
  assert.equal(out.posts[0].comments.reason,'unresolved_pagination')
})
test('Rejected page cannot overwrite the last verified total or page count',async()=>{
  const {c}=await scenario({pages:[response(777,fragment([56,57]))]})
  assert.equal(c.pages,1)
  assert.equal(c.status,'partial')
  assert.equal(c.total,'53')
  assert.equal(c.items.length,50)
})

test('One 15-page snapshot serves an index, a text query and two branch reads offline',async t=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'Snapshot 740 '))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const file=path.join(dir,'snapshot.json')
  let requests=0
  const populate=html=>html.replace(/<div class="tgme_widget_message_text js-message_text">Example (\d+)<\/div>/g,(_,raw)=>{
    const id=Number(raw),start=id-((id-1)%37)
    const marker=id===start?'':'<div class="js-reply_to" data-reply-to="'+start+'"></div>'
    return marker+text(id===37||id===74?'Launch':'Example '+id)
  })
  const result=await run([post,'--comments','all','--save',file],async (u,params)=>{
    requests++
    if(requests===1)return feed
    if(requests===2)return populate(widget(740,range(691,740),691,endpoint))
    const end=Number(params.before_id)-1,begin=Math.max(1,end-49)
    return response(740,populate(fragment(range(begin,end),begin===1?null:begin)))
  })
  assert.equal(requests,16)
  assert.equal(result.commentCount,740)
  assert.equal(result.status,'complete')
  const get=(...args)=>run(['--from',file,...args],async()=>{requests++;throw Error('Replay attempted network')})
  const idx=await get('--index','20')
  assert.equal(idx.index.length,20)
  assert.ok(idx.index.every(r=>r[1]===37))
  const hit=(await get('--search','LAUNCH','--threads')).posts[0].comments
  assert.deepEqual(hit.matchIds,['74','37'])
  assert.equal(hit.loaded,4)
  assert.equal(hit.scanned,740)
  assert.deepEqual(hit.threads,[['38 Example 38','74 Launch'],['1 Example 1','37 Launch']])
  for(const id of ['1','38']){
    const branch=(await get('--thread',id)).posts[0].comments
    assert.equal(branch.loaded,37)
    assert.equal(branch.threads[0][0],id+' Example '+id)
  }
  assert.equal(requests,16)
})
