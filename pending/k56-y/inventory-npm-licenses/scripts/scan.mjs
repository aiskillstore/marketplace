import {inventory,toCSV,batch} from './inventory.mjs';
import {readFileSync,statSync} from 'node:fs';

const [file,...args]=process.argv.slice(2);
try{
 if(!file||args.some(a=>!['--prod','--csv'].includes(a)&&!a.startsWith('--pick=')))throw Error('Usage: node scan.mjs package-lock.json [--prod] [--csv | --pick=name@version ...]');
 const picks=new Set(args.filter(a=>a.startsWith('--pick=')).map(a=>a.slice(7)));
 if(picks.size&&args.includes('--csv'))throw Error('Choose either CSV or JSON.');
 if(!statSync(file).isFile()||statSync(file).size>10000000)throw Error('Expected a lockfile up to 10 MB.');
 const {rows,skipped}=inventory(JSON.parse(readFileSync(file,'utf8')),args.includes('--prod'));
 if(picks.size){
   const selected=rows.filter(r=>picks.has(r.name+'@'+r.version));
   if(selected.length!==picks.size)throw Error('Selection missing from inventory. Check exact names and versions.');
   console.log(JSON.stringify(batch(selected),null,2));
 }else if(args.includes('--csv')){
   process.stdout.write(toCSV(rows));
   console.error(rows.length+' versions, '+skipped+' skipped');
 }else console.log(JSON.stringify({skipped,rows},null,2));
}catch(e){console.error(e instanceof SyntaxError?'Invalid lockfile JSON':e.message);process.exitCode=1}
