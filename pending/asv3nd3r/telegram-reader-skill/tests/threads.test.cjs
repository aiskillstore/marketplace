'use strict'
// All inputs are synthetic. Exercise the CLI argument parser with a local transport.
const assert = require('node:assert/strict')
const test = require('node:test')
globalThis.fetch = async () => { throw Error('No live requests in thread tests') }
const {run} = require('../scripts/read.cjs')

const url = 'https://t.me/sample_feed/42'
const link = id => url+'?comment='+id
const body = text => '<div class="tgme_widget_message_text js-message_text">'+text+'</div>'
const reply = id => '<div class="tgme_widget_message_reply js-reply_to" data-reply-to="'+id+'">'+
  body('Quoted text')+'</div>'
const row = (id,html) => '<div class="js-widget_message" data-post-id="'+id+'">'+
  '<div class="tgme_widget_message_bubble">'+html+
  '<a class="tgme_widget_message_date" href="'+link(id)+'"></a></div></div>'
const msg = (id,text,parent) => row(id,(parent==null?'':reply(parent))+body(text))

async function read(first,args,older=[],expectedCalls=older.length?3:2) {
  const total=first.length+older.length
  const html='<div class="tgme_post_discussion_header_wrap"><h3><span class="js-header">'+total+
    ' comments</span> <a href="'+url+'">this post</a></h3></div>'+
    (older.length?'<div class="js-messages_more" data-before="50"></div>':'')+first.join('')+
    '<form class="js-new_message_form"><input name="top_msg_id" value="123">'+
    '<input name="peer" value="fakepeer"><input name="discussion_hash" value="synthetic"></form>'+
    '<script>TWidgetAuth.init({"api_url":"https://t.me/api/method?api_hash=offline"});</script>'
  const calls=[]
  const out=await run(args,async (u,fields)=>{
    calls.push([String(u),fields])
    if (calls.length===1)return '<div data-post="sample_feed/42">'+body('Synthetic')+'</div>'
    if (calls.length===2)return html
    if (calls.length!==3||fields.before_id!=='50')throw Error('Unexpected cursor')
    return JSON.stringify({ok:true,comments_html:older.join(''),comments_cnt:total})
  })
  assert.equal(calls.length,expectedCalls)
  assert.equal(calls[0][0],'https://t.me/s/sample_feed/42')
  assert.equal(new URL(calls[1][0]).searchParams.has('comment'),false)
  assert.equal(out.posts[0].url,url)
  return out.posts[0].comments
}
async function tree(first,older=[]) {
  const c=await read(first,[url,'--comments','all','--threads'],older)
  assert.equal(c.status,'complete')
  assert.equal(c.loaded,first.length+older.length)
  assert.equal(c.linkPrefix,url+'?comment=')
  for(const field of ['groups','repeats','shared'])assert.equal(c[field],undefined)
  return c
}
function selected(c,id,loaded,scanned){
  assert.equal(c.focus,String(id))
  assert.equal(c.found,loaded>0)
  assert.equal(c.loaded,loaded)
  assert.equal(c.scanned,scanned)
}

