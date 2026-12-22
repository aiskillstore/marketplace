'use strict'
// Synthetic public previews only. Outbound URLs are inert fixture values.
const assert = require('node:assert/strict')
const test = require('node:test')
globalThis.fetch = async () => { throw Error('No network in field tests') }
const {run,extract} = require('../scripts/read.cjs')

const postURL = 'https://t.me/sample_feed/42'
const timestamp = '2025-06-07T09:10:11+00:00'
const body = s => '<div class="tgme_widget_message_text js-message_text">'+s+'</div>'
const anchor = (href,label='Here') => '<a href="'+href+'">'+label+'</a>'
const author = name => '<div class="tgme_widget_message_author">'+
  '<a class="tgme_widget_message_author_name" href="https://t.me/display_profile">'+name+'</a></div>'
const reactions = count => '<div class="tgme_widget_message_reactions js-message_reactions">'+
  '<span class="tgme_reaction"><i><b>👍</b></i>'+count+'</span></div>'
const stamp = (url,time) => '<a class="tgme_widget_message_date" href="'+url+'">'+
  (time ? '<time datetime="'+time+'">09:10</time>' : '')+'</a>'
const bubble = s => '<div class="tgme_widget_message_bubble">'+s+'</div>'
const quote = '<div class="tgme_widget_message_reply js-reply_to" data-reply-to="11">'+
  author('Quoted display name')+body(anchor('https://example.org/quote','Quoted label'))+
  reactions('999')+stamp(postURL+'?comment=11','1999-01-01T00:00:00Z')+'</div>'
const post = s => '<div data-post="sample_feed/42">'+bubble(s)+'</div>'
const preview = post(quote+body(anchor('https://example.org/post?a=1&amp;b=2','<b>Read</b> &amp; share'))+
  '<span class="tgme_widget_message_views">2.7K</span>'+reactions('47')+stamp(postURL,timestamp))
const comment = (id,s,time) => '<div data-post-id="'+id+'" class="js-widget_message">'+
  bubble(s+stamp(postURL+'?comment='+id,time))+'</div>'
const widget = '<div class="tgme_post_discussion_header_wrap"><span class="js-header">3 comments</span>'+
  anchor(postURL,'Source')+'</div>'+
  comment('10',body('No metadata'))+
  comment('11',body(anchor('https://example.org/first')))+
  comment('12',quote+author('Ira &amp; Co')+body(anchor('https://example.org/second'))+reactions('4'),timestamp)

async function read(flags,mode=['--comments','3']) {
  const requests=[]
  const result=await run([postURL,...mode,...flags],async url=>{
    requests.push(String(url))
    if(requests.length>2) throw Error('Unexpected extra request')
    return requests.length===1 ? preview : widget
  })
  assert.equal(requests.length,mode.length ? 2 : 1)
  assert.equal(requests[0],'https://t.me/s/sample_feed/42')
  if(mode.length) assert.equal(requests[1].split('?')[0],postURL)
  return result.posts[0]
}

test('Links in the visible body keep label, destination and document order',async()=>{
  const row=await read(['--links'])
  assert.deepEqual(row.links,[{text:'Read & share',url:'https://example.org/post?a=1&b=2'}])
  const [newer,older,empty]=row.comments.items
  assert.equal(newer.text,older.text)
  assert.deepEqual(newer.links,[{text:'Here',url:'https://example.org/second'}])
  assert.deepEqual(older.links,[{text:'Here',url:'https://example.org/first'}])
  assert.deepEqual(empty.links,[])
  assert.equal(newer.author,undefined)
  assert.equal(row.views,undefined)
})
test('Body links exclude credentials, non-HTTP schemes, hidden markup and preview cards',()=>{
  const rejected=['javascript:void(0)','data:text/plain,value','mailto:test@example.org',
    'tg://resolve?domain=sample','//example.org/path','/path','https://user:pass@example.org/a']
  const html=post(quote+body(
    anchor('https://example.org/a')+rejected.map(h=>anchor(h)).join('')+
    '<div hidden>'+anchor('https://example.org/hidden')+'</div>'+
    '<span aria-hidden="true">'+anchor('https://example.org/invisible')+'</span>'+
    '<div class="tgme_widget_message_link_preview">'+anchor('https://example.org/card')+'</div>'+
    anchor('http://example.org/b'))+anchor('https://example.org/footer'))
  const [row]=extract(html,{channel:'sample_feed',links:true})
  assert.deepEqual(row.links,[{text:'Here',url:'https://example.org/a'},{text:'Here',url:'http://example.org/b'}])
  const [empty]=extract(post(body('Plain text')),{channel:'sample_feed',links:true})
  assert.deepEqual(empty.links,[])
})
test('Metadata uses the current author, date and reactions only, with explicit missing values',async()=>{
  const row=await read(['--meta'])
  assert.equal(row.views,'2.7K')
  assert.equal(row.date,timestamp)
  assert.deepEqual(row.reactions,[{emoji:'👍',count:'47'}])
  const [reply,,empty]=row.comments.items
  assert.equal(reply.author,'Ira & Co')
  assert.equal(reply.date,timestamp)
  assert.equal(reply.replyTo,'11')
  assert.deepEqual(reply.reactions,[{emoji:'👍',count:'4'}])
  assert.equal(reply.links,undefined)
  for (const field of ['author','date','reactions']) assert.equal(empty[field],null)
  assert.doesNotMatch(JSON.stringify(row),/display_profile|Quoted|999|1999-01-01/)
})
test('Plain and post-only statistics keep extra comment fields out of the result',async()=>{
  for(const flags of [[],['--stats']]){
    const row=await read(flags)
    assert.equal(row.links,undefined)
    assert.deepEqual(row.comments.items[0],{url:postURL+'?comment=12',text:'Here'})
    assert.equal(row.comments.details,undefined)
  }
})
for(const format of ['--compact','--threads']) {
  test(format+' stores optional fields by ID without changing the short representation',async()=>{
    const plain=(await read([format])).comments
    const rich=(await read([format,'--meta','--links'])).comments
    const key=format==='--compact'?'rows':'threads'
    assert.ok(Array.isArray(plain[key]))
    assert.deepEqual(rich[key],plain[key])
    assert.equal(plain.details,undefined)
    assert.equal(rich.details['12'].author,'Ira & Co')
    assert.equal(rich.details['12'].date,timestamp)
    assert.deepEqual(rich.details['12'].reactions,[{emoji:'👍',count:'4'}])
    assert.equal(rich.details['12'].links[0].url,'https://example.org/second')
    assert.equal(rich.details['11'].links[0].url,'https://example.org/first')
    assert.equal(rich.details['10'].links,undefined)
  })
}
test('Count-only exposes no comment fields even when post metadata and links are requested',async()=>{
  const row=await read(['--links','--meta'],['--comment-count'])
  assert.equal(row.comments.total,'3')
  assert.equal(row.links.length,1)
  assert.doesNotMatch(JSON.stringify(row),/Here|Ira|No metadata|example\.org\/(first|second)|\?comment=/)
  for (const key of ['items','rows','threads','details']) assert.equal(row.comments[key],undefined)
})
test('Sparse links omit empty lists and retain both identical captions in context',async()=>{
  const c=(await read(['--links','--threads'])).comments
  assert.deepEqual(Object.keys(c.details),['11','12'])
  assert.deepEqual(c.threads,[['11 Here','12 Here'],'10 No metadata'])
})
test('An optional signature and forwarding label must not be inferred from a quote',()=>{
  const s='<span class="tgme_widget_message_from_author">Original</span>'+
    '<span class="tgme_widget_message_forwarded_from_name">Source</span>'
  const q='<div class="js-reply_to">'+s.replace('Original','Wrong')+'</div>'
  const opt={channel:'sample_feed',meta:true}
  const [r]=extract(post(q+body('Body')+s),opt)
  assert.equal(r.signature,'Original')
  assert.equal(r.forwardedFrom,'Source')
  assert.equal(extract(post(q+body('Body')),opt)[0].signature,null)
})

