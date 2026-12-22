'use strict'
// Synthetic previews only. All network tests use an injected page provider.
const assert = require('node:assert/strict')
const test = require('node:test')
globalThis.fetch = async () => { throw Error('Unexpected live fetch in offline tests') }
const {extract, discussion, target, run} = require('../scripts/read.cjs')

const url = 'https://t.me/sample/42'
const opts = {channel:'sample',id:'42',limit:5,stats:true}
const body = text => '<div class="tgme_widget_message_text js-message_text">' + text + '</div>'
const wrap = (inner,id='42',ch='sample') =>
  "<div class='tgme_widget_message js-widget_message' data-post='" + ch + '/' + id + "'><div class='tgme_widget_message_bubble'>" + inner + '</div></div>'
const post = (text,id,ch) => wrap(body(text),id,ch)
const metrics = (views, count) =>
  '<div class="tgme_widget_message_reactions"><span class="tgme_reaction"><i class="emoji"><b>👍</b></i>' + count + '</span>' +
  '<span class="tgme_reaction"><b>🔥</b>9</span></div>' +
  '<div class="tgme_widget_message_footer"><span class="tgme_widget_message_views">' + views + '</span></div>'
const reply = '<div class="tgme_widget_message_reply js-reply_to" data-reply-to="29">' +
  '<div class="tgme_widget_message_text js-message_reply_text">Older post</div>' + metrics('997','36') + '</div>'
const main = wrap(reply + body('A &amp; B<br><br>🐈') + metrics('1.7M','13'))
const feed = post('foreign','42','another') + post('new','43') + main + post('old','41')
const base = 'https://t.me/sample_feed/42'
const comment = (id, content, href=base) =>
  '<div class="tgme_widget_message js-widget_message" data-post-id="' + id + '">' +
  '<div class="tgme_widget_message_bubble">' + content +
  '<div class="tgme_widget_message_footer"><a class="tgme_widget_message_date" href="' + href + '?comment=' + id +
  '"><time datetime="2025-01-01T00:00:00Z">00:00</time></a></div></div></div>'
const widget = (entries, total='19', href=base) =>
  '<div class="tgme_post_discussion_header_wrap"><h3><span class="js-header">' + total +
  ' comments</span> on <a href="' + href + '">this post</a></h3></div>' +
  '<div class="tgme_post_discussion js-message_history">' + entries +
  '</div><form class="js-new_message_form"><input name="top_msg_id" value="900"/></form>'
const comments = comment('29',body('First')) + comment('35',reply + body('Second<br>&amp; final'))
function noRows(fn) {
  let value
  try { value = fn() } catch { return }
  assert.equal(value.length,0)
}
function noDiscussion(fn) {
  let value
  try { value = fn() } catch { return }
  assert.equal(value.total,null)
  assert.equal(value.items?.length ?? 0,0)
}

