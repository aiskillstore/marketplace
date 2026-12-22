#!/usr/bin/env node
// Compare the visible working tree against the start of one task. No network,
// reads of conversation logs, changes to the worktree or executable config.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash,randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';

const usage = `NoNudge 0.1 · Run from a Git working tree root, Node 20+
  start --need price --need test --only price.js --keep price.js:3-6
  check ID --met price --met test
  clean ID
Repeat --need, --only and --keep as needed. --keep may name a whole file.
--met is the agent's attestation. Run actual checks before using it.
0 clear, 1 review needed, 2 cannot assess.`;
const fail=message=>{throw new Error(message)};
const digest=value=>createHash('sha256').update(value).digest('hex');
const root=fs.realpathSync('.');
const statePath=id=>{
  if(!/^[0-9a-f]{32}$/.test(id??''))fail('Invalid task ID.');
  return path.join(os.tmpdir(),'nonudge-'+id+'.json');
};
function git(args, allowUnborn=false){
  const result=spawnSync('git',['--no-optional-locks','-c','core.fsmonitor=false','-c','color.ui=false',...args],
    {cwd:root,encoding:'utf8',maxBuffer:32*1024*1024,timeout:30000,windowsHide:true});
  if(result.error||result.status!==0){
    if(allowUnborn&&!result.error&&result.status===1)return '';
    fail('Git status unavailable. Inspect changes manually.');
  }
  return result.stdout;
}

