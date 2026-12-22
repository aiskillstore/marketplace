#!/usr/bin/env node
'use strict';
// Telegram Reader Skill. A bounded, non-executing reader for Telegram preview HTML.
const fs = require('node:fs');
const {parseArgs} = require('node:util');
const MAX = 4 * 1024 * 1024;
const ID = /^[1-9]\d{0,19}$/;
const reserved = new Set(('a addemoji addlist addstickers addstyle addtheme attach auction auth boost c call confirmphone contact giftcode invoice iv joinchat k login m nft passport premium premium_multigift privatepost proxy resolve s setlanguage share socks web z').split(' '));
function fail(message) { throw new Error(message); }

function target(input) {
  if (/^@\w{1,64}$/.test(input)) input='t.me/'+input.slice(1);
  const m = /^(?:https?:\/\/)?t\.me\/(?:s\/)?(\w{1,64})(?:\/([1-9]\d{0,19}))?\/?(?:\?([^#]*))?(?:#.*)?$/i.exec(input || '');
  if (!m || input.length > 4096 || /[\s\\\x00-\x1f\x7f]/.test(input) || reserved.has(m[1].toLowerCase()))
    fail('Expected a public t.me/channel or t.me/channel/id URL.');
  const link={channel:m[1],id:m[2]};
  for (const [key,value] of new URLSearchParams(m[3] || '')) {
    if (key==='comment' && link.id && !link.focus && ID.test(value)) link.focus=value;
    else if (!/^(?:utm_\w+|fbclid|gclid|ref)$/i.test(key))
      fail('Expected a public post, channel or a single ?comment=ID.');
  }
  return link;
}

// Decode common named references and Unicode scalar values. Preserve unknown entities.
const names = new Map(Object.entries({
  amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',hellip:'…',
  laquo:'«',raquo:'»',lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”',copy:'©',reg:'®',trade:'™',
  euro:'€',bull:'•',middot:'·',shy:'\u00ad',zwj:'\u200d',zwnj:'\u200c',lrm:'\u200e',
  rlm:'\u200f',thinsp:'\u2009',eacute:'é',alpha:'α',rarr:'→',ensp:'\u2002',emsp:'\u2003'
}));
function decode(s) {
  return s.replace(/&(#(?:x[\da-f]+|\d+)|[a-z]+);/gi,(all,k)=>{
    if (k[0] !== '#') return names.get(k) ?? all;
    const n = Number(k.slice(1).replace(/^x/i,'0x'));
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '�';
  });
}

const voidTag = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const skip = new Set('js-reply_tpl js-message_reply_text js-reply_to tgme_widget_message_reply tgme_widget_message_link_preview'.split(' '));
const boundary = a => 'data-post' in a || 'data-post-id' in a;
const has = (n, cl) => n.classes.includes(cl);
function tree(html) {
  if (Buffer.byteLength(html) > MAX) fail('Page too large.');
  const root = {tag:'',children:[],classes:[],a:{}};
  const stack = [root];
  let p = 0, nodes = 0;
  html = html.replace(/\r\n?/g,'\n');
  while (p < html.length) {
    const parent = stack.at(-1);
    if (++nodes > 100000 || stack.length > 160) fail('Page too complex.');
    if (html.startsWith('<!--',p)) {
      const e = html.indexOf('-->',p+4);
      if (e < 0) fail('Incomplete HTML comment.');
      p = e+3;
      continue;
    }
    if (html[p] !== '<' || !/[a-z/!?]/i.test(html[p+1] || '')) {
      const end = html.indexOf('<',p+1);
      const next = end < 0 ? html.length : end;
      if (!parent.hidden) parent.children.push(html.slice(p,next));
      p = next;
      continue;
    }
    let end = p+1, quote = '';
    for (; end < html.length; end++) {
      const c = html[end];
      if (quote) { if (quote === c) quote = ''; }
      else if (c === '"' || c === "'") {
        // Telegram sometimes emits a stray quote after a completed href.
        let prev = end-1;
        while (prev > p && /\s/.test(html[prev])) prev--;
        if (html[prev] === '=') quote = c;
      }
      else if (c === '>') break;
    }
    if (end >= html.length) fail('Incomplete HTML tag.');
    const tagText = html.slice(p+1,end);
    p = end+1;
    const m = /^(\/?)([a-z][\w:-]*)/i.exec(tagText);
    if (!m) continue;
    const tag = m[2].toLowerCase();
    if (m[1]) {
      let i = stack.length-1;
      while (i && stack[i].tag !== tag) i--;
      if (i) {
        while (stack.length > i) {
          const node = stack.pop();
          node.closed = node.tag === tag;
        }
      }
      continue;
    }
    if (/^(script|style|textarea|title|iframe|noscript)$/.test(tag)) {
      const close = new RegExp('</'+tag+'\\s*>','ig');
      close.lastIndex = p;
      if (!close.exec(html)) fail('Incomplete HTML block.');
      p = close.lastIndex;
      continue;
    }
    const a = Object.create(null);
    for (const u of tagText.slice(m[0].length).matchAll(/([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g))
      a[u[1].toLowerCase()] ??= decode(u[2] ?? u[3] ?? u[4] ?? '');
    const classes = (a.class || '').split(/\s+/);
    // Capture only Telegram's direct reply marker, never the quoted body.
    if (!parent.hidden && tag !== 'template' && has(parent,'tgme_widget_message_bubble') &&
        (classes.includes('js-reply_to') || classes.includes('tgme_widget_message_reply')) &&
        !classes.includes('js-reply_tpl') && !('hidden' in a) && a['aria-hidden']!=='true')
      (parent.replyIds??=[]).push(a['data-reply-to']);
    const hidden = parent.hidden || tag === 'template' || 'hidden' in a || a['aria-hidden'] === 'true' || classes.some(c=>skip.has(c));
    const node = {tag,classes,a,children:[],hidden};
    if (!hidden) parent.children.push(node);
    if (!voidTag.has(tag)) stack.push(node);
  }
  return root;
}

// Stop at a match. A nested post never supplies the parent post's text or metrics.
function find(n, test, out=[]) {
  for (const c of n.children) {
    if (typeof c === 'string') continue;
    if (test(c)) out.push(c);
    else if (!boundary(c.a)) find(c,test,out);
  }
  return out;
}
const by = (n,cl) => find(n,c=>has(c,cl));
function render(n) {
  if (typeof n === 'string') return decode(n);
  if (n.tag === 'br') return '\n';
  if (n.tag === 'img') return n.a.alt || '';
  if (boundary(n.a)) return '';
  const s = n.children.map(render).join('');
  return /^(div|p|pre|blockquote|li)$/.test(n.tag) ? '\n'+s+'\n' : s;
}
const text = n => n ? render(n).replace(/\u00a0/g,' ').trim() : '';
// Preserve the label and destination of each body link. Never dereference it.
function content(n,row,links,only=false) {
  const bodies=by(n,'tgme_widget_message_text');
  if (bodies.length>1) fail('Ambiguous message body.');
  const body=bodies[0];
  if (!only) row.text=text(body);
  if (!links) return;
  row.links=[];
  if (!body) return;
  for (const a of find(body,c=>c.tag==='a' && !boundary(c.a))) {
    const href=a.a.href;
    if (!/^https?:\/\/[^/\\?#\s]/i.test(href) || /[\s\\\x00-\x1f\x7f]/.test(href)) continue;
    let u;
    try { u=new URL(href); } catch { continue; }
    if (u.username || u.password) continue;
    row.links.push({text:text(a),url:href});
  }
}
function oneLabel(n,cl) {
  const nodes=by(n,cl);
  return nodes.length===1 ? text(nodes[0])||null : null;
}
const counter = s => /^\d[\d ,.\u202f]*(?:[KMBКМ]|тыс\.?|млн)?$/iu.test(s) ? s : null;
function metrics(n) {
  const views = by(n,'tgme_widget_message_views');
  const reactions = by(n,'tgme_widget_message_reactions').flatMap(group =>
    by(group,'tgme_reaction').map(item=>{
      const icon = find(item,c=>c.tag === 'b' || c.tag === 'img')[0];
      const emoji = text(icon);
      const value = text(item);
      const count = counter(emoji && value.startsWith(emoji) ? value.slice(emoji.length).trim() : value);
      if (has(item,'tgme_reaction_paid') || by(item,'icon-telegram-stars').length)
        return {emoji:null,type:'stars',count};
      const custom = find(item,c=>c.tag==='tg-emoji')[0];
      if (custom) {
        const id = custom.a['emoji-id'];
        return {emoji:emoji||null,type:'custom',customId:ID.test(id)?id:null,count};
      }
      return {emoji:emoji || null,count};
    }));
  const date = by(n,'tgme_widget_message_date')[0];
  return {
    ...(has(n,'service_message') ? {service:true} : {}),
    date:date && find(date,c=>c.tag==='time')[0]?.a.datetime || null,
    views:views.length === 1 ? counter(text(views[0])) : null,
    reactions:reactions.length ? reactions : null
  };
}

const newest = (a,b) => b.length-a.length || b.localeCompare(a);
function unique(copies) {
  if (new Set(copies.map(x=>JSON.stringify(x))).size > 1) fail('Conflicting copies of one message.');
  return copies[0];
}
function extract(html,{channel,id,before,limit=5,stats=false,only=false,links=false,meta=false}) {
  const groups = new Map();
  for (const n of find(tree(html),n=>'data-post' in n.a)) {
    const m = /^(\w+)\/([1-9]\d{0,19})$/.exec(n.a['data-post']);
    if (!m || m[1].toLowerCase() !== channel.toLowerCase()) continue;
    const k = m[2];
    if ((id != null && k !== String(id)) || (before && BigInt(k) >= BigInt(before))) continue;
    if (!groups.has(k)) groups.set(k,[]);
    groups.get(k).push(n);
  }
  return [...groups.keys()].sort(newest).slice(0,limit).map(k=>unique(groups.get(k).map(n=>{
    if (!n.closed) fail('Incomplete post in preview.');
    const row = {url:'https://t.me/'+n.a['data-post']};
    if (!only || links) content(n,row,links,only);
    if (row.text==='' && by(n,'message_media_not_supported').length && !has(n,'roundvideo_media'))
      row.textSource='unsupported';
    if (stats || only || meta) Object.assign(row,metrics(n));
    if (meta) {
      row.signature=oneLabel(n,'tgme_widget_message_from_author');
      row.forwardedFrom=oneLabel(n,'tgme_widget_message_forwarded_from_name');
    }
    return row;
  })));
}

// The public share card may contain a shortened description. Check its app
// links against the exact post. Never use these fields as fetch destinations.
function description(html,url) {
  const heads=find(tree(html),n=>n.tag==='head');
  if (heads.length!==1 || !heads[0].closed) return '';
  const tags=find(heads[0],n=>n.tag==='meta');
  const fields=key=>tags.filter(n=>n.a.property===key).map(n=>n.a.content?.trim() || '');
  const {channel,id}=target(url);
  const expected='tg://resolve?domain='+channel.toLowerCase()+'&post='+id;
  const app=[...fields('al:ios:url'),...fields('al:android:url')];
  if (!app.length || app.some(x=>x.toLowerCase()!==expected) ||
      fields('og:url').some(x=>x.toLowerCase()!==url.toLowerCase())) return '';
  const values=fields('og:description');
  if (values.length!==1 || /^You can (?:view and join|contact)\b/i.test(values[0])) return '';
  return values[0];
}

// Parse both the public embed and its older HTML fragments without running scripts.
function discussion(html,url,limit,meta,fragment=false,opt={}) {
  const root = tree(html);
  if (meta) {
    const cursors=by(root,'js-messages_more').filter(c=>'data-before' in c.a);
    if (cursors.length>1) fail('Conflicting pagination links.');
    meta.before=cursors[0]?.a['data-before'];
    meta.root=root;
  }
  const none = {status:'unavailable',total:null};
  const headers = by(root,'tgme_post_discussion_header_wrap');
  const messages = find(root,c=>has(c,'js-widget_message') && 'data-post-id' in c.a);
  const notices=by(root,'tme_no_messages_found');
  const forms=by(root,'js-new_message_form');
  if (notices.length && !forms.length) return none;
  const header = headers[0];
  // Telegram puts a Widgets documentation logo next to the post link.
  // Exclude that one link only. Still verify every other link and comment ID.
  const links = header ? find(header,c=>c.tag === 'a' && c.a.href &&
    !(has(c,'tgme_widget_message_bubble_logo') && /^(?:https:)?\/\/core\.telegram\.org\/widgets\/?$/.test(c.a.href))) : [];
  const matches = (href,expected) => (href || '').toLowerCase() === expected.toLowerCase();
  if (headers.length>1 || links.some(a=>!matches(a.a.href,url))) fail('Discussion belongs to a different post.');
  const counts = by(header || root,'js-header');
  const label = counts.length===1 ? text(counts[0]) : '';
  const shown = /^(\d(?:[\d.,\u202f ]*\d)?(?:\s*[KMBКМ])?)(?=\s|$)/iu.exec(label);
  const total = shown ? shown[1] : null;
  const controls = by(root,'js-messages_more');
  if (!messages.length && total==null) {
    // Both disabled and empty discussions use the same CSS class. A hidden
    // poll with an empty data-after waits for the very first comment.
    if (fragment || !header?.closed || links.length!==1 || label!=='Comments' ||
        notices.length!==1 || !notices[0].closed || text(notices[0])!=='Be the first to add a comment' ||
        forms.length!==1 || forms[0].tag!=='form' || !forms[0].closed ||
        find(root,n=>'data-post-id' in n.a).length || controls.length>1 ||
        controls.some(c=>!has(c,'hide') || !has(c,'autoload') || c.a['data-after']!=='' || 'data-before' in c.a))
      return none;
    return limit ? {status:'complete',total:'0',items:[]} : {status:'count',total:'0'};
  }
  const rows = new Map();
  for (const n of messages) {
    const id = n.a['data-post-id'];
    if (!n.closed || !ID.test(id)) fail('Incomplete discussion message.');
    const permalink = url+'?comment='+id;
    const dates = by(n,'tgme_widget_message_date');
    if (((fragment || !links.length) && !dates.length) || dates.some(d=>!matches(d.a.href,permalink)))
      fail('Unverified comment link.');
    if (limit) {
      const item={url:permalink};
      content(n,item,opt.links);
      const full=opt.meta && !opt.fields;
      if (full || opt.fields?.includes('author')) item.author=oneLabel(n,'tgme_widget_message_author_name');
      if (full || opt.save || opt.fields?.includes('date'))
        item.date=dates[0] && find(dates[0],c=>c.tag==='time')[0]?.a.datetime || null;
      if (full || opt.fields?.includes('reactions')) item.reactions=metrics(n).reactions;
      if (opt.threads || full || opt.save) {
        const ids=by(n,'tgme_widget_message_bubble').flatMap(b=>b.replyIds || []);
        if (ids.length) item.replyTo=ids.length===1 && ID.test(ids[0]) && BigInt(ids[0])<BigInt(id) ? ids[0] : '?';
      }
      if (!item.text) {
        if (by(n,'tgme_widget_message_video_player').length) item.media = 'video';
        else if (by(n,'tgme_widget_message_photo_wrap').length) item.media = 'photo';
        else if (by(n,'message_media_not_supported').length) item.media = 'unsupported';
        else item.media = 'no_visible_text';
      }
      if (rows.has(id)) unique([rows.get(id),item]);
      rows.set(id,item);
    }
  }
  if (!messages.length && !links.length) return none;
  if (total==='0' && messages.length) fail('Contradictory comment total.');
  if (!limit) return {status:total==null?'unknown':'count',total};
  const items = [...rows.keys()].sort(newest).slice(0,limit).map(k=>rows.get(k));
  // A hidden data-after poll for future messages can exist on a complete page.
  const unresolved = controls.some(c=>
    !(has(c,'hide') && has(c,'autoload') && c.a['data-after']) &&
    (!c.a['data-before'] || c.a['data-after']));
  if (meta) meta.unresolved=unresolved;
  const partial = unresolved || controls.some(c=>c.a['data-before']) || exactTotal(total)!==items.length;
  return {status:partial?'partial':'complete',total,items};
}


// These routing fields belong only to this public embed. Keep them out of output.
function widgetRequest(root,html) {
  const forms = by(root,'js-new_message_form');
  if (forms.length !== 1) fail('Missing widget form.');
  const fields = {};
  for (const key of ['peer','top_msg_id','discussion_hash']) {
    const a = find(forms[0],c=>c.tag==='input' && c.a.name===key);
    const v = a[0]?.a.value;
    if (a.length !== 1 || !v || v.length>256 || /[\s\x00-\x1f]/.test(v)) fail('Invalid widget fields.');
    fields[key] = v;
  }
  if (!ID.test(fields.top_msg_id)) fail('Invalid discussion ID.');
  const config = /TWidgetAuth\.init\(\s*(\{[^\r\n]{1,16384}?\})\s*\);/.exec(html);
  let endpoint;
  try { endpoint = JSON.parse(config?.[1] || '{}').api_url; } catch {}
  // Refuse all other origins, paths, methods and query fields.
  if (typeof endpoint !== 'string' || !/^https:\/\/t\.me\/api\/method\?api_hash=[\w-]{1,256}$/.test(endpoint))
    fail('Unexpected widget endpoint.');
  return {endpoint,fields};
}

const MAX_COMMENTS=2000, MAX_PAGES=100;
const idOf = row=>row.url.split('?comment=')[1];
function exactTotal(s) {
  if (!s || !/^(?:\d+|\d{1,3}(?:[ ,.\u202f]\d{3})+)$/.test(s)) return null;
  return Number(s.replace(/\D/g,''));
}
async function readComments(html,url,limit,get,opt) {
  if (limit<=50) return discussion(html,url,limit,null,false,opt);
  const meta={};
  const first=discussion(html,url,limit,meta,false,opt);
  if (!first.items) return first;
  let pages=1, total=first.total, before=meta.before, reason, changed=false;
  let unresolved=meta.unresolved;
  const rows=new Map(first.items.map(item=>[idOf(item),item]));
  let request;
  // IDs descend across pages. Replies to a found target are already in hand.
  while (before && rows.size<limit && !rows.has(opt.focus)) {
    if (!get) { reason='offline_first_page'; break; }
    if (pages>=MAX_PAGES) { reason='page_limit'; break; }
    if (!ID.test(before)) { reason='invalid_cursor'; break; }
    try {
      request ??= widgetRequest(meta.root,html);
      if (get===download) await new Promise(resolve=>setTimeout(resolve,500));
      const raw=await get(request.endpoint,{method:'loadComments',...request.fields,before_id:before});
      let result;
      try { result=JSON.parse(raw); } catch { reason='invalid_widget_response'; break; }
      if (!result || result.ok!==true || typeof result.comments_html!=='string') {
        reason='widget_unavailable'; break;
      }
      const next={};
      const batch=discussion(result.comments_html,url,MAX_COMMENTS,next,true,opt);
      // Validate a whole page before committing it. Overlap at the cursor is allowed.
      const incoming=[];
      for (const item of batch.items || []) {
        const k=idOf(item);
        if (rows.has(k)) unique([rows.get(k),item]);
        else {
          if (BigInt(k)>=BigInt(before)) fail('Out-of-order page.');
          incoming.push([k,item]);
        }
      }
      if (!incoming.length) { reason='no_progress'; break; }
      for (const [k,item] of incoming) rows.set(k,item);
      pages++;
      unresolved ||= next.unresolved;
      if (Number.isSafeInteger(result.comments_cnt) && result.comments_cnt>=0) {
        const known=exactTotal(total);
        if (known!==null && result.comments_cnt!==known) changed=true;
        total=String(result.comments_cnt);
      }
      if (next.before && (!ID.test(next.before) || BigInt(next.before)>=BigInt(before))) {
        reason='cursor_not_older'; break;
      }
      before=next.before;
    } catch (e) {
      reason=/^Preview HTTP \d{3}\./.test(e.message) ? e.message.slice(0,16) : 'page_failed_verification_or_load';
      break;
    }
  }
  const items=[...rows.keys()].sort(newest).slice(0,limit).map(k=>rows.get(k));
  if (!reason && changed) reason='total_changed';
  if (!reason && unresolved) reason='unresolved_pagination';
  if (!reason && before && rows.has(opt.focus)) reason='focus_reached';
  if (!reason && (before || rows.size>limit)) reason=limit===MAX_COMMENTS?'safety_limit':'requested_limit';
  if (!reason && exactTotal(total)!==items.length) reason='total_unverified';
  return {status:reason?'partial':'complete',total,pages,...(reason?{reason}:{}),items};
}

// Rank only known roots with replies. An orphan's parent may be on a page
// outside this sample, so treating it as another root would distort the list.
function ranked(all,top) {
  const sizes=new Map(all.map(item=>[idOf(item),1]));
  for (const item of all) {
    const p=item.replyTo;
    if (sizes.has(p)) sizes.set(p,sizes.get(p)+sizes.get(idOf(item)));
  }
  const roots=all.filter(x=>!x.replyTo).map(idOf).filter(k=>sizes.get(k)>1)
    .sort((a,b)=>sizes.get(b)-sizes.get(a)||newest(a,b)).slice(0,top);
  return {ids:roots,sizes};
}
function selectComments(comments,{focus,top,threads}) {
  const all=comments.items;
  let roots,selection;
  if (top) {
    const {ids,sizes}=ranked(all,top);
    roots=ids;
    selection={threadSizes:roots.map(k=>sizes.get(k))};
  } else {
    roots=[focus];
    selection={focus,found:all.some(x=>idOf(x)===focus)};
  }
  // Reverse order visits parents before children. Never lift orphan replies.
  const selected=new Set(roots);
  const keep=new Set();
  for (let i=all.length-1;i>=0;i--) {
    const item=all[i],id=idOf(item);
    if (selected.has(id) || (threads && keep.has(item.replyTo))) keep.add(id);
  }
  const items=all.filter(item=>keep.has(idOf(item)));
  return {comments:{...comments,...selection,scanned:all.length,loaded:items.length,items},roots};
}

// Fields select metadata only. Keep IDs, text provenance and coverage intact.
const postFields=['date','views','reactions','signature','forwardedFrom'];
const commentFields=['author','date','reactions'];
function project(row,fields,keys) {
  if (fields) for (const k of keys) if (!fields.includes(k)) delete row[k];
}
function table(posts,opt) {
  const keys=opt.fields || postFields.slice(0,3);
  const counts=posts.some(p=>p.comments);
  const reasons=posts.some(p=>p.comments?.reason);
  const service=posts.some(p=>p.service);
  const urlPrefix=posts.length?posts[0].url.slice(0,posts[0].url.lastIndexOf('/')+1):'https://t.me/'+opt.channel+'/';
  const fields=['id',...keys];
  if (service) fields.push('service');
  if (counts) fields.push('commentStatus','commentTotal');
  if (reasons) fields.push('reason');
  const rows=posts.map(p=>{
    const row=[p.url.split('/').pop()];
    for (const k of keys) {
      if (k!=='reactions') row.push(p[k]??null);
      else row.push(p.reactions?.map(r=>[r.emoji,r.count,...(r.type?[r.type]:[]),
        ...(r.type==='custom'?[r.customId]:[])])??null);
    }
    if (service) row.push(!!p.service);
    if (counts) row.push(p.comments.status,p.comments.total);
    if (reasons) row.push(p.comments.reason??null);
    return row;
  });
  return {urlPrefix,fields,...(keys.includes('reactions')?{reactionFields:['emoji','count','type?','customId?']}:{}),rows};
}

// Only parse unambiguous public counter strings. Rounded displays stay labelled.
function numeric(s) {
  if (typeof s!=='string') return null;
  const match=/^(\d+(?:[.,]\d{1,2})?)\s*([KMBКМ]|тыс\.?|млн)$/iu.exec(s);
  if (match) {
    const scale=/^[kк]|^тыс/iu.test(match[2])?1e3:/^b$/i.test(match[2])?1e9:1e6;
    const n=Math.round(Number(match[1].replace(',','.'))*scale);
    return Number.isSafeInteger(n)?{n,rounded:true}:null;
  }
  if (!/^(?:\d+|\d{1,3}([ ,.\u202f])\d{3}(?:\1\d{3})*)$/.test(s)) return null;
  const n=Number(s.replace(/\D/g,''));
  return Number.isSafeInteger(n)?{n,rounded:false}:null;
}
function sumCounts(values) {
  if (!values.length || values.some(x=>!x)) return null;
  const n=values.reduce((total,x)=>total+x.n,0);
  if (!Number.isSafeInteger(n)) fail('Counter total exceeds safe precision.');
  return {n,rounded:values.some(x=>x.rounded)};
}
function summarize(posts) {
  const rows=posts.filter(p=>!p.service);
  const result={posts:rows.length,excludedService:posts.length-rows.length};
  function metric(read) {
    const data=rows.map(p=>({url:p.url,value:read(p)})).filter(x=>x.value)
      .sort((a,b)=>b.value.n-a.value.n);
    const known=data.length, mid=Math.floor(known/2);
    const total=sumCounts(data.map(x=>x.value));
    const median=!known?null:known%2?data[mid].value.n:(data[mid-1].value.n+data[mid].value.n)/2;
    return {known,unknown:rows.length-known,rounded:data.filter(x=>x.value.rounded).length,
      sum:total?.n??null,median,top:known?{url:data[0].url,value:data[0].value.n}:null};
  }
  const reactions=paid=>metric(p=>sumCounts((p.reactions||[])
    .filter(x=>(x.type==='stars')===paid).map(x=>numeric(x.count))));
  result.views=metric(p=>numeric(p.views));
  result.reactions=reactions(false);
  if (rows.some(p=>p.reactions?.some(x=>x.type==='stars'))) result.stars=reactions(true);
  if (posts.some(p=>p.comments)) {
    result.comments=metric(p=>p.comments?.status==='count'?numeric(p.comments.total):null);
    const failures=posts.filter(p=>['error','skipped'].includes(p.comments?.status));
    if (failures.length) result.commentErrors=failures.map(p=>[p.url,p.comments.status,p.comments.reason]);
  }
  return result;
}

// Never cut JSON strings or detach children from a branch to meet a byte cap.
// Limit whole records in their original order. Include the CLI's trailing LF.
function bounded(data,cap) {
  const bytes=x=>Buffer.byteLength(JSON.stringify(x))+1;
  if (!cap || bytes(data)<=cap) return data;
  const c=data.posts?.[0]?.comments;
  const key=c && ['threads','rows','items'].find(k=>Array.isArray(c[k]));
  const group=key ? c[key] : data.rows || data.index || data.posts;
  const notice={status:'partial',reason:'max_bytes',maxBytes:cap};
  const unit=key || (data.index?'branches':data.rows?'rows':'posts');
  if (!group?.length) return notice;
  function head(n) {
    const out={...data,output:{...notice,returned:n,available:group.length,unit}};
    const slice=group.slice(0,n);
    if (!key) {
      if (data.index) out.index=slice;
      else if (data.rows) out.rows=slice;
      else out.posts=slice;
      return out;
    }
    const selected={...c,[key]:slice,status:'partial'};
    const ids=new Set();
    if (key==='threads') {
      const stack=slice.slice();
      while (stack.length) {
        const item=stack.pop();
        if (Array.isArray(item)) stack.push(...item);
        else ids.add(item.match(/^\d+/)[0]);
      }
    } else for (const item of slice) ids.add(key==='rows'?item[0]:idOf(item));
    selected.loaded=ids.size;
    if (c.threadSizes) selected.threadSizes=c.threadSizes.slice(0,n);
    if (c.matchIds) selected.matchIds=c.matchIds.filter(id=>ids.has(id));
    for (const k of ['details','outside']) if (c[k])
      selected[k]=Object.fromEntries(Object.entries(c[k]).filter(([id])=>ids.has(id)));
    out.posts=[{...data.posts[0],comments:selected}];
    return out;
  }
  let lo=1,hi=group.length-1,best={...notice,returned:0,available:group.length,unit};
  while (lo<=hi) {
    const mid=Math.floor((lo+hi)/2),candidate=head(mid);
    if (bytes(candidate)<=cap) {best=candidate;lo=mid+1;}
    else hi=mid-1;
  }
  return best;
}

function present(data,opt) {
  if (data.posts) {
    const {posts,...info}=data;
    for (const post of posts) project(post,opt.fields,postFields);
    if (opt.table) data={...info,...table(posts,opt)};
    if (opt.summary) data={...info,summary:summarize(posts)};
  }
  return bounded(data,opt.maxBytes);
}

function organize(comments,url,opt) {
  if (!comments.items) return comments;
  let roots;
  if (opt.focus || opt.top) ({comments,roots}=selectComments(comments,opt));
  if (opt.fields) for (const row of comments.items) {
    project(row,opt.fields,commentFields);
    if (!opt.threads) delete row.replyTo;
  }
  if (!opt.threads && !opt.compact) return comments;
  const {items,...summary}=comments;
  const out={...summary,linkPrefix:url+'?comment='};
  if (opt.links || opt.meta || opt.fields) {
    for (const item of items) {
      const {url,text,media,...detail}=item;
      if (opt.threads) delete detail.replyTo;
      if (!detail.links?.length) delete detail.links;
      if (Object.keys(detail).length) (out.details??={})[idOf(item)]=detail;
    }
  }
  if (!opt.threads) {
    out.fields=['id','text','media?'];
    out.rows=items.map(item=>item.media ? [idOf(item),item.text,item.media] : [idOf(item),item.text]);
    return out;
  }
  // Encode bottom-up without recursion. One node per ID, including equal texts.
  const replies=new Map(items.map(item=>[idOf(item),[]]));
  out.loaded=items.length;
  const rootNodes=new Map();
  for (const item of items) {
    const id=idOf(item),children=replies.get(id);
    const tag=id+(item.media?'!'+item.media:' '+item.text);
    const branch=children.length ? [tag,...children] : tag;
    const parent=item.replyTo;
    if (replies.has(parent)) replies.get(parent).push(branch);
    else {
      if (parent) (out.outside??={})[id]=parent;
      rootNodes.set(id,branch);
    }
  }
  out.threads=opt.top ? roots.map(k=>rootNodes.get(k)) : [...rootNodes.values()];
  return out;
}

// A snapshot is an explicit, bounded, data-only file. Never persist widget HTML,
// pagination credentials, temporary form values or the network transport.
const FORMAT='read-telegram/1', SNAP_MAX=32*1024*1024;
function saveSnapshot(data,opt) {
  const c=data.posts[0].comments;
  if (opt.comments && !c?.items) fail('Discussion could not be verified. No snapshot written.');
  const header={format:FORMAT,savedAt:new Date().toISOString(),
    source:'https://t.me/'+opt.channel+(opt.id?'/'+opt.id:''),scope:c?'comments':'posts',
    meta:!!opt.meta,links:!!opt.links};
  const json=JSON.stringify({...header,...data});
  if (Buffer.byteLength(json)>SNAP_MAX) fail('Snapshot exceeds 32 MiB. Request fewer messages.');
  fs.writeFileSync(opt.save,json,{encoding:'utf8',flag:'wx',mode:0o600});
  return {...header,saved:opt.save,postCount:data.posts.length,
    ...(c?{commentCount:c.items.length,total:c.total,status:c.status,reason:c.reason}:{}),
    ...(data.warning?{warning:data.warning}:{})};
}

function readSnapshot(file) {
  const stat=fs.statSync(file);
  if (!stat.isFile() || stat.size>SNAP_MAX) fail('Expected a snapshot file up to 32 MiB.');
  let doc;
  try { doc=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(fs.readFileSync(file))); }
  catch { fail('Invalid snapshot JSON.'); }
  function check(ok) { if (!ok) fail('Invalid or unsupported Telegram snapshot.'); }
  check(doc?.format===FORMAT && typeof doc.source==='string' && Number.isFinite(Date.parse(doc.savedAt)) &&
    ['posts','comments'].includes(doc.scope) && Array.isArray(doc.posts) && doc.posts.length && doc.posts.length<=100);
  const source=target(doc.source);
  check(!source.focus && (!source.id || doc.posts.length===1));
  check(doc.source==='https://t.me/'+source.channel+(source.id?'/'+source.id:''));
  if (doc.scope==='comments') check(source.id);
  let last;
  for (const post of doc.posts) {
    check(typeof post?.url==='string' && typeof post.text==='string');
    if (post.textSource!==undefined)
      check(post.textSource===(post.text ? 'og:description' : 'unsupported'));
    const {channel,id,focus}=target(post.url);
    check(id && !focus && post.url==='https://t.me/'+channel+'/'+id && channel.toLowerCase()===source.channel.toLowerCase() &&
      (!source.id || source.id===id) && (!last || BigInt(last)>BigInt(id)));
    last=id;
    const c=post.comments;
    if (doc.scope==='posts') {check(c===undefined);continue;}
    check(Array.isArray(c?.items) && c.items.length<=MAX_COMMENTS && ['complete','partial'].includes(c.status));
    if (c.status==='complete') check(exactTotal(c.total)===c.items.length);
    let prev;
    for (const item of c.items) {
      check(typeof item?.url==='string' && typeof item.text==='string');
      const k=idOf(item),p=item.replyTo;
      check(ID.test(k) && item.url===post.url+'?comment='+k && (!prev || BigInt(prev)>BigInt(k)));
      check(p===undefined || p==='?' || (typeof p==='string' && ID.test(p) && BigInt(p)<BigInt(k)));
      prev=k;
    }
  }
  return doc;
}

function query(opt) {
  const term=opt.search?.trim().normalize().toLowerCase();
  if (term==='') fail('Supply non-empty search text.');
  const {since,until,tz='UTC'}=opt;
  for (const d of [since,until]) if (d!==undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(d) ||
    !Number.isFinite(Date.parse(d)) || new Date(d).toISOString().slice(0,10)!==d)) fail('Invalid calendar date. Use YYYY-MM-DD.');
  if (since && until && since>until) fail('The start date must precede or equal the end date.');
  let calendar;
  if (since || until) calendar=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'});
  return rows=>{
    let undated=0;
    const matches=rows.filter(item=>{
      if (term && !item.text.normalize().toLowerCase().includes(term)) return false;
      if (!calendar) return true;
      const t=typeof item.date==='string' && /(?:Z|[+-]\d\d:?\d\d)$/i.test(item.date) ? Date.parse(item.date) : NaN;
      if (!Number.isFinite(t)) {undated++;return false;}
      const d=Object.fromEntries(calendar.formatToParts(t).map(p=>[p.type,p.value]));
      const day=d.year.padStart(4,'0')+'-'+d.month+'-'+d.day;
      return (!since || day>=since) && (!until || day<=until);
    });
    return {matches,summary:{scanned:rows.length,matched:matches.length,...(calendar?{timeZone:tz,undated}:{})}};
  };
}

function replay(opt) {
  const {source,savedAt,scope,posts,warning,meta,links}=readSnapshot(opt.from);
  const info={source,savedAt,scope};
  if (warning) info.warning=warning;
  if (scope==='comments' && (opt.table || opt.summary)) fail('Post reports require a posts-only snapshot.');
  if (scope==='posts' && opt.fields?.includes('author')) fail('Author requires a discussion.');
  if (opt.table) opt.channel=target(source).channel;
  if (opt.fields && scope==='comments' && opt.fields.some(k=>k==='author'||k==='reactions') && !meta)
    fail('Requested comment fields were not saved.');
  if ((opt.meta && !meta) || (opt.links && !links)) fail('Requested fields were not saved. Use only available fields.');
  const select=query(opt);
  const feed=scope==='posts' ? select(posts) : null;
  for (const post of posts) {
    if (opt.only) delete post.textSource;
    if (!opt.meta) {delete post.signature;delete post.forwardedFrom;}
    if (!opt.links) delete post.links;
    if (!opt.stats && !opt.only && !opt.meta) {
      delete post.date;delete post.views;delete post.reactions;delete post.service;
    }
  }
  if (scope==='posts') {
    if (opt.threads || opt.compact || opt.index) fail('This snapshot contains posts only.');
    const {matches,summary}=feed;
    if (opt.only) for (const p of matches) delete p.text;
    return {...info,...summary,posts:matches};
  }
  const post=posts[0],c=post.comments,all=c.items;
  if (opt.only) delete post.text;
  if (opt.index) {
    const {ids,sizes}=ranked(all,opt.index);
    const rows=new Map(all.map(x=>[idOf(x),x]));
    return {...info,total:c.total,status:c.status,reason:c.reason,scanned:all.length,linkPrefix:post.url+'?comment=',
      fields:['id','size','preview'],index:ids.map(k=>[k,sizes.get(k),[...rows.get(k).text].slice(0,80).join('')])};
  }
  if (opt.filter) {
    const {matches,summary}=select(all);
    Object.assign(c,summary);
    c.items=matches;
    if (opt.threads) {
      c.matchIds=matches.map(idOf);
      const keep=new Set(c.matchIds);
      // Newest first means any marked parent is encountered later.
      c.items=all.filter(item=>{
        if (!keep.has(idOf(item))) return false;
        if (item.replyTo) keep.add(item.replyTo);
        return true;
      });
    }
    c.loaded=c.items.length;
  }
  for (const row of c.items) {
    if (!opt.links) delete row.links;
    if (!opt.meta) {
      if (!opt.fields) {delete row.author;delete row.reactions;delete row.date;}
      if (!opt.threads) delete row.replyTo;
    }
  }
  post.comments=organize(c,post.url,opt);
  return {...info,posts};
}

const usage = 'node read.cjs t.me/CHANNEL[/ID][?comment=ID] [--limit 1..100] [--before ID]\n'+
  '  [--stats | --stats-only] [--links] [--meta] [--comment-count | --comments N|all]\n'+
  '  [--compact] [--threads | --thread ID | --top-threads N] [--html FILE [--widget FILE]]\n'+
  '  [--table | --summary] [--fields FIELD,...] [--max-bytes N] also work on saved posts.\n'+
  '  [--save NEW_FILE] stores the scanned posts or discussion and prints a receipt.\n'+
  'node read.cjs --from FILE [--search TEXT] [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--tz ZONE]\n'+
  '  [--threads | --compact | --index N | --thread ID | --top-threads N] [--links] [--meta]\n'+
  'Filters apply to saved comments if present, otherwise posts. Dates are inclusive, default UTC.\n'+
  'Also accepts @CHANNEL. N = 1..2000. All stops at 2000 replies or 100 widget pages.\n'+
  '--table gives post counters as rows. --summary aggregates visible values. Both skip post text.\n'+
  '--comment-count checks up to 5 posts, or 20 with --table or --summary.\n'+
  '--fields selects date,views,reactions,signature,forwardedFrom,author (comments only).\n'+
  '--max-bytes N limits JSON including newline to N UTF-8 bytes (256..33554432). Check output and reason.\n'+
  '--links returns body links. --meta adds post metrics, signatures, forwards and comment authors, dates and reactions.\n'+
  '?comment=ID selects one reply. Add --threads for descendants. --thread ID does both.\n'+
  '--top-threads N shows up to 100 largest discussions with replies within --comments N|all.\n'+
  'With a selected ID, --comments N limits the number of newest replies scanned. No network with --html.';
function options(args) {
  const boolean = {type:'boolean'}, string = {type:'string'};
  const {values:v,positionals,tokens} = parseArgs({args,allowPositionals:true,tokens:true,options:{
    table:boolean,summary:boolean,fields:string,'max-bytes':string,
    limit:string, stats:boolean, 'stats-only':boolean, 'comment-count':boolean,
    comments:string, compact:boolean, threads:boolean, thread:string, before:string, 'top-threads':string,
    links:boolean, meta:boolean, html:string, widget:string, save:string, from:string,
    search:string, since:string, until:string, tz:string, index:string
  }});
  const keys = tokens.filter(t=>t.kind==='option').map(t=>t.name);
  const offline=v.from!==undefined;
  if (keys.length!==new Set(keys).size || positionals.length!==(offline?0:1) ||
      (v.stats && v['stats-only']) || (v['comment-count'] && v.comments!==undefined)) fail(usage);
  const link=offline ? {} : target(positionals[0]);
  if (v.before!==undefined && (link.id || !ID.test(v.before))) fail('--before requires a channel and a positive post ID.');
  if (v.thread!==undefined && ((!offline && !link.id) || link.focus || !ID.test(v.thread))) fail('--thread requires a plain post URL and one positive comment ID.');
  const number = (s,max) => /^[1-9]\d{0,3}$/.test(s) && +s <= max ? +s : fail(usage);
  const top=v['top-threads']===undefined ? null : number(v['top-threads'],100);
  const focus=link.focus || v.thread, threads=Boolean(v.threads || v.thread || top);
  if (focus && (v['comment-count'] || top)) fail('A specific comment cannot be combined with a ranking or count.');
  const fields=v.fields?.split(',');
  const report=v.table || v.summary;
  const numericCap=v['max-bytes'];
  const maxBytes=numericCap===undefined?undefined:Number(numericCap);
  if (numericCap!==undefined && (!/^\d{1,8}$/.test(numericCap) || maxBytes<256 || maxBytes>SNAP_MAX))
    fail('Expected --max-bytes 256..33554432.');
  if (fields && (v.meta || v.save || v.index || new Set(fields).size!==fields.length ||
      fields.some(k=>!postFields.includes(k) && !commentFields.includes(k))))
    fail('Select distinct metadata with --fields. Omit --meta, --save and --index.');
  if (fields?.includes('author') && (report || (!offline && !focus && v.comments===undefined)))
    fail('Author requires a discussion.');
  if ((v.table && v.summary) || (v.summary && fields) || (maxBytes && v.save) ||
      (report && (v.meta || v.save || focus || threads || v.compact || v.links || v.index || v.comments!==undefined)))
    fail('Use one post report with optional --comment-count. Omit discussion, link, metadata and save modes.');
  const extra=fields?.some(k=>k==='signature'||k==='forwardedFrom');
  const display={fields,table:v.table,summary:v.summary,maxBytes,
    only:v['stats-only']||report,stats:v.stats||!!fields||!!v.save,meta:v.meta||extra};
  const filter=['search','since','until'].some(key=>v[key]!==undefined);
  if (offline) {
    const index=v.index===undefined ? null : number(v.index,100);
    if (!v.from || ['save','html','widget','before','limit','comments','comment-count'].some(key=>key in v))
      fail('--from reads a snapshot alone. Omit URL and download options.');
    if ((filter && (focus || top || index)) || (index && (threads || v.compact)) ||
        (v.tz!==undefined && v.since===undefined && v.until===undefined)) fail(usage);
    return {...v,index,focus,top,threads,filter,...display};
  }
  if (filter || v.tz!==undefined || v.index!==undefined) fail('Local filters require --from FILE.');
  if (v.save!==undefined) {
    if (!v.save || focus || threads || v.compact || v['stats-only'] || v['comment-count'])
      fail('--save needs an unfiltered channel or post, optionally with --comments N|all.');
    if (fs.lstatSync(v.save,{throwIfNoEntry:false})) fail('Snapshot path already exists. Choose a new file.');
  }
  const limit = number(v.limit ?? '5',100);
  const comments = v.comments === 'all' ? MAX_COMMENTS : v.comments !== undefined ? number(v.comments,MAX_COMMENTS) :
    focus ? MAX_COMMENTS : v['comment-count'] ? 0 : null;
  if (comments && !link.id) fail('Request comment text for one post at a time.');
  if ((v.compact || threads) && !comments) fail('Comment formatting requires --comments N or --comments all.');
  if (comments === 0 && !link.id && limit > (report?20:5))
    fail('Limit comment counts to five posts or use --table or --summary for up to 20.');
  if ((v.html !== undefined && !v.html) || (v.widget !== undefined && !v.widget)) fail(usage);
  if (v.widget && (!v.html || !link.id || comments === null)) fail('--widget requires --html, one post and a comment option.');
  if (v.html && comments !== null && !v.widget) fail('Offline comments require a saved --widget file.');
  return {...link,limit:link.id?1:limit,before:v.before,save:v.save,links:v.links,...display,
    comments,focus,top,compact:v.compact,threads,html:v.html,widget:v.widget};
}

function local(path) {
  const stat = fs.statSync(path);
  if (!stat.isFile() || stat.size > MAX) fail('Expected a regular HTML file up to 4 MiB.');
  return new TextDecoder('utf8',{fatal:true}).decode(fs.readFileSync(path));
}
async function download(url,fields) {
  const env = process.env;
  if (env.HTTPS_PROXY || env.https_proxy || env.ALL_PROXY || env.all_proxy || env.HTTP_PROXY || env.http_proxy)
    fail('Proxy detected. Use the configured browser or supply authorized offline HTML.');
  const response = await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(15000),
    ...(fields?{method:'POST',body:new URLSearchParams(fields)}:{}),
    headers:fields?{'x-requested-with':'XMLHttpRequest','accept-language':'en',accept:'application/json'}:
      {accept:'text/html','accept-language':'en'}});
  if (response.status !== 200) {
    await response.body?.cancel();
    fail('Preview HTTP '+response.status+'. No redirects followed.');
  }
  const contentType = response.headers.get('content-type') || '';
  if (!(fields ? /^(?:application|text)\/(?:json|javascript|plain|html)\b/i : /^text\/html\b/i).test(contentType)) {
    await response.body?.cancel();
    fail('Unexpected response type.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > MAX) fail('Preview exceeds 4 MiB.');
    chunks.push(chunk);
  }
  return new TextDecoder('utf8',{fatal:true}).decode(Buffer.concat(chunks));
}

async function run(args,get=download) {
  const opt = options(args);
  if (opt.from) return present(replay(opt),opt);
  const base = 'https://t.me/s/'+opt.channel+(opt.id?'/'+opt.id:'');
  const posts = [];
  let before=opt.before,warning,stopped=false;
  for (let page=0;page<10 && posts.length<opt.limit;page++) {
    try {
      const html = opt.html ? local(opt.html) : await get(base+(before?'?before='+before:''));
      const rows = extract(html,{...opt,limit:opt.limit-posts.length,before});
      if (!rows.length) break;
      posts.push(...rows);
      before = rows.at(-1).url.split('/').pop();
      if (opt.html || before==='1') break;
    } catch (e) {
      if (!posts.length) throw e;
      warning = e.message;
      stopped = true;
      break;
    }
  }
  if (!posts.length) fail('The requested post or channel is not visible in this preview.');
  if (posts.length<opt.limit) warning ??= 'Only '+posts.length+' of '+opt.limit+' requested posts were visible.';
  if (opt.comments !== null) {
    for (const row of posts) {
      if (stopped) {
        row.comments = {status:'skipped',total:null};
        continue;
      }
      try {
        if (row !== posts[0] && get === download)
          await new Promise(resolve=>setTimeout(resolve,1000));
        const url = row.url+'?embed=1&discussion=1&comments_limit='+Math.min(50,opt.comments||1);
        const html = opt.html ? local(opt.widget) : await get(url);
        const result=await readComments(html,row.url,opt.comments,opt.html ? null : get,opt);
        row.comments=organize(result,row.url,opt);
      } catch (e) {
        row.comments = {status:'error',total:null,reason:e.message};
        stopped = true;
      }
    }
  }
  if (!opt.html && !opt.only && !stopped) {
    const missing=posts.filter(row=>row.textSource==='unsupported');
    const warn=message=>{warning=warning ? warning+' '+message : message;};
    for (const row of missing.slice(0,5)) {
      try {
        if (get===download && (row!==missing[0] || opt.comments!==null))
          await new Promise(resolve=>setTimeout(resolve,500));
        const value=description(await get(row.url),row.url);
        if (value) {
          row.text=value;
          row.textSource='og:description';
        }
      } catch {
        warn('Could not read the public description for '+row.url+'. Stopped description checks.');
        break;
      }
    }
    if (missing.length>5) warn('Public description checks are limited to five posts per run.');
  }
  const data={posts,...(warning ? {warning} : {})};
  return opt.save ? saveSnapshot(data,opt) : present(data,opt);
}
module.exports = {target,extract,discussion,organize,run};
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') console.log(usage);
  else run(args).then(data=>console.log(JSON.stringify(data))).catch(e=>{
    console.error(JSON.stringify({error:e.message}));
    process.exitCode=1;
  });
}