test('Exact post, entities, blank lines and no metrics by default',()=>{
  assert.deepEqual(extract(feed,{...opts,stats:false}),[{url,text:'A & B\n\n🐈'}])
})
test('Metrics belong to the selected post, not to its quoted reply',()=>{
  const rows = extract(feed,opts)
  assert.equal(rows.length,1)
  assert.equal(rows[0].views,'1.7M')
  assert.deepEqual(rows[0].reactions.map(r=>[r.emoji,r.count]).sort(), [['👍','13'],['🔥','9']].sort())
})
test('Missing metrics and explicit zeros are distinct',()=>{
  const [row] = extract(post('nothing'),opts)
  assert.equal(row.views,null)
  assert.equal(row.reactions,null)
  const [zero] = extract(wrap(body('zero') + metrics('0','0')),opts)
  assert.equal(zero.views,'0')
  assert.equal(zero.reactions.find(r=>r.emoji==='👍').count,'0')
})
test('Media-only post keeps its counters and empty text',()=>{
  const [row] = extract(wrap('<video></video>'+metrics('2.1K','5')),opts)
  assert.equal(row.text,'')
  assert.equal(row.views,'2.1K')
})
test('No promotion of a missing ID, hidden post or injected markup',()=>{
  const decoy = post('fake')
  noRows(()=>extract('<script>'+decoy+'</script><template>'+decoy+'</template><div hidden>'+decoy+'</div>'+post('near','43'),opts))
})
test('No duplicate results, no unrequested older ambiguity',()=>{
  const olderConflict = post('A','41') + post('B','41')
  const rows = extract(olderConflict+main+main,{channel:'sample',limit:1})
  assert.deepEqual(rows,[{url,text:'A & B\n\n🐈'}])
})
test('Different texts for the same post cannot yield an arbitrary answer',()=>{
  noRows(()=>extract(post('A') + post('B'),opts))
  noRows(()=>extract(wrap(body('A')+body('B')),opts))
})
test('A truncated post wrapper never yields a complete result',()=>{
  noRows(()=>extract(post('cut').slice(0,-6),opts))
})
test('Large decimal IDs preserve ordering and an exclusive before cursor',()=>{
  const older = '9007199254740992', newer = '9007199254740993'
  const html = post('older',older)+post('newer',newer)+post('small','51')
  assert.deepEqual(extract(html,{channel:'sample',limit:2}).map(x=>x.text),['newer','older'])
  assert.deepEqual(extract(html,{channel:'sample',limit:2,before:newer}).map(x=>x.text),['older','small'])
})
test('Unsupported targets are rejected before their semantics can be lost',()=>{
  for(const bad of ['https://t.me.example.org/sample/42','https://t.me@other.invalid/sample/42','t.me/c/42/2',
    't.me/+invite','t.me/joinchat/name','t.me/sample/0','t.me/sample/42?single',
    't.me/sample/42?thread=1','t.me/sample/42?comment=0','t.me/sample/42?comment=9&%63omment=3','t.me/s/sample?before=99']) {
    assert.throws(()=>target(bad),bad)
  }
})
test('Widget total differs from loaded rows, quote excluded, IDs from comments',()=>{
  const out = discussion(widget(comments),base,3)
  assert.equal(out.total,'19')
  assert.equal(out.items.length,2)
  assert.deepEqual(Object.fromEntries(out.items.map(r=>[r.url,r.text])),{
    [base+'?comment=29']:'First',[base+'?comment=35']:'Second\n& final'
  })
})
test('Latest comment limit and duplicate suppression',()=>{
  const html = widget(comments + comment('35',reply+body('Second<br>&amp; final')))
  assert.equal(discussion(html,base,3).items.length,2)
  assert.deepEqual(discussion(html,base,1).items.map(r=>r.url), [base+'?comment=35'])
})
test('Foreign discussion cannot be assigned to the requested post',()=>{
  const foreign='https://t.me/elsewhere/42'
  noDiscussion(()=>discussion(widget(comment('29',body('bad'),foreign),'35',foreign),base,3))
})
test('Unavailable discussion cannot imply zero comments',()=>{
  noDiscussion(()=>discussion('<div class="tme_no_messages_found">Unavailable</div>',base,3))
})
test('Stats-only makes one request, returns counters and suppresses body',async()=>{
  const calls = []
  const result = await run(['t.me/sample/42','--stats-only'],async u=>{calls.push(String(u));return feed})
  assert.deepEqual(calls,['https://t.me/s/sample/42'])
  assert.equal(result.posts[0].views,'1.7M')
  assert.equal(JSON.stringify(result).includes('🐈'),false)
})
test('Widget request is bound to the post, only on demand',async()=>{
  const calls = []
  const result = await run(['t.me/sample_feed/42','--comments','2'],async u=>{
    calls.push(new URL(String(u)))
    return calls.length===1?post('main','42','sample_feed'):widget(comments)
  })
  assert.equal(calls.length,2)
  assert.equal(calls[1].origin+calls[1].pathname,base)
  assert.equal(calls[1].searchParams.get('discussion'),'1')
  assert.ok(JSON.stringify(result.posts).includes('Second'))
})
test('Count-only request does not disclose visible comment text',async()=>{
  let count=0
  const result = await run(['t.me/sample_feed/42','--comment-count'],async()=>++count===1?post('main','42','sample_feed'):widget(comments))
  assert.equal(count,2)
  assert.ok(JSON.stringify(result.posts).includes('19'))
  assert.ok(!JSON.stringify(result.posts).includes('Second'))
})
test('Reject a channel-wide text download before network access',async()=>{
  let calls=0
  await assert.rejects(async()=>run(['t.me/sample','--comments','3'],async()=>{calls++;return feed}))
  assert.equal(calls,0)
})