const unsupported='<div class="message_media_not_supported">Open Telegram</div>'
const card=(description='One &amp; two&#33;\n🌿',id='42')=>'<html><head>'+
  '<meta property="al:ios:url" content="tg://resolve?domain=Sample_Feed&amp;post='+id+'">'+
  '<meta property="al:android:url" content="tg://resolve?domain=sample_feed&amp;post='+id+'">'+
  '<meta property="og:description" content="'+description+'"></head><body></body></html>'
test('Unsupported posts use only their verified description and preserve counters and links',async()=>{
  const calls=[]
  const r=await run([postURL,'--stats','--links'],async url=>{
    calls.push(url)
    return calls.length===1 ? post(quote+unsupported+reactions('7')) : card()
  })
  assert.deepEqual(calls,['https://t.me/s/sample_feed/42',postURL])
  const row=r.posts[0]
  assert.equal(row.text,'One & two!\n🌿')
  assert.equal(row.textSource,'og:description')
  assert.deepEqual(row.links,[])
  assert.equal(row.reactions[0].count,'7')
})
test('Wrong, conflicting, generic or incomplete cards never supply text',async()=>{
  for(const html of [
    card('Wrong','41'),card().replace('Sample_Feed','other'),card().replace(/al:/g,'other:'),
    card().replace('</head>','<meta property="og:description" content="Conflict"></head>'),
    card().replace('</head>','<meta property="og:url" content="https://t.me/sample_feed/43"></head>'),
    card().split('</head>')[0],card(''),card('You can view and join @sample_feed right away.'),
    '<script>'+card()+'</script>',card().replace('og:description','other')
  ]){
    const r=await run([postURL],async url=>url===postURL?html:post(unsupported))
    assert.equal(r.posts[0].text,'')
    assert.notEqual(r.posts[0].textSource,'og:description')
  }
})
test('No additional requests for stats, actual text, quotes or ordinary media',async()=>{
  for(const [content,flags] of [[unsupported,['--stats-only','--links']],[body('Original')+unsupported,[]],
    ['<video></video>',[]],['<div class="js-reply_to">'+unsupported+'</div>',[]]]){
    let calls=0
    const {posts}=await run([postURL,...flags],async()=>{calls++;return post(content)})
    assert.equal(calls,1)
    if(flags.length) assert.equal(posts[0].text,undefined)
    else assert.equal(posts[0].text,content.includes('Original')?'Original':'')
  }
})
test('Feed fallback is bounded and stops on a failed download without losing posts',async()=>{
  const html=Array.from({length:7},(_,i)=>post(unsupported).replace('feed/42','feed/'+(42-i))).join('')
  for(const failed of [false,true]){
    const calls=[]
    const out=await run(['@sample_feed','--limit','7'],async url=>{
      calls.push(url)
      if(calls.length===1)return html
      if(failed)throw Error('Preview HTTP 429.')
      return card('Description',url.split('/').pop())
    })
    assert.equal(out.posts.length,7)
    assert.equal(calls.length,failed?2:6)
    assert.equal(out.posts.filter(p=>p.text).length,failed?0:5)
    assert.ok(out.warning)
  }
})
