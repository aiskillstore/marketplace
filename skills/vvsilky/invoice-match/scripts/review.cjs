'use strict';
const fs=require('node:fs'),m=require('./engine.cjs');
try{
 const [currency,...paths]=process.argv.slice(2);
 if(!/^[A-Z]{3}$/.test(currency||'')||paths.length!==3)throw Error('Usage: node review.cjs USD orders.csv receipts.csv invoices.csv > review.csv');
 const sets=paths.map((path,i)=>{
  if(fs.statSync(path).size>2000000)throw Error(m.names[i]+': use a CSV under 2 MB.');
  return m.read(m.parse(fs.readFileSync(path,'utf8')),i);
 });
 const items=m.match(sets);
 console.error(items.filter(g=>g.issues.length).length+' checks in '+items.length+' groups. '+items.filter(g=>g.ambiguous).length+' excluded from estimate. '+currency+' '+m.money(items.reduce((n,g)=>n+(g.excess??0n),0n))+' above covered value. Review before acting.');
 process.stdout.write(m.report(items,currency)+'\r\n');
}catch(e){console.error(e.message);process.exitCode=1}
