// FeedLatch contributors · MIT. Compare local files, never write back.
import { open, mkdir, writeFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse, reconcile, reviewCSV, maxBytes, sides, fields, mappingError } from './reconcile.mjs'
const help = [
 'node scripts/run.mjs --expected books.csv --counted floor.csv --out NEW_DIR',
 'node scripts/run.mjs --demo --out NEW_DIR',
 'Headers: --expected-sku --expected-location --expected-qty --counted-sku --counted-location --counted-qty',
 'Use one exact header per option. Defaults: SKU, Location, Expected or Counted.',
 'Exits: 0 agrees, 2 review, 3 stopped or error. Each UTF-8 input: up to 1 MiB and 5,000 records.'
].join('\n')
const allowed = new Set(['--out','--expected','--counted',...sides.flatMap(s=>fields.map(k=>'--'+s+'-'+k))])
function argsOf(argv){
 const a = new Map()
 for(let n=0;n<argv.length;n++){
  const arg=argv[n]
  if(a.has(arg))throw new Error('Duplicate argument. See --help.')
  if(arg==='--demo'){ a.set(arg,true); continue }
  if(!allowed.has(arg)||!argv[n+1]||argv[n+1].startsWith('--')) throw new Error('Unrecognized or incomplete option. See --help.')
  a.set(arg,argv[++n])
 }
 if(!a.has('--out')|| (a.has('--demo') ? a.size!==2 : !(a.has('--expected')&&a.has('--counted'))))throw new Error(help)
 return a
}
async function loadTable(a,side){
 const sample=fileURLToPath(new URL('../assets/stocktake-'+side+'.csv',import.meta.url))
 const filename=a.get('--demo') ? sample : a.get('--'+side)
 const bad='Expected a regular '+side+' file up to 1 MiB.'
 const stats=await stat(filename)
 if(!stats.isFile()||stats.size>maxBytes)throw new Error(bad)
 const file = await open(filename,'r')
 let bytes
 try{
  const cur=await file.stat()
  if(!cur.isFile()||cur.size>maxBytes)throw new Error(bad)
  bytes=Buffer.alloc(cur.size+1)
  let length=0
  while(length<bytes.length){
   const {bytesRead}=await file.read(bytes,length,bytes.length-length,null)
   if(!bytesRead)break
   length+=bytesRead
  }
  if(length!==cur.size)throw new Error('Input changed during the read. Use frozen snapshots.')
  bytes=bytes.subarray(0,length)
 }finally{await file.close()}
 const text = new TextDecoder('utf-8',{fatal:true}).decode(bytes)
 const defaults={sku:'SKU',location:'Location',qty:side==='expected'?'Expected':'Counted'}
 const mapping=Object.fromEntries(fields.map(f=>[f,a.get('--'+side+'-'+f)??defaults[f]]))
 let info
 try{info=parse(text)}catch(e){throw new Error(side+' input. '+e.message)}
 const error=mappingError(mapping,info.headers,side)
 if(error)throw new Error(side+' input. '+error)
 return {...info,text,mapping,name:'snapshot'}
}
async function run(argv){
 if(argv.length===1&&argv[0]==='--help'){console.log(help);return 0}
 const a=argsOf(argv)
 const expected=await loadTable(a,'expected'), counted=await loadTable(a,'counted')
 const r=reconcile(expected,counted)
 const status=!r.compared?'stopped':r.exceptions.length?'review':'agrees'
 const summary={
  example:!!a.get('--demo'),status,compared:r.compared,systemRows:expected.rows,countRows:counted.rows,
  reviewRows:r.exceptions.length,duplicateRows:r.totals.duplicate,invalidRows:r.totals.invalid,
  counts:r.compared?{
   shortPairs:r.totals.short,overPairs:r.totals.over,equalPairs:r.equal,
   absentCountRows:r.exceptions.filter(x=>x.finding==='missing_count_row').length,
   blankCountsWithExpectedRow:r.exceptions.filter(x=>x.finding==='blank_count').length,
   unknownPairs:r.totals.unknown,explicitZeros:r.zeros,identifierHints:r.hints
  }:null,
  locations:r.compared?r.locations.map(x=>({location:x.location,shortUnits:x.short.toString(),overUnits:x.over.toString(),uncounted:x.uncounted,unknown:x.unknown,explicitZeros:x.zeros})):null
 }
 const out=path.resolve(a.get('--out'))
 await mkdir(out,{mode:0o700})
 const opts={encoding:'utf8',mode:0o600,flag:'wx'}
 await writeFile(path.join(out,'recount.csv'),reviewCSV(r),opts)
 await writeFile(path.join(out,'summary.json'),JSON.stringify(summary,null,2)+'\n',opts)
 console.log(JSON.stringify({status,example:summary.example,reviewRows:summary.reviewRows}))
 return r.compared?(r.exceptions.length?2:0):3
}
try{process.exitCode=await run(process.argv.slice(2))}
catch(e){
 const msg=e.code==='EEXIST'?'Output exists. Choose a new directory.':e.code==='ERR_ENCODING_INVALID_ENCODED_DATA'?'Input must be valid UTF-8.':e.code?'File operation failed ('+e.code+'). Check input and output paths.':e.message
 console.error(msg);process.exitCode=3
}