test('Orphan attribute quote and > inside a quoted value cannot swallow later posts',()=>{
  const partial = '<a class="tgme_widget_message_reply" href="https://example.invalid" ">'+body('bad')+'</a>'
  const rows = extract(wrap(partial+body('<span title="x > y">one</span>'))+post('two','43'),{channel:'sample'})
  assert.deepEqual(rows.map(p=>p.text),['two','one'])
})
test('Comment-count fan-out has an explicit limit',async()=>{
  let calls=0
  await assert.rejects(run(['t.me/sample','--limit','6','--comment-count'],async()=>{calls++;return feed}))
  assert.equal(calls,0)
})
test('One failed widget stops further discussion requests and retains posts',async()=>{
  let calls=0
  const r=await run(['t.me/sample','--limit','2','--comment-count'],async()=>{
    if (++calls===1)return feed
    throw Error('Preview HTTP 429')
  })
  assert.equal(calls,2)
  assert.deepEqual(r.posts.map(row=>row.comments.status),['error','skipped'])
})
test('Paging with overlap, an exclusive cursor and no progress',async()=>{
  const calls=[]
  const r=await run(['t.me/sample','--limit','5'],async u=>{
    calls.push(u)
    return calls.length===1 ? post('a','40')+post('b','39') : post('b','39')+post('c','37')
  })
  assert.deepEqual(r.posts.map(o=>o.text),['a','b','c'])
  assert.deepEqual(calls,['https://t.me/s/sample','https://t.me/s/sample?before=39','https://t.me/s/sample?before=37'])
  assert.ok(r.warning)
})
test('Missing IDs and hidden reactions cannot be inferred',async()=>{
  const r=extract(wrap(body('x')+'<div hidden>'+metrics('55','7')+'</div>'),opts)
  assert.equal(r[0].reactions,null)
  assert.equal(r[0].views,null)
  await assert.rejects(run(['t.me/sample/45'],async()=>feed))
})
test('No widget request for a saved page with a missing discussion file',async()=>{
  let calls=0
  await assert.rejects(run(['t.me/sample/42','--html','fake','--comments','1'],async()=>{calls++;return feed}))
  assert.equal(calls,0)
})
test('An explicit zero count and an unavailable discussion stay different',()=>{
  assert.equal(discussion(widget('','0'),base,0).total,'0')
  assert.equal(discussion('<form class="js-new_message_form"></form>',base,0).total,null)
})
test('Widget with a mismatched comment permalink is rejected',()=>{
  noDiscussion(()=>discussion(widget(comment('35',body('wrong'),'https://t.me/sample_feed/41')),base,4))
})
test('End-to-end offline example with only stats and two latest replies',async()=>{
  const file=filename=>require('node:path').join(__dirname,filename)
  const r=await run(['t.me/sample_feed/42','--stats-only','--comments','2','--html',file('preview.html'),'--widget',file('discussion.html')],async()=>{throw Error('No network')})
  const p=r.posts[0]
  assert.equal(p.text,undefined)
  assert.equal(p.views,'12.3K')
  assert.equal(p.comments.total,'73')
  assert.equal(p.comments.status,'partial')
  assert.deepEqual(p.comments.items.map(x=>x.text),['On Saturday. 🌿','A & B\nmeet outside.'])
})
test('Built-in HTTP client rejects redirects, non-HTML, errors and large responses',async()=>{
  const keys=Object.keys(process.env).filter(k=>/^(https?|all)_proxy$/i.test(k))
  const save=keys.map(k=>[k,process.env[k]])
  const old=globalThis.fetch
  try {
    for(const key of keys)delete process.env[key]
    for(const [status,type,html] of [[302,'text/html',feed],[429,'text/html',feed],[200,'application/json',feed],[200,'text/html',feed+'x'.repeat(4194304)]]){
      let calls=0
      globalThis.fetch=async(u,opt)=>{
        assert.equal(u,'https://t.me/s/sample/42')
        assert.equal(opt.redirect,'manual')
        calls++
        return new Response(html,{status,headers:{'Content-Type':type}})
      }
      await assert.rejects(run(['t.me/sample/42']))
      assert.equal(calls,1)
    }
    globalThis.fetch=async()=>new Response(feed,{headers:{'Content-Type':'text/html;charset=utf-8'}})
    assert.equal((await run(['t.me/sample/42'])).posts[0].url,url)
    process.env.HTTPS_PROXY='http://proxy.invalid'
    await assert.rejects(run(['t.me/sample/42']),/Proxy detected/)
  } finally {
    delete process.env.HTTPS_PROXY
    for(const [k,v] of save)process.env[k]=v
    globalThis.fetch=old
  }
})

