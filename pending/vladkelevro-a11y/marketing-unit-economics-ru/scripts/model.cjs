'use strict';
const unitEconomics = (()=>{
 const id="unit-economics", fields=[["paid", "Новые плательщики", 10, "count"], ["cost", "Все расходы на привлечение, ₽", 150000, "money"], ["price", "Первая оплата после возвратов, ₽", 50000, "money"], ["direct", "Основные затраты на заказ, ₽", 25000, "money"], ["extra", "Другие переменные на заказ, ₽", 5000, "money"], ["fixed", "Прочие постоянные за период, ₽", 40000, "money"]];
 const example=Object.fromEntries(fields.map(([key,,value])=>[key,value]));
 function check(ok,msg){if(!ok) throw new Error(msg)}
 function value(v,label,kind){
   const t=String(v).trim().replace(',','.');
   check((typeof v==='string'||typeof v==='number')&&/^\d{1,12}(?:\.\d{1,6})?$/.test(t),'Заполните «'+label+'». Введите число от нуля с точностью до шести знаков.');
   const x=Number(t);
   check(x<=1e10,'Слишком большое значение в поле «'+label+'».');
   if(kind.includes('int'))check(Number.isSafeInteger(x),'В поле «'+label+'» нужно целое число.');
   if(kind.includes('pos'))check(x>0,'В поле «'+label+'» требуется число больше нуля.');
   if(kind==='pct')check(x<=100,'Процент в поле «'+label+'» превышает 100.');
   if(kind==='hours')check(x<=24,'Проверьте часы в рабочем дне.');
   return x;
 }
 function calculate(data){
   check(data&&typeof data==='object'&&!Array.isArray(data),'Нужен объект со значениями полей.');
   check(Object.keys(data).every(k=>Object.hasOwn(example,k)),'Проверьте список полей по --fields.');
   const n=Object.fromEntries(fields.map(([k,label,,kind])=>[k,value(data[k],label,kind)]));
   const result={};
   const add=(key,label,v,unit='')=>{
    check(v===null||Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER,'Слишком большой результат. Проверьте единицы и масштаб.');
    result[key]={label,value:v===null?null:Number(v.toFixed(6)),unit};
   };

   const M=1000000n;
   const scaled=x=>{const [i,f='']=String(x).split('.');return BigInt(i)*M+BigInt(f.padEnd(6,'0'))};
   const ceil=(a,b)=>Number((a+b-1n)/b);

   const per=scaled(n.price)-scaled(n.direct)-scaled(n.extra),total=scaled(n.cost)+scaled(n.fixed);
   const margin=Number(per)/1e6;
   const net=k=>Number(scaled(k)*per-total*M)/1e12;
   add('net','Результат после учтённых затрат',net(n.paid),'₽');
   add('gross','Выручка',n.paid*n.price,'₽');
   add('margin','Вклад заказа до привлечения',margin,'₽');
   add('cac','Стоимость привлечения клиента',n.paid?n.cost/n.paid:null,'₽');
   add('per','Вклад заказа после привлечения',n.paid?margin-n.cost/n.paid:null,'₽');
   add('after','Остаётся до постоянных затрат',net(n.paid)+n.fixed,'₽');
   add('threshold','Заказов для покрытия затрат',per>0n?ceil(total,per):null);
   add('ceiling','Предельный CAC при данном объёме',n.paid?margin-n.fixed/n.paid:null,'₽');
   add('oneLess','Если на одну оплату меньше',n.paid>=1?net(Number((n.paid-1).toFixed(6))):null,'₽');

   return result;
 }
 return {id,fields,example,calculate};
})();
if(typeof module!=='undefined'){
 module.exports=unitEconomics;
 if(require.main===module){
  try{
   const arg=process.argv[2];
   if(arg==='--fields')console.log(JSON.stringify(unitEconomics.fields,null,2));
   else{
    const input=arg==='--example'?unitEconomics.example:JSON.parse(arg);
    console.log(JSON.stringify({mode:arg==='--example'?'demo':'scenario',input,metrics:unitEconomics.calculate(input)},null,2));
   }
  }catch(e){console.error(e instanceof SyntaxError?'Передайте --example, --fields или объект JSON.':e.message);process.exitCode=2}
 }
}
