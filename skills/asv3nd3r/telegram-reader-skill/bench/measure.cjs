'use strict'
// Deterministic, invented HTML. No Telegram content or external requests.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {run}=require('../scripts/read.cjs')
global.fetch=async()=>{throw Error('Unexpected network call')}
const channel='example_feed', prefix='https://t.me/'+channel+'/'
const range=n=>Array.from({length:n},(_,i)=>i+1)
const span=(cls,text)=>'<span class="'+cls+'">'+text+'</span>'
const body=text=>span('tgme_widget_message_text',text)
const stamp=(url,i)=>'<a class="tgme_widget_message_date" href="'+url+'"><time datetime="2025-07-'+
  String(i).padStart(2,'0')+'T14:00:00+00:00">14:00</time></a>'
const reactions=i=>span('tgme_widget_message_reactions',['👍','🎉','🔥'].map((icon,j)=>
  span('tgme_reaction','<b>'+icon+'</b>'+(i+j))).join(''))
const feed=range(20).map(i=>'<div data-post="'+channel+'/'+i+'">'+body('Update '+i)+stamp(prefix+i,i)+
  span('tgme_widget_message_views',String(i*111))+reactions(i)+'</div>').join('')
const widget=(url,total)=>'<div class="tgme_post_discussion_header_wrap">'+span('js-header',total+' comments')+
  '<a href="'+url+'">Source</a></div>'
const counts=async u=>u.includes('?embed=')?widget(u.split('?')[0],Number(u.split('?')[0].split('/').pop())-1):feed
const post=prefix+'20'
const comments=widget(post,50)+range(50).map(i=>'<div class="js-widget_message" data-post-id="'+i+'">'+
  '<div class="tgme_widget_message_bubble">'+(i%5===1?'':'<a class="js-reply_to" data-reply-to="'+(i-1)+'"></a>')+
  span('tgme_widget_message_author_name','Example '+i)+body('Comment '+i+' on the update.')+reactions(i)+
  stamp(post+'?comment='+i,20)+'</div></div>').join('')
const discussion=async u=>u.includes('?embed=')?comments:feed
async function main(){
  const outputs={skill:[fs.readFileSync(path.join(__dirname,'../SKILL.md'),'utf8')]}
  for (const [mode,limit] of [['baseline',5],['table5',5],['table20',20],['summary',20]]) {
    outputs[mode]=[]
    for(let offset=0;offset<20;offset+=limit){
      const args=['@'+channel,'--comment-count','--limit',String(limit),'--before',String(21-offset)]
      args.push(mode==='baseline'?'--stats-only':mode==='summary'?'--summary':'--table')
      const result=await run(args,counts)
      if (mode==='summary') {
        assert.equal(result.summary.views.median,1165.5)
        assert.equal(result.summary.comments.sum,190)
      } else if(mode==='baseline') assert.equal(result.posts.length,limit)
      else {
        assert.equal(result.rows.length,limit)
        for (const [id,,,,status,total] of result.rows) {
          assert.equal(status,'count')
          assert.equal(Number(total),Number(id)-1)
        }
      }
      outputs[mode].push(JSON.stringify(result))
    }
  }
  for(const [key,flags] of Object.entries({full:['--meta'],author:['--fields','author'],tree:[]})){
    const r=await run([post,'--comments','all','--threads',...flags],discussion)
    const c=r.posts[0].comments
    assert.equal(c.loaded,50)
    assert.equal(c.threads.length,10)
    if(key==='author') assert.deepEqual(c.details['1'],{author:'Example 1'})
    outputs[key]=[JSON.stringify(r)]
  }
  const bytes=Object.fromEntries(Object.entries(outputs).map(([k,v])=>[k,v.reduce((n,s)=>n+Buffer.byteLength(s),0)]))
  console.log(JSON.stringify(process.argv.includes('--json')?outputs:bytes))
}
main().catch(e=>{console.error(e);process.exitCode=1})
