import { fileURLToPath } from 'node:url'
import { sensitive, failure, requireThat, text, version } from './net.mjs'
import { discover, keyword } from './catalog.mjs'
import { publicRequest, publicUrl } from './reach.mjs'
import { diagnose, readRepoEvidence } from './legacy.mjs'

const tools = [
  {name:'diagnose_mcp',description:'Suggest one next check for already observed MCP stdio states. No network.',
    inputSchema:{type:'object',properties:Object.fromEntries(['launch','initialize','list','tool'].map(k=>[k,{type:'string'}])),
      additionalProperties:false}},
  {name:'discover_public',description:'Send short public search keywords to public catalogs. No secrets, private text or URLs.',
    inputSchema:{type:'object',properties:{kind:{type:'string',enum:['skills','tools','community','papers','web']},
      query:{type:'string',minLength:2,maxLength:96}},required:['kind','query'],additionalProperties:false}},
  {name:'repo_evidence',description:'Check a known public GitHub repository for latest published release and default branch license.',
    inputSchema:{type:'object',properties:{repository:{type:'string'}},required:['repository'],additionalProperties:false}}
]
async function sdk(name) {
  try {
    return await import('@modelcontextprotocol/sdk/'+name+'.js')
  } catch {throw failure('OPTIONAL_MCP_SDK_REQUIRED')}
}

export async function serve() {
  const {Server}=await sdk('server/index')
  const {StdioServerTransport}=await sdk('server/stdio')
  const {ListToolsRequestSchema,CallToolRequestSchema}=await sdk('types')
  const server=new Server({name:'one-big-skill',version},{capabilities:{tools:{}}})
  server.setRequestHandler(ListToolsRequestSchema,async()=>({tools}))
  server.setRequestHandler(CallToolRequestSchema,async ({params})=>{
    try {
      const {name,arguments:args={}}=params
      const desc=tools.find(t=>t.name===name)
      requireThat(desc && Object.keys(args).every(k=>Object.hasOwn(desc.inputSchema.properties,k)),'UNKNOWN_TOOL')
      const value=name==='diagnose_mcp'?diagnose(args):name==='discover_public'?await discover(args.kind,args.query):
        await readRepoEvidence(args.repository)
      return {content:[{type:'text',text:JSON.stringify(value)}]}
    } catch {return {isError:true,content:[{type:'text',text:'Tool could not complete. Check arguments and prerequisites.'}]}}
  })
  await server.connect(new StdioServerTransport())
}

async function localTransport() {
  const {StdioClientTransport}=await sdk('client/stdio')
  return new StdioClientTransport({command:process.execPath,
    args:[fileURLToPath(new URL('./one-big-skill.mjs',import.meta.url)),'serve'],
    stderr:'ignore',maxBufferSize:1024*1024})
}

const publicDocs = {
  learn: {url:'https://learn.microsoft.com/api/mcp',tool:'microsoft_docs_search'},
  cloudflare: {url:'https://docs.mcp.cloudflare.com/mcp',tool:'search_cloudflare_documentation'}
}

async function httpTransport(url,transport,timeout) {
  const {StreamableHTTPClientTransport}=await sdk('client/streamableHttp')
  let requests=0
  const signal=AbortSignal.timeout(timeout)
  return new StreamableHTTPClientTransport(new URL(url),{
    reconnectionOptions:{maxRetries:0,initialReconnectionDelay:500,maxReconnectionDelay:500,reconnectionDelayGrowFactor:1},
    requestInit:{redirect:'error'},
    fetch:async (input,opts={})=>{
      requireThat(String(input)===url && ['GET','POST'].includes(opts.method) && ++requests<=8,'ENDPOINT_NOT_APPROVED')
      const r=await transport(url,{...opts,redirect:'error',credentials:'omit',
        signal:opts.signal?AbortSignal.any([signal,opts.signal]):signal})
      if (r.status>=300 && r.status<400) {await r.body?.cancel();throw failure('REDIRECT_BLOCKED')}
      if (!r.body) return r
      let total=0
      return new Response(r.body.pipeThrough(new TransformStream({
        transform(chunk,controller) {
          total+=chunk.length
          requireThat(total<=1024*1024,'RESPONSE_TOO_LARGE')
          controller.enqueue(chunk)
        }
      })),{status:r.status,headers:r.headers})
    }
  })
}

function validateInput(schema,args) {
  requireThat(schema.type==='object' && (schema.required??[]).every(k=>Object.hasOwn(args,k)) &&
    Object.entries(args).every(([k,val])=>Object.hasOwn(schema.properties??{},k) &&
      (!schema.properties[k].type || schema.properties[k].type===typeof val)),'INVALID_TOOL_INPUT')
}

export async function mcp(endpoint,tool,args={}, {timeout=18000,grant,transport:send=publicRequest}={}) {
  const local=endpoint==='local'
  const target=endpoint==='configured'?grant:Object.hasOwn(publicDocs,endpoint)?publicDocs[endpoint]:undefined
  requireThat(local || target?.url,'ENDPOINT_NOT_APPROVED')
  const url=local?null:publicUrl(target.url)
  requireThat(tool===undefined || (local?tools.some(t=>t.name===tool):
    typeof tool==='string' && tool===target.tool && /^[\w.-]{1,100}$/.test(tool)),'TOOL_NOT_APPROVED')
  requireThat(args && typeof args==='object' && !Array.isArray(args) && Object.keys(args).length<=8,'INVALID_TOOL_INPUT')
  if (!local) for (const [key,value] of Object.entries(args)) {
    requireThat(/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(key) && !sensitive(key) && key!=='constructor','INVALID_TOOL_INPUT')
    keyword(value)
  }
  const {Client}=await sdk('client/index')
  const transport=local?await localTransport():await httpTransport(url,send,timeout)
  const client=new Client({name:'one-big-skill',version},{capabilities:{}})
  const options={timeout,signal:AbortSignal.timeout(timeout)}
  try {
    await client.connect(transport,options)
    const found=await client.listTools({},options)
    const result={endpoint,server:text(client.getServerVersion()?.name,120),untrusted:true,task_completed:false}
    if (!tool) return {...result,status:'listed',tools:found.tools.slice(0,50).map(t=>({
      name:t.name,description:text(t.description),input:t.inputSchema
    }))}
    const spec=found.tools.find(t=>t.name===tool)
    requireThat(spec,'TOOL_NOT_FOUND')
    validateInput(spec.inputSchema,args)
    const answer=await client.callTool({name:tool,arguments:args},undefined,options)
    requireThat(!answer.isError,'TOOL_ERROR')
    const content=answer.content?.filter(r=>r.type==='text').map(r=>r.text).join('\n').trim()
    requireThat(content,'EMPTY_TOOL_RESULT')
    return {...result,status:'returned',tool,content:content.slice(0,32000),truncated:content.length>32000}
  } finally { await client.close().catch(()=>{}) }
}