function relative(name){
  if(typeof name!=='string'||!name||name.includes('\uFFFD')||name.includes('\\')||
     name.includes('\0')||path.isAbsolute(name)||/^[a-z]:/i.test(name))fail('Use repository-relative paths with / separators.');
  name=name.replace(/^\.\//,'').replace(/\/$/,'');
  if(name.split('/').some(p=>!p||p==='.'||p==='..'||p.toLowerCase()==='.git'))fail('Unsupported path.');
  return name;
}

function statusOf(file){
  let full=root;
  const parts=file.split('/');
  for(let i=0;i<parts.length;i++){
    full=path.join(full,parts[i]);
    const stat=fs.lstatSync(full,{throwIfNoEntry:false});
    if(!stat)return null;
    if(i===parts.length-1)return stat;
    if(!stat.isDirectory())fail('A parent changed type or is a symlink. Inspect manually.');
  }
}
function fingerprint(file){
  const s=statusOf(file);
  if(!s)return 'absent';
  if(s.isSymbolicLink())return 'link:'+digest(fs.readlinkSync(file));
  if(!s.isFile()||s.size>32*1024**2)fail('A dirty path is large, special or a submodule. Inspect manually.');
  return String(s.mode)+':'+digest(fs.readFileSync(file));
}
function snapshot(){
  if(git(['rev-parse','--is-inside-work-tree']).trim()!=='true'||git(['rev-parse','--show-prefix']).trim())fail('Run at the Git repository root.');
  const head=git(['rev-parse','-q','--verify','HEAD'],true).trim();
  const status=git(['status','--porcelain=v1','-z','--untracked-files=all','--no-renames','--ignore-submodules=all'])
    .split('\0').filter(Boolean);
  if(status.length>2500)fail('Too many dirty paths. Inspect manually.');
  const files=new Map();
  let bytes=0;
  for(const line of status){
    const file=relative(line.slice(3)), xy=line.slice(0,2);
    if(files.has(file)||xy.includes('U')||xy==='AA'||xy==='DD')fail('Conflicting or ambiguous paths. Inspect manually.');
    bytes+=statusOf(file)?.size??0;
    if(bytes>128*1024**2)fail('Dirty paths exceed the inspection budget.');
    files.set(file,{xy,hash:fingerprint(file),stage:''});
  }
  if(status.some(line=>line[0]!==' '&&line[0]!=='?')){
    for(const entry of git(['ls-files','-s','-z']).split('\0')){
      const i=entry.indexOf('\t'),file=entry.slice(i+1);
      if(i>=0&&files.has(file))files.get(file).stage=entry.slice(0,i);
    }
  }
  return {head,files:[...files]};
}

function lines(file){
  const s=statusOf(file);
  if(!s?.isFile()||s.size>4*1024**2)fail('Protected ranges require a regular UTF-8 file up to 4 MiB.');
  const text=new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(file));
  if(text.includes('\0'))fail('Choose a text range or protect the whole file.');
  const rows=text.replace(/\r\n/g,'\n').split('\n');
  if(rows.at(-1)==='')rows.pop();
  return rows;
}
function protect(spec){
  const r=spec.match(/^(.+):(\d+)(?:-(\d+))?$/);
  const file=relative(r?r[1]:spec);
  if(!statusOf(file)?.isFile())fail('Protected file must exist and must be regular.');
  if(!r)return {file,hash:fingerprint(file)};
  const rows=lines(file), a=Number(r[2]), b=Number(r[3]||a);
  if(a<1||b<a||b>rows.length||b-a>9999)fail('Invalid 1-based line range.');
  const hashes=rows.slice(a-1,b).map(digest);
  return {file,at:a,hashes,count:occurrences(rows.map(digest),hashes)};
}
// Linear-time search for a sequence of protected line hashes, even after a move.
function occurrences(values,needle){
  const fallback=Array(needle.length).fill(0);
  for(let i=1,j=0;i<needle.length;i++){
    while(j&&needle[i]!==needle[j])j=fallback[j-1];
    if(needle[i]===needle[j])j++;
    fallback[i]=j;
  }
  let n=0,j=0;
  for(const v of values){
    while(j&&v!==needle[j])j=fallback[j-1];
    if(v===needle[j])j++;
    if(j===needle.length){n++;j=fallback[j-1]}
  }
  return n;
}
function kept(rule){
  const file=relative(rule.file);
  if(!statusOf(file)?.isFile())return false;
  if(!rule.hashes)return fingerprint(file)===rule.hash;
  return occurrences(lines(file).map(digest),rule.hashes)===rule.count;
}
function options(args,names){
  const opts=Object.fromEntries(names.map(key=>[key,[]]));
  for(let i=0;i<args.length;i+=2){
    const k=args[i].slice(2),v=args[i+1];
    if(!args[i].startsWith('--')||!names.includes(k)||!v)fail('Invalid arguments. Use --help.');
    if((k==='need'||k==='met')&&!/^[a-zA-Z0-9_-]{1,48}$/.test(v))fail('Use short identifiers for requirements.');
    if(!opts[k].includes(v))opts[k].push(v);
  }
  return opts;
}
function main([verb,...args]){
  if(!verb||['-h','--help'].includes(verb)){console.log(usage);return 0}
  if(verb==='start'){
    const {need,only,keep}=options(args,['need','only','keep']);
    if(!need.length)fail('Supply at least one --need label.');
    const id=randomBytes(16).toString('hex');
    const data={root:digest(root),need,only:only.map(relative),keep:keep.map(protect),...snapshot()};
    fs.writeFileSync(statePath(id),JSON.stringify(data),{flag:'wx',mode:0o600});
    console.log(id);return 0;
  }
  if(!['check','clean'].includes(verb))fail('Unknown command. Use --help.');
  const filename=statePath(args.shift());
  if(!fs.lstatSync(filename).isFile())fail('Missing task snapshot.');
  const data=JSON.parse(fs.readFileSync(filename,'utf8'));
  if(data.root!==digest(root))fail('Use the original working tree.');
  if(verb==='clean'){
    if(args.length)fail('Unexpected clean arguments.');
    fs.unlinkSync(filename);return 0;
  }
  const {met}=options(args,['met']);
  if(met.some(k=>!data.need.includes(k)))fail('Unknown requirement label.');
  const now=snapshot();
  if(now.head!==data.head)fail('HEAD changed. Compare the original revision and local edits manually.');
  const before=new Map(data.files),after=new Map(now.files);
  const changed=[...new Set([...before.keys(),...after.keys()])].filter(p=>
    JSON.stringify(before.get(p))!==JSON.stringify(after.get(p))).sort();
  const outside=data.only.length?changed.filter(p=>!data.only.some(a=>p===a||p.startsWith(a+'/'))):[];
  const missing=data.need.filter(k=>!met.includes(k));
  const violated=data.keep.filter(rule=>!kept(rule)).map(r=>r.file+(r.at?':'+r.at+'-'+(r.at+r.hashes.length-1):''));
  const existing=changed.filter(p=>before.has(p));
  const review=!!(missing.length||outside.length||violated.length||existing.length);
  console.log(JSON.stringify({status:review?'review':'clear',missing,attested:met,
    changed,outside,protectedChanged:violated,preexistingChanged:existing},null,2));
  return review?1:0;
}
try{process.exitCode=main(process.argv.slice(2))}
catch(error){console.error('NoNudge:',error.code||error.name!=='Error'?'Could not inspect safely. Check paths and permissions.':error.message);process.exitCode=2}