test('Different IDs preserve repeated text, spaces, line breaks and literal markers',async()=>{
  const c=await tree([msg(1,'A B'),msg(2,'a b'),msg(3,'A  B'),msg(4,'A<br>B'),
    msg(5,'A B'),msg(6,'7#1 !video')])
  assert.deepEqual(c.threads,['6 7#1 !video','5 A B','4 A\nB','3 A  B','2 a b','1 A B'])
})
test('Identical answers in one branch and across branches remain separate',async()=>{
  const c=await tree([msg(1,'Root'),msg(2,'Root'),msg(3,'Yes',1),msg(4,'Yes',2),msg(5,'Yes',1)])
  assert.deepEqual(c.threads,[['2 Root','4 Yes'],['1 Root','5 Yes','3 Yes']])
})
test('Ignore nested quotes, reply templates and hidden markers, including their text',async()=>{
  const hidden='<template>'+reply(1)+'</template><div hidden>'+reply(1)+'</div>'+
    '<div class="js-reply_tpl">'+reply(1)+'</div>'+
    '<div class="js-reply_to" aria-hidden="true" data-reply-to="1"></div>'
  const nested='<div class="js-reply_to" data-reply-to="2">'+reply(1)+body('Another quote')+'</div>'
  const c=await tree([msg(1,'Root'),row(2,hidden+body('Other')),row(3,nested+body('Own'))])
  assert.deepEqual(c.threads,[['2 Other','3 Own'],'1 Root'])
  assert.equal(c.outside,undefined)
})
test('Two videos keep both individual IDs, separate from the literal text !video',async()=>{
  const video='<a class="tgme_widget_message_video_player"></a>'
  const c=await tree([msg(1,'Root'),row(2,reply(1)+video),row(3,reply(1)+video),msg(4,'!video',1)])
  assert.deepEqual(c.threads,[['1 Root','4 !video','3!video','2!video']])
})
test('Unresolved replies keep their distinct parent IDs',async()=>{
  const c=await tree([msg(10,'Same',1),msg(11,'Same',2),msg(12,'Same')])
  assert.deepEqual(c.outside,{'10':'1','11':'2'})
  assert.deepEqual(c.threads,['12 Same','11 Same','10 Same'])
})
test('Invalid, conflicting and self-parent references cannot create a cycle',async()=>{
  const c=await tree([msg(1,'One',2),msg(2,'Two',1),msg(3,'Three',3),msg(4,'Four','-7'),
    row(5,reply(1)+reply(2)+body('Five')),msg(6,'Six','0')])
  assert.deepEqual(c.outside,{'1':'?','3':'?','4':'?','5':'?','6':'?'})
  assert.deepEqual(c.threads,['6 Six','5 Five','4 Four','3 Three',['1 One','2 Two']])
})
test('An older page resolves the parent and repeated siblings remain intact',async()=>{
  const c=await tree([msg(50,'Child',9),msg(51,'Grandchild',50),msg(52,'Child',9)],[msg(9,'Older')])
  assert.equal(c.pages,2)
  assert.equal(c.outside,undefined)
  assert.deepEqual(c.threads,[['9 Older','52 Child',['50 Child','51 Grandchild']]])
})
test('Twenty-digit IDs remain distinct both in the tree and in exact selection',async()=>{
  const a='10000000000000000000', b='10000000000000000001', d='10000000000000000002'
  const first=[msg(b,'Yes',a),msg(d,'Yes',a),msg(a,'Root')]
  const c=await tree(first)
  assert.deepEqual(c.threads,[[a+' Root',d+' Yes',b+' Yes']])
  const one=await read(first,[link(b)])
  selected(one,b,1,3)
  assert.deepEqual(one.items.map(x=>x.url),[link(b)])
})
test('Reject the removed grouping option before fetching any data',async()=>{
  let calls=0
  await assert.rejects(run([url,'--comments','all','--group'],async()=>{calls++;return ''}))
  assert.equal(calls,0)
})
test('Invalid targets and conflicting selectors fail before the first request',async()=>{
  let calls=0
  for (const args of [[url,'--threads'],[url,'--comment-count','--threads'],[link(3),'--comment-count'],
    [link(3)+'&comment=7'],[link('')],[link(0)],[link('4x')],[link('-1')],['t.me/sample_feed?comment=3'],
    [url,'--thread','0'],['t.me/sample_feed','--thread','3'],[link(9),'--thread','12']])
    await assert.rejects(run(args,async()=>{calls++;return ''}))
  assert.equal(calls,0)
})
test('A comment link alone returns the exact message from a later page',async()=>{
  const c=await read([msg(50,'Unrelated'),msg(51,'New reply',9)],[link(9)],
    [msg(8,'Other'),msg(9,'Selected')])
  selected(c,9,1,4)
  assert.deepEqual(c.items.map(x=>[x.url,x.text]),[[link(9),'Selected']])
  assert.equal(c.total,'4')
})
test('A first-page match avoids fetching the older page for both selection modes',async()=>{
  const first=[msg(50,'Selected',8),msg(51,'Unrelated'),msg(52,'Child',50)]
  const older=[msg(8,'Parent')]
  const one=await read(first,[link(50)],older,2)
  selected(one,50,1,3)
  assert.deepEqual(one.items.map(x=>x.url),[link(50)])
  const branch=await read(first,[link(50),'--threads'],older,2)
  selected(branch,50,2,3)
  assert.deepEqual(branch.threads,[['50 Selected','52 Child']])
  assert.deepEqual(branch.outside,{'50':'8'})
})
test('Both ways of requesting a branch preserve all descendants and exclude siblings',async()=>{
  const first=[msg(50,'Child A',9),msg(51,'Grandchild',50),msg(52,'Sibling',8),
    msg(53,'Child B',9),msg(54,'Elsewhere',2)]
  const older=[msg(8,'Ancestor'),msg(9,'Selected',8),msg(10,'Another sibling',8)]
  for (const args of [[link(9),'--threads'],[url,'--thread','9']]){
    const c=await read(first,args,older)
    selected(c,9,4,8)
    assert.deepEqual(c.threads,[['9 Selected','53 Child B',['50 Child A','51 Grandchild']]])
    assert.deepEqual(c.outside,{'9':'8'})
    assert.equal(c.linkPrefix,url+'?comment=')
  }
})
test('A missing target never selects nearby posts or dangling children',async()=>{
  const first=[msg(7,'Other'),msg(9,'Dangling reply',8)]
  for(const args of [[link(8)],[url,'--thread','8']]){
    const c=await read(first,args)
    selected(c,8,0,2)
    assert.deepEqual(c.items??c.threads,[])
    assert.doesNotMatch(JSON.stringify(c),/Dangling reply|Other/)
  }
})
test('An explicit search limit is respected even when the target exists further back',async()=>{
  const first=Array.from({length:50},(_,i)=>msg(i+50,'Message '+i))
  const c=await read(first,[link(9),'--comments','50'],[msg(9,'Hidden by limit')],2)
  selected(c,9,0,50)
  assert.equal(c.status,'partial')
  assert.deepEqual(c.items,[])
})
test('Top threads count descendants across pages, skip orphans and singletons, order ties newest first',async()=>{
  const first=[msg(50,'A',8),msg(51,'A child',50),msg(52,'B',9),msg(53,'C',10),
    msg(54,'Alone'),msg(55,'Orphan',6),msg(56,'Orphan child',55)]
  const old=[msg(8,'Big'),msg(9,'Old'),msg(10,'New')]
  const out=await read(first,[url,'--comments','all','--top-threads','2'],old)
  assert.deepEqual(out.threads,[['8 Big',['50 A','51 A child']],['10 New','53 C']])
  assert.deepEqual(out.threadSizes,[3,2])
  assert.equal(out.scanned,10)
  assert.equal(out.loaded,5)
  assert.equal(out.status,'complete')
})
test('Top threads require an explicit scan bound and no other focus',async()=>{
  for(const argv of [[url,'--top-threads','1'],[url,'--comments','all','--top-threads','101'],
    [link(9),'--comments','all','--top-threads','1'],[url,'--thread','2','--top-threads','1']])
    await assert.rejects(run(argv,async()=>{assert.fail('Unexpected request')}))
  const single=await read([msg(1,'Standalone')],[url,'--comments','all','--top-threads','2'])
  assert.equal(single.loaded,0)
  assert.deepEqual(single.threads,[])
})
