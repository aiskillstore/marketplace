// Bootstrap a standalone installed Skill. The Runtime is installed separately.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const official='https://github.com/lalalic/webhelm.git';
function exists(file){try{fs.lstatSync(file);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}}
function run(command,args,options={}){
  return execFileSync(command,args,{stdio:['ignore','inherit','inherit'],timeout:180000,...options});
}
export function setup({home=os.homedir(),execute=run}={}){
  const config=path.join(home,'.config/webhelm');
  const current=path.join(home,'.local/share/webhelm/runtime-current');
  const stable=path.join(current,'bin/webhelm.mjs');
  if(exists(path.join(config,'engine-switch.lock')))throw Error('Engine switch unresolved; refusing setup');
  const env={...process.env,HOME:home,WEBHELM_SOURCE_MODE:'0'};
  if(exists(current)||exists(path.join(config,'engine-selection.json'))){
    if(!fs.existsSync(stable))throw Error('Existing Runtime installation incomplete; refusing replacement');
    return execute(process.execPath,[stable,'setup'],{env});
  }
  const {DatabaseSync}=requireSqlite();
  new DatabaseSync(':memory:').close();
  fs.mkdirSync(config,{recursive:true,mode:0o700});
  const lock=path.join(config,'skill-setup.lock'),fd=fs.openSync(lock,'wx',0o600);
  let tmp;
  try{
    fs.writeFileSync(fd,String(process.pid));
    if(exists(current)||exists(path.join(config,'engine-selection.json'))||exists(path.join(config,'engine-switch.lock')))
      throw Error('Installation changed; retry setup using the existing Runtime');
    tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wh-node-setup-'));
    const checkout=path.join(tmp,'webhelm');
    execute('git',['clone','--depth','1','--single-branch','--branch','main','--no-tags',official,checkout],{env});
    const pkg=JSON.parse(fs.readFileSync(path.join(checkout,'package.json'),'utf8'));
    if(pkg.name!=='webhelm-nodejs'||pkg.webhelmEngine!=='node')throw Error('Expected official Node.js Runtime');
    execute('npm',['ci','--ignore-scripts','--omit=dev','--no-audit','--no-fund'],{cwd:checkout,env});
    execute(process.execPath,[path.join(checkout,'bin/webhelm.mjs'),'setup'],{env});
    if(!fs.existsSync(stable))throw Error('Setup did not install the stable Runtime');
  }finally{
    try{if(tmp)fs.rmSync(tmp,{recursive:true,force:true});}
    finally{fs.closeSync(fd);fs.unlinkSync(lock);}
  }
}
import {createRequire} from 'node:module';
const requireSqlite=()=>createRequire(import.meta.url)('node:sqlite');
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))setup();
