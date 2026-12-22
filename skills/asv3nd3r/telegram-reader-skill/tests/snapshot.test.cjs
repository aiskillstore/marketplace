'use strict'
// All URLs identify invented fixtures. A replay must never ask for HTML.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
globalThis.fetch = async () => { throw Error('Unexpected network call') }
const {run} = require('../scripts/read.cjs')

const url='https://t.me/sample_feed/42'
const preview=path.join(__dirname,'preview.html')
const widget=path.join(__dirname,'discussion.html')
const read=f=>fs.readFileSync(f,'utf8')
const save=[url,'--html',preview,'--widget',widget,'--comments','all','--save']
function setup(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'Telegram café '))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const file=path.join(dir,'my snapshot.json')
  let calls=0
  const offline=args=>run(args,async()=>{calls++;throw Error('Unexpected page request')})
  t.after(()=>assert.equal(calls,0))
  const replay=(...args)=>offline(['--from',file,...args])
  const discussion=async(...args)=>(await replay(...args)).posts[0].comments
  return {file,offline,replay,discussion}
}

test('Offline save returns a summary, preserves the partial discussion and never overwrites',async t=>{
  const {file,offline,discussion}=setup(t)
  const result=await offline([...save,file])
  assert.equal(result.posts,undefined)
  assert.doesNotMatch(JSON.stringify(result),/Opening|meet outside|Garden opening/)
  const raw=read(file)
  assert.ok(JSON.parse(raw))
  assert.doesNotMatch(raw,/js-widget_message|<div|<form|top_msg_id|discussion_hash|api_hash/)
  const c=await discussion()
  assert.equal(c.status,'partial')
  assert.equal(c.total,'73')
  assert.deepEqual(c.items.map(x=>x.url),[1014,1012,1011].map(n=>url+'?comment='+n))
  await assert.rejects(offline([...save,file]))
  assert.equal(read(file),raw)
})
test('One capture serves text, time-zone and branch queries without another request',async t=>{
  const {file,discussion}=setup(t)
  const modified=read(widget).replace('73 comments','3 comments')
    .replace(/<div class="js-messages_more[^\n]+/,'')
    .replaceAll('>C</span>','>Display name omitted</span>')
    .replace('2025-01-01T02:10:00+00:00','2025-01-01T22:10:00+00:00')
  const pages=[read(preview),modified]
  let calls=0
  await run([url,'--comments','all','--save',file],async()=>pages[calls++])
  assert.equal(calls,2)
  assert.doesNotMatch(read(file),/Display name omitted/)
  const restricted=await discussion('--search','SaTUrday','--since','2025-01-02','--until','2025-01-02','--tz','Europe/Moscow')
  assert.equal(restricted.status,'complete')
  assert.equal(restricted.scanned,3)
  assert.equal(restricted.loaded,1)
  assert.deepEqual(restricted.items.map(c=>c.url),[url+'?comment=1014'])
  assert.deepEqual((await discussion('--since','2025-01-02')).items,[])
  const day=await discussion('--since','2025-01-01','--until','2025-01-01')
  assert.equal(day.items.length,3)
  const tree=[['1011 Opening on Friday?','1014 On Saturday. 🌿']]
  assert.deepEqual((await discussion('--search','SATURDAY','--threads')).threads,tree)
  assert.deepEqual((await discussion('--thread','1011')).threads,tree)
  assert.deepEqual((await discussion('--top-threads','1')).threads,tree)
  assert.equal(calls,2)
})
test('Search treats punctuation literally and never promotes matches in the post or quoted text',async t=>{
  const {file,offline,discussion}=setup(t)
  await offline([...save,file])
  const result=await discussion('--search','?','--compact')
  assert.equal(result.status,'partial')
  assert.equal(result.loaded,1)
  assert.deepEqual(result.rows.map(r=>r[0]),['1011'])
  for (const s of ['.*','Garden opening']) {
    const c=await discussion('--search',s)
    assert.equal(c.status,'partial')
    assert.equal(c.scanned,3)
    assert.equal(c.loaded,0)
    assert.deepEqual(c.items,[])
  }
})
test('Post-only snapshots search the feed and omit undated posts only when filtering by date',async t=>{
  const {file,offline,replay}=setup(t)
  await offline(['@sample_feed','--limit','2','--html',preview,'--save',file])
  assert.deepEqual((await replay('--search','ANNOUNCE')).posts.map(p=>p.url),['https://t.me/sample_feed/41'])
  assert.deepEqual((await replay('--since','2025-01-01')).posts.map(p=>p.url),[url])
  assert.deepEqual((await replay('--until','2024-12-31')).posts,[])
})
test('Reject invalid calendar days, inverted ranges and unknown time zones',async t=>{
  const {file,offline,replay}=setup(t)
  await offline([...save,file])
  for(const args of [['--since','2025-02-29'],['--until','2026-13-01'],
    ['--since','2025-01-02','--until','2025-01-01'],['--since','2025-01-01','--tz','No/Such_Zone']])
    await assert.rejects(replay(...args))
})
test('Replay is exclusive of remote and HTML inputs. Damaged or unrelated files fail closed',async t=>{
  const {file,offline,replay}=setup(t)
  await offline([...save,file])
  for(const args of [[url],['--html',preview],['--widget',widget],['--save',file+'.copy']])
    await assert.rejects(replay(...args))
  assert.equal(fs.existsSync(file+'.copy'),false)
  for(const corrupt of ['{','null','{}','{"posts":[]}','<html></html>']){
    fs.writeFileSync(file,corrupt)
    await assert.rejects(replay())
  }
})
test('Index links to the original branch, context is separate from hits, optional fields stay opt-in',async t=>{
  const {file,offline,replay,discussion}=setup(t)
  await offline([...save,file,'--meta','--links'])
  const idx=await replay('--index','3')
  assert.deepEqual(idx.index,[['1011',2,'Opening on Friday?']])
  assert.equal(idx.status,'partial')
  assert.equal(idx.scanned,3)
  const c=await discussion('--search','saturday','--threads')
  assert.deepEqual(c.matchIds,['1014'])
  assert.equal(c.matched,1)
  assert.equal(c.loaded,2)
  assert.equal(c.details,undefined)
  const expanded=await discussion('--thread',idx.index[0][0],'--meta')
  assert.equal(expanded.details['1011'].author,'A')
  assert.equal(expanded.details['1014'].author,'C')
  assert.deepEqual(expanded.threads,c.threads)
})
test('Reject inconsistent sources and parent links before any output',async t=>{
  const {file,offline,replay}=setup(t)
  await offline([...save,file])
  const original=read(file)
  for (const f of [d=>d.source='https://t.me/other/42',d=>d.posts[0].comments.items[0].replyTo='1014',
    d=>d.posts[0].comments.items.reverse(), d=>d.posts[0].comments.items[0].url='https://other.test/42?comment=1014']) {
    const d=JSON.parse(original)
    f(d);fs.writeFileSync(file,JSON.stringify(d))
    await assert.rejects(replay('--threads'))
  }
})
test('Explicit save never persists unrequested identity details or falls back to network on replay',async t=>{
  const {file,offline,replay}=setup(t)
  await offline([...save,file])
  await assert.rejects(replay('--meta'))
  await assert.rejects(replay('--links'))
  await assert.rejects(replay('--search','   '))
  await assert.rejects(replay('--search','x','--index','3'))
  await assert.rejects(offline([url,'--save',file]))
})

test('An empty discussion and a verified share description survive offline replay',async t=>{
  const {file,replay,offline}=setup(t)
  const unsupported='<div data-post="sample_feed/42"><div class="message_media_not_supported"></div></div>'
  const local=path.join(path.dirname(file),'post.html')
  fs.writeFileSync(local,unsupported)
  assert.equal((await offline([url,'--html',local])).posts[0].text,'')
  const empty='<div class="tgme_post_discussion_header_wrap"><span class="js-header">Comments</span>'+
    '<a href="'+url+'">this post</a></div><div class="tme_no_messages_found">Be the first to add a comment</div>'+
    '<form class="js-new_message_form"></form>'
  const card='<head><meta property="al:android:url" content="tg://resolve?domain=sample_feed&amp;post=42">'+
    '<meta property="og:description" content="Short preview"></head>'
  const receipt=await run([url,'--comments','all','--save',file],async u=>
    u===url ? card : u.includes('?embed=') ? empty : unsupported)
  assert.equal(receipt.commentCount,0)
  assert.equal(receipt.status,'complete')
  const [row]=(await replay('--threads')).posts
  assert.equal(row.textSource,'og:description')
  assert.equal(row.text,'Short preview')
  assert.deepEqual(row.comments.threads,[])
  const [stats]=(await replay('--stats-only')).posts
  assert.equal(stats.textSource,undefined)
  assert.equal(stats.text,undefined)
  assert.equal(stats.comments.total,'0')
})
