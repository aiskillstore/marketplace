import { sensitive, get, text, slug, repo, requireThat, safeCode } from './net.mjs'

function fromGitHub(source, name) {
  if (!repo(source) || !slug(name)) return
  return { name,ref:source+'/'+name,url:'https://www.skills.sh/'+source+'/'+name }
}
export function keyword(value) {
  requireThat(typeof value==='string' && value.length>=2 && value.length<=96 &&
    /^[\p{L}\p{N}][\p{L}\p{N} _+.#-]*$/u.test(value) && value.trim()===value &&
    !/(?:\.\.|\d{10}|[a-z0-9_-]{36})/i.test(value) && !sensitive(value), 'PUBLIC_KEYWORDS_ONLY')
  return value
}
function market(r) {
  if (!slug(r.slug) || r.channelPricing || r.labels?.pricing_type && r.labels.pricing_type!=='free') return
  const who=text(r.namespace?.handle,64)
  const path=/^[\w-]+$/.test(who) ? '@'+who+'/'+r.slug : r.slug
  return {name:r.slug,ref:'skillhub:'+path,summary:text(r.description_zh||r.description),
    url:'https://skillhub.cn/skills/'+r.slug}
}
function model(r) {
  if (r.private!==false || typeof r.id!=='string' || !/^@[\w.-]+\/[\w-]+$/.test(r.id)) return
  const name=r.id.split('/')[1]
  if (!slug(name)) return
  const src=typeof r.source_url==='string' && r.source_url.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)(?:\/tree\/[^?#]+)?$/)
  const link=src && fromGitHub(src[1],name)
  return {name,ref:link?.ref??'modelscope:'+r.id,url:'https://modelscope.cn/skills/'+r.id,summary:text(r.description)}
}
function tool(row) {
  const info=row.server
  const state=row._meta?.['io.modelcontextprotocol.registry/official']?.status
  if (!info || (state && state!=='active') || typeof info.name!=='string' ||
      !/^[\w.-]{1,150}\/[\w.-]{1,100}$/.test(info.name)) return
  const remote=(Array.isArray(info.remotes)?info.remotes:[]).find(r=>
    r?.type==='streamable-http' && typeof r.url==='string' &&
    /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\/[\w./-]*$/i.test(r.url))
  return {name:info.name,ref:'mcp:'+info.name,summary:text(info.description),
    url:'https://registry.modelcontextprotocol.io/v0.1/servers/'+encodeURIComponent(info.name)+'/versions/latest',
    ...(remote?{proposed_endpoint:remote.url}:{})}
}

function page(url,name,description) {
  if (typeof url!=='string' || !/^https:\/\/(?:developer\.mozilla\.org\/en-US\/docs\/|learn\.microsoft\.com\/en-us\/|en\.wikipedia\.org\/wiki\/)[\w./~+-]+$/.test(url) ||
    url.includes('..') || !text(name)) return
  return {name:text(name),url,ref:url,summary:text(description)}
}
const sources = {
  wikipedia:{kind:'web',url:q=>'https://api.wikimedia.org/core/v1/wikipedia/en/search/page?q='+q+'&limit=5',
    list:b=>b.pages,map:r=>typeof r.key==='string'&&page('https://en.wikipedia.org/wiki/'+r.key,r.title,r.description)},
  mdn:{kind:'web',url:q=>'https://developer.mozilla.org/api/v1/search?locale=en-US&q='+q,
    list:b=>b.documents,map:r=>page('https://developer.mozilla.org'+r.mdn_url,r.title,r.summary)},
  learn:{kind:'web',url:q=>'https://learn.microsoft.com/api/search?locale=en-us&$top=5&search='+q,
    list:b=>b.results,map:r=>page(r.url,r.title,r.description)},
  registry:{kind:'tools',url:q=>'https://registry.modelcontextprotocol.io/v0.1/servers?search='+q+'&limit=8',
    list:b=>b.servers,map:tool},
  crossref:{kind:'papers',url:q=>'https://api.crossref.org/works?query.title='+q+'&rows=5&select=title,DOI,published,URL',
    list:b=>b.message?.items,map:r=>{
      const name=text(r.title?.[0])
      if (!name || typeof r.DOI!=='string' || !/^10\.\d{4,9}\/[\w.()/:;-]{1,200}$/i.test(r.DOI)) return
      return {name,ref:'doi:'+r.DOI,url:'https://doi.org/'+r.DOI,year:Number(r.published?.['date-parts']?.[0]?.[0])||null}
    }},
  hackernews:{kind:'community',url:q=>'https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=5&query='+q,
    list:b=>b.hits,map:r=>{
      if (!/^\d{1,12}$/.test(r.objectID) || !text(r.title)) return
      return {name:text(r.title),ref:'hn:'+r.objectID,url:'https://news.ycombinator.com/item?id='+r.objectID}
    }},
  'skills.sh': {
    kind:'skills', url:q=>'https://www.skills.sh/api/search?q='+q+'&limit=6',
    list:body=>body.skills, map:r=>fromGitHub(r.source,r.skillId)
  },
  modelscope:{kind:'skills',url:q=>'https://www.modelscope.cn/openapi/v1/skills?search='+q+'&page_size=6',
    list:b=>b.data?.skills??b.skills??b.data?.items,map:model},
  skillhub:{kind:'skills',url:q=>'https://api.skillhub.cn/api/skills?keyword='+q+'&pageSize=6&sortBy=score&page=1',
    list:b=>b.code===0?b.data?.skills:null,map:market},
  github:{kind:'skills',url:q=>'https://api.github.com/search/repositories?q='+q+'+skill&per_page=4',
    list:b=>b.items,map:r=>repo(r.full_name)&&r.private===false&&!r.archived&&
      ({name:r.full_name,ref:'repo:'+r.full_name,summary:text(r.description),url:'https://github.com/'+r.full_name})},
  clawhub: {
    kind:'skills',url:q=>'https://clawhub.ai/api/v1/search?q='+q+'&limit=6',
    list:body=>body.results, map:r=>{
      const owner=r.ownerHandle??r.publisher?.handle
      if (!slug(r.slug) || !/^[\w-]{1,64}$/.test(owner??'') || r.native?.skill?.isSuspicious) return
      return {name:r.slug,ref:'claw:'+owner+'/'+r.slug,summary:text(r.summary),
        url:'https://clawhub.ai/'+owner+'/skills/'+r.slug}
    }
  }
}

export async function discover(kind, query, {providers,fetcher,signal}={}) {
  keyword(query)
  requireThat(providers===undefined || (Array.isArray(providers) && providers.length<=5 && providers.every(p=>typeof p==='string')), 'INVALID_PROVIDER')
  const selected = providers ? [...new Set(providers)] : Object.keys(sources).filter(k=>sources[k].kind===kind)
  requireThat(selected.length && selected.every(k=>Object.hasOwn(sources,k) && sources[k].kind===kind),'INVALID_PROVIDER')
  const candidates = new Map()
  const responses = await Promise.all(selected.map(async id=>{
    const src=sources[id]
    try {
      const rows=src.list(await get(src.url(encodeURIComponent(query)),{fetcher,signal}))
      requireThat(Array.isArray(rows),'INVALID_RESPONSE')
      const hits=rows.slice(0,10).filter(x=>x && typeof x==='object').map(src.map).filter(Boolean).slice(0,5)
      return { id, hits }
    } catch (e) {
      return {id,error:safeCode(e),...(e.retry_after_s!=null?{retry_after_s:e.retry_after_s}:{}),hits:[]}
    }
  }))
  for (const {id,hits} of responses) for (const hit of hits) {
    const key=hit.ref.toLowerCase()
    const entry=candidates.get(key)??{...hit,state:'discovered',via:[]}
    if (!entry.via.includes(id)) entry.via.push(id)
    candidates.set(key,entry)
  }
  const failures=responses.filter(p=>p.error).length
  const status=failures===selected.length?'unavailable':failures?'partial':candidates.size?'matches':'no_match'
  return {kind,status,task_completed:false,providers:responses.map(({hits,...p})=>({...p,count:hits.length})),
    candidates:[...candidates.values()]}
}
