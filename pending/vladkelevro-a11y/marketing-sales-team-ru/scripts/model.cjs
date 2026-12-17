'use strict';
const salesTeam = (()=>{
 const id="sales-team", fields=[["leads", "Заявки за период", 70, "count"], ["debt", "Остаток в эквиваленте целых заявок", 0, "int"], ["people", "Менеджеры на линии", 1, "int"], ["days", "Рабочие дни одного менеджера", 20, "intpos"], ["hours", "Часы за рабочий день", 5, "hours"], ["share", "Доля времени на эти заявки, %", 60, "pct"], ["minutes", "Минут на заявку за весь цикл", 40, "pos"]];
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

   const capacity=BigInt(n.days)*scaled(n.hours)*60n*scaled(n.share);
   const need=scaled(n.leads)+scaled(n.debt);
   const one=scaled(n.minutes)*M*100n;
   const total=capacity*BigInt(n.people);
   const required=BigInt(ceil(need,M))*M*scaled(n.minutes)*100n;
   const available=Number(total/one),demand=ceil(need,M);
   add('balance','Запас по заявкам',available-demand);
   add('demand','Нагрузка с остатком, округлена вверх',demand);
   add('time','Доступно команде',Number(total)/1e14,'мин');
   add('limit','Целых заявок за период',available);
   add('load','Загрузка по времени',total?100*Number(required)/Number(total):null,'%');
   add('needed','Менеджеров для этого объёма',!need?0:capacity?ceil(required,capacity):null);
   add('deficit','Нужно дополнительных минут',Number(required>total?required-total:0n)/1e14,'мин');

   return result;
 }
 return {id,fields,example,calculate};
})();
if(typeof module!=='undefined'){
 module.exports=salesTeam;
 if(require.main===module){
  try{
   const arg=process.argv[2];
   if(arg==='--fields')console.log(JSON.stringify(salesTeam.fields,null,2));
   else{
    const input=arg==='--example'?salesTeam.example:JSON.parse(arg);
    console.log(JSON.stringify({mode:arg==='--example'?'demo':'scenario',input,metrics:salesTeam.calculate(input)},null,2));
   }
  }catch(e){console.error(e instanceof SyntaxError?'Передайте --example, --fields или объект JSON.':e.message);process.exitCode=2}
 }
}