const logo = '<a class="tgme_widget_message_bubble_logo" href="//core.telegram.org/widgets">Logo</a>'
const poll = '<div class="js-messages_more autoload hide" data-after="35"></div>'
const headerLink = (s,link=logo)=>s.replace('<h3>',link+'<h3>')
test('A widget logo and a hidden poll do not imply a mismatch or missing messages',()=>{
  const out=discussion(headerLink(widget(comments,'2'))+poll,base,50)
  assert.equal(out.status,'complete')
  assert.equal(out.items.length,2)
  assert.equal(out.total,'2')
})
test('A real post link cannot impersonate a documentation logo',()=>{
  const bad=logo.replace('//core.telegram.org/widgets','https://t.me/sample_feed/43')
  noDiscussion(()=>discussion(headerLink(widget(comments),bad),base,50))
  noDiscussion(()=>discussion(headerLink(widget(comments,'2','https://t.me/sample_feed/43')),base,50))
})
test('An older-page cursor still means partial coverage',()=>{
  const html=headerLink(widget(comments,'2'))+poll.replace('data-after','data-before')
  assert.equal(discussion(html,base,50).status,'partial')
})
test('Comment count remains separate from a single loaded item',()=>{
  const html=headerLink(widget(comment('35',body('test')),'30'))+poll
  assert.deepEqual(discussion(html,base,0),{status:'count',total:'30'})
  assert.equal(discussion(html,base,50).status,'partial')
})
test('Unsupported attachments and video replies retain their IDs, never the quote',()=>{
  const video='<a class="tgme_widget_message_video_player"><div class="message_media_not_supported"></div></a>'
  const unsupported='<div class="message_media_not_supported">Open app</div>'
  const h=widget(comment('35',reply+video)+comment('34',reply+unsupported),'2')
  const d=discussion(h,base,50)
  assert.deepEqual(d.items.map(x=>[x.media,x.text]),[['video',''],['unsupported','']])
})
test('Paid stars, large custom emoji IDs and service entries stay distinct',()=>{
  const h=wrap('<div class="tgme_widget_message_reactions"><span class="tgme_reaction tgme_reaction_paid"><i class="icon icon-telegram-stars"></i>1</span><span class="tgme_reaction"><tg-emoji emoji-id="9007199254740999871"></tg-emoji>4</span></div>')
  assert.deepEqual(extract(h,opts)[0].reactions,[{emoji:null,type:'stars',count:'1'},{emoji:null,type:'custom',customId:'9007199254740999871',count:'4'}])
  const row=extract(post('notice').replace('js-widget_message','js-widget_message service_message'),opts)[0]
  assert.equal(row.service,true)
  assert.equal(row.views,null)
})

test('Handle and before cursor are normalized once and exclude the anchor',async()=>{
  const calls=[]
  const result=await run(['@sample','--before','43','--limit','2'],async u=>{calls.push(u);return feed})
  assert.deepEqual(calls,['https://t.me/s/sample?before=43'])
  assert.deepEqual(result.posts.map(r=>r.url),[url,'https://t.me/sample/41'])
  let attempts=0
  for (const a of [[url,'--before','3'],['@sample','--before','0'],['@sample','--before','1&x=y'],['@joinchat']])
    await assert.rejects(run(a,async()=>{attempts++;return feed}))
  assert.equal(attempts,0)
})

const emptyNotice='<div class="tme_no_messages_found">Be the first to add a comment</div>'
const emptyWidget=widget(emptyNotice).replace('19 comments','Comments')+poll.replace('35','')
test('Verified first-comment invitation means zero for counts, lists and threads',async()=>{
  assert.deepEqual(discussion(emptyWidget,base,0),{status:'count',total:'0'})
  assert.deepEqual(discussion(emptyWidget,base,5),{status:'complete',total:'0',items:[]})
  let calls=0
  const r=await run([base,'--comments','all','--threads'],async()=>++calls===1?post('x','42','sample_feed'):emptyWidget)
  assert.equal(calls,2)
  const {status,total,loaded,threads}=r.posts[0].comments
  assert.deepEqual({status,total,loaded,threads},{status:'complete',total:'0',loaded:0,threads:[]})
})
test('Ambiguous, disabled and unverified discussions never imply zero',()=>{
  for (const html of [
    emptyWidget.replace('Be the first to add a comment','Discussion is not available at the moment.'),
    emptyWidget.replace('Be the first to add a comment',''),
    emptyWidget.replace('js-new_message_form','disabled'),
    emptyWidget.replace(base,base+'1'),emptyWidget.replace('<a href=', '<a data-href='),
    emptyWidget.replace('data-after=""','data-before="30"'),emptyWidget+poll,
    emptyWidget.replace('autoload hide',''),emptyWidget.replace('Comments','Loading'),
    emptyWidget.replace(emptyNotice,emptyNotice+emptyNotice),emptyWidget.replace('</form>',''),
    emptyWidget+'<div data-post-id="12"></div>'
  ]) noDiscussion(()=>discussion(html,base,0))
  noDiscussion(()=>discussion(emptyWidget,base,0,null,true))
})
test('An invitation cannot override a visible count or existing replies',()=>{
  assert.equal(discussion(widget(emptyNotice,'7'),base,0).total,'7')
  assert.equal(discussion(emptyWidget+comments,base,0).total,null)
  assert.equal(discussion(emptyWidget+comments,base,2).items.length,2)
})
