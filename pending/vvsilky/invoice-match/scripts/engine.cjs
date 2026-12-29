"use strict";
const Matcher=(()=>{
const fields=[
 ['vendor','po','sku','unit','ordered','price'],
 ['vendor','po','sku','unit','receipt','received'],
 ['vendor','po','sku','unit','invoice','billed','price']
];
const names=['Orders','Receipts','Invoices'];
const aliases={vendor:['supplier','supplierid','vendorid','suppliername','vendorname'],po:['purchaseorder','ponumber','poid','purchaseordernumber','ordernumber'],sku:['item','productcode','itemcode','itemid','productid'],unit:['uom','unitofmeasure'],price:['unitprice','rate','unitcost','priceperunit'],receipt:['receiptid','receiptnumber','grn','deliverynote'],invoice:['invoicenumber','invoiceid','billnumber']};
const fail=message=>{throw Error(message)};
function parse(text){
 text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 if(text.length>2000000||text.includes('\0')||text.includes('\ufffd'))fail('Use a UTF-8 CSV under 2 MB.');
 const sep=[',',';','\t'].sort((a,b)=>text.split('\n',1)[0].split(b).length-text.split('\n',1)[0].split(a).length)[0];
 let rows=[],row=[],field='',q=false,closed=false;
 for(let i=0;i<=text.length;i++){
  const c=text[i]??'\n';
  if(q){
   if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else{q=false;closed=true}}
   else field+=c;
  }else if(c===sep||c==='\n'){
   if(field.length>220||row.length>=100)fail('Limit each field to 220 characters and each row to 100 columns.');
   row.push(field.trim());field='';closed=false;
   if(c==='\n'){
    if(row.some(Boolean)){
     if(rows.length&&rows[0].length!==row.length)fail('Record '+(rows.length+1)+' has the wrong column count.');
     rows.push(row);
     if(rows.length>5001)fail('Use at most 5,000 data rows per file.');
    }
    row=[];
   }
  }else if(c==='"'&&!field&&!closed)q=true;
  else if(closed||c==='"')fail('Check quotation marks near record '+(rows.length+1)+'.');
  else field+=c;
 }
 if(q)fail('Unclosed quote in CSV.');
 if(!rows.length||rows[0].some(h=>!h)||new Set(rows[0]).size!==rows[0].length)fail('Use a header row with distinct, nonempty column names.');
 return rows;
}
function mapping(rows,i){
 return fields[i].map(key=>{
  const candidates=[key,...aliases[key]||[]];
  if(['ordered','received','billed'].includes(key))candidates.push('qty','quantity','qty'+key,key+'qty','quantity'+key,key+'quantity');
  const matches=rows[0].map((h,j)=>candidates.includes(h.toLowerCase().replace(/[^a-z0-9]/g,''))?j:-1).filter(j=>j>=0);
  return matches.length===1?matches[0]:-1;
 });
}
function read(rows,i,cols=mapping(rows,i)){
 if(cols.length!==fields[i].length||cols.some(j=>!Number.isInteger(j)||j<0||j>=rows[0].length)||new Set(cols).size!==cols.length)fail(names[i]+': choose a different column for every field.');
 if(i!==1&&rows.length===1)fail(names[i]+': no data rows.');
 return rows.slice(1).map((row,n)=>{
  const item={record:n+2};
  fields[i].forEach((key,k)=>{
   const v=row[cols[k]],bad=()=>fail(names[i]+', record '+(n+2)+': check '+key+'.');
   if(!v||/[\u0000-\u001f]/.test(v))bad();
   if(['ordered','received','billed','price'].includes(key)){
    const price=key==='price';
    if(!(price?/^\d{1,8}(?:\.\d{1,4})?$/:/^\d{1,8}(?:\.\d{1,3})?$/).test(v))bad();
    const [int,dec='']=v.split('.');
    item[key]=BigInt(int+dec.padEnd(price?4:3,'0'));
    if(!price&&item[key]===0n)bad();
   }else item[key]=v;
  });return item;
 });
}
function match(sets){
 const groups=new Map();
 sets.forEach((rows,i)=>rows.forEach(r=>{
  const key=JSON.stringify([r.vendor,r.po,r.sku]);
  if(!groups.has(key))groups.set(key,{vendor:r.vendor,po:r.po,sku:r.sku,lines:[[],[],[]]});
  groups.get(key).lines[i].push(r);
 }));
 const sum=(rows,fn)=>rows.reduce((s,r)=>s+fn(r),0n);
 const repeated=(rows,k)=>new Set(rows.map(r=>r[k])).size<rows.length;
 const items=[];
 for(const g of groups.values()){
  const [orders,receipts,bills]=g.lines, issues=[], first=orders[0];
  const units=new Set(g.lines.flat().map(r=>r.unit));
  if(!orders.length)issues.push('Missing PO line');
  if(orders.length>1)issues.push('Repeated PO line');
  if(repeated(bills,'invoice'))issues.push('Repeated invoice line');
  if(repeated(receipts,'receipt'))issues.push('Repeated receipt line');
  if(units.size!==1)issues.push('Different units');
  const ambiguous=issues.length>0;
  const billed=sum(bills,r=>r.billed),received=sum(receipts,r=>r.received),amount=sum(bills,r=>r.price*r.billed);
  let excess=null,base=null;
  if(!ambiguous){
   const ordered=first.ordered;
   if(billed>ordered)issues.push('Billed above order');
   if(billed>received)issues.push(received?'Billed above receipt':'Missing receipt');
   if(received>ordered)issues.push('Received above order');
   if(bills.some(r=>r.price>first.price))issues.push('Higher unit price');
   if(bills.some(r=>r.price<first.price))issues.push('Lower unit price');
   const covered=[ordered,received,billed].reduce((a,b)=>a<b?a:b);
   base=covered*first.price;
   excess=amount>base?amount-base:0n;
  }
  const note=ambiguous?'Check source records before comparing amounts.':!bills.length?'No invoice in batch':!issues.length&&billed<first.ordered?'Partial billing within limits':'';
  items.push({...g,issues,ambiguous,unit:[...units].join(' / '),amount,base,excess,note,checked:false,comment:''});
 }
 return items.sort((a,b)=>Number(!!b.issues.length)-Number(!!a.issues.length)||Number(b.excess??-1n)-Number(a.excess??-1n));
}
function decimal(n,d){
 if(n==null)return '';
 const s=n.toString().padStart(d+1,'0');
 return s.slice(0,-d)+(s.slice(-d).replace(/0+$/,'')?'_'+s.slice(-d).replace(/0+$/,''):'').replace('_','.');
}
const qty=n=>decimal(n,3),rate=n=>decimal(n,4);
const money=n=>n==null?'—':((n+50000n)/100000n/100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+String((n+50000n)/100000n%100n).padStart(2,'0');
const safe=v=>{let s=String(v??'');if(/^[\s\uFEFF]*[=+@\-\t\r\n＝＋－＠]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
const csv=rows=>'\uFEFF'+rows.map(row=>row.map(safe).join(',')).join('\r\n');
function report(items,currency){
 const rows=[['vendor','po','sku','unit','invoices','receipts','ordered','received','billed','po_rate','invoice_rates','currency','billed_value','covered_value','positive_difference','findings','reviewed','review_note','po_records','receipt_records','invoice_records']];
 for(const g of items){
  const [a,b,c]=g.lines,join=(rs,key)=>rs.map(r=>r[key]).join(' | ');
  rows.push([g.vendor,g.po,g.sku,g.unit,join(c,'invoice'),join(b,'receipt'),a.map(r=>qty(r.ordered)).join(' | '),b.map(r=>qty(r.received)).join(' | '),c.map(r=>qty(r.billed)).join(' | '),a.map(r=>rate(r.price)).join(' | '),c.map(r=>rate(r.price)).join(' | '),currency,decimal(g.amount,7),decimal(g.base,7),decimal(g.excess,7),g.issues.join(' / ')||g.note||'Within limits',g.checked?'Yes':'No',g.comment,...g.lines.map(rs=>join(rs,'record'))]);
 }
 return csv(rows);
}
return {fields,names,parse,mapping,read,match,qty,rate,money,csv,report};
})();
if(typeof module!=='undefined')module.exports=Matcher;
