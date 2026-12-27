import { existsSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { version, requireThat, failure, safeCode } from './net.mjs'
import { lookup, compareFiles } from './local.mjs'
import { decision, workflow } from './workflow.mjs'
import { delegate } from './delegate.mjs'
import { mcp, serve } from './connect.mjs'
import { reach, readSource } from './reach.mjs'
import { discover } from './catalog.mjs'
import { inspectSkill, prepareSkill } from './skill.mjs'
import { readRepoEvidence, find, diagnose } from './legacy.mjs'

export { readRepoEvidence, find, diagnose, lookup, compareFiles, decision, workflow, delegate, mcp, reach,
  readSource, discover, inspectSkill, prepareSkill }

const usage = [
  'brief "public keywords"  (writes a research source list under the current directory)',
  'decision INPUT.json  (check public source fragments and save a one-page recommendation)',
  'status|resume RUN_ID',
  'discover skills|tools|community|web|papers "public keywords" [PROVIDER]',
  'inspect OWNER/REPO/SKILL [path/to/SKILL.md]  or  inspect claw:OWNER/SKILL',
  'prepare PIN [--save]  (untrusted instruction text only, no execution)',
  'read PUBLIC_HTTPS_URL|hn:ITEM_ID',
  'reach doctor|v2ex  or  reach web PUBLIC_HTTPS_URL  or  reach search "public keywords" (1.6)',
  'lookup FILE "words"  or  compare-files ORIGINAL COPY  (local .txt, .csv, .md)',
  'mcp list local|learn|cloudflare|configured',
  'mcp call ENDPOINT TOOL JSON  or  docs learn|cloudflare "public keywords"',
  'serve  (optional MCP stdio server)',
  'agent card  or  agent send|receipt "approved public request"  or  agent status TASK_ID',
  'repo OWNER/REPO  or  find repo-evidence|mcp-diagnostics|all  or  diagnose JSON',
  '--help  or  --version'
]

function parse(json) {
  requireThat(typeof json==='string' && Buffer.byteLength(json)<=4096,'INPUT_TOO_LARGE')
  try { return JSON.parse(json) } catch { throw failure('INVALID_JSON') }
}

export async function main(args) {
  const [cmd,a,b,c,d]=args
  const exact=n=>requireThat(args.length===n,'INVALID_ARGUMENTS')
  if(!cmd || cmd==='--help') {requireThat(args.length<=1,'INVALID_ARGUMENTS');return {version,commands:usage}}
  if(cmd==='--version') {exact(1);return {version}}
  if(cmd==='discover') {
    exact(c===undefined?3:4)
    return discover(a,b,c===undefined?{}:{providers:[c]})
  }
  if(cmd==='inspect') {exact(b===undefined?2:3);return inspectSkill(a,{path:b})}
  if(cmd==='prepare') {exact(b==='--save'?3:2);return prepareSkill(a,{save:b==='--save'})}
  if(cmd==='reach') {exact(['web','search'].includes(a)?3:2);return reach(a,b)}
  if(cmd==='lookup') {exact(3);return lookup(a,b)}
  if(cmd==='compare-files') {exact(3);return compareFiles(a,b)}
  if(cmd==='mcp') {
    requireThat(['list','call'].includes(a),'INVALID_ARGUMENTS')
    exact(a==='list'?3:5)
    const grant={url:process.env.OBS_MCP_URL,tool:process.env.OBS_MCP_TOOL}
    return mcp(b,c,d===undefined?{}:parse(d),{grant})
  }
  if(cmd==='docs') {
    exact(3)
    requireThat(['cloudflare','learn'].includes(a),'INVALID_ARGUMENTS')
    return mcp(a,a==='learn'?'microsoft_docs_search':'search_cloudflare_documentation',{query:b})
  }
  if(cmd==='agent') {
    exact(a==='card'?2:3)
    return delegate(a,b,{endpoint:process.env.OBS_A2A_URL,approved:process.env.OBS_A2A_SEND==='yes'})
  }
  exact(2)
  if(cmd==='decision') return decision(a)
  if(cmd==='read') return readSource(a)
  if(['brief','status','resume'].includes(cmd)) return workflow(cmd,a)
  if(cmd==='repo') return readRepoEvidence(a)
  if(cmd==='find') return find(a)
  if(cmd==='diagnose') return diagnose(parse(a))
  throw failure('UNKNOWN_COMMAND')
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1])===realpathSync(fileURLToPath(import.meta.url))) {
  const stdio=process.argv[2]==='serve'
  try {
    if (stdio) {
      requireThat(process.argv.length===3,'INVALID_ARGUMENTS')
      await serve()
    } else {
      const result=await main(process.argv.slice(2))
      console.log(JSON.stringify({version,...result},null,2))
      if (['partial','unavailable','failed','unknown_outcome','mismatch','blocked','incomplete','changed','interrupted','check_status'].includes(result.status)) process.exitCode=2
    }
  } catch (e) {
    const code=['INVALID_PUBLIC_REPOSITORY','INVALID_INPUT','INVALID_TASK_KEY'].includes(e.message)?e.message:
      e.code==='ENOENT'?'FILE_NOT_FOUND':safeCode(e)
    const print=stdio?console.error:console.log
    print(JSON.stringify({version,error:code,...(e.retry_after_s!=null?{retry_after_s:e.retry_after_s}:{})}))
    process.exitCode=1
  }
}
