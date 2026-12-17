'use strict';
const mediaPlan = (()=>{
 const id="media-plan", fields=[["budgetA", "А · расходы на размещение, ₽", 60000, "money"], ["cpcA", "А · цена клика, ₽", 100, "money"], ["leadA", "А · клик → заявка, %", 5, "pct"], ["payA", "А · заявка → первая оплата, %", 20, "pct"], ["budgetB", "Б · расходы на размещение, ₽", 60000, "money"], ["cpcB", "Б · цена клика, ₽", 150, "money"], ["leadB", "Б · клик → заявка, %", 10, "pct"], ["payB", "Б · заявка → первая оплата, %", 10, "pct"], ["shared", "Общие расходы на привлечение, ₽", 30000, "money"], ["target", "Цель по новым плательщикам", 10, "intpos"]];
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

   function funnel(key){
    const budget=n['budget'+key], cpc=n['cpc'+key];
    check(!budget||cpc>0,'В активном канале '+(key==='A'?'А':'Б')+' цена клика должна быть положительной.');
    const clicks=budget?budget/cpc:0, leads=clicks*n['lead'+key]/100, paid=leads*n['pay'+key]/100;
    return {budget,clicks,leads,paid};
   }
   const a=funnel('A'),b=funnel('B'),cost=a.budget+b.budget+n.shared;
   const leads=a.leads+b.leads,paid=a.paid+b.paid;
   check([a.leads,a.paid,b.leads,b.paid].every(v=>v===0||v>=0.000001),'Слишком малая доля заявки или оплаты. Увеличьте период расчёта.');
   add('paid','Первые оплаты по прогнозу',paid);
   add('gap','Не хватает до цели',Math.max(0,n.target-paid));
   add('leads','Заявки по прогнозу',leads);
   add('cost','Все расходы на привлечение',cost,'₽');
   add('cac','CAC с общими расходами',paid?cost/paid:null,'₽');
   add('conversion','Заявка → оплата по обоим каналам',leads?100*paid/leads:null,'%');
   for(const [key,mark,x] of [['A','А',a],['B','Б',b]]){
    add('clicks'+key,mark+' · клики',x.clicks);
    add('leads'+key,mark+' · заявки',x.leads);
    add('paid'+key,mark+' · оплаты',x.paid);
    add('cpl'+key,mark+' · цена заявки',x.leads?x.budget/x.leads:null,'₽');
    add('cac'+key,mark+' · цена плательщика за размещение',x.paid?x.budget/x.paid:null,'₽');
   }

   return result;
 }
 return {id,fields,example,calculate};
})();
if(typeof module!=='undefined'){
 module.exports=mediaPlan;
 if(require.main===module){
  try{
   const arg=process.argv[2];
   if(arg==='--fields')console.log(JSON.stringify(mediaPlan.fields,null,2));
   else{
    const input=arg==='--example'?mediaPlan.example:JSON.parse(arg);
    console.log(JSON.stringify({mode:arg==='--example'?'demo':'scenario',input,metrics:mediaPlan.calculate(input)},null,2));
   }
  }catch(e){console.error(e instanceof SyntaxError?'Передайте --example, --fields или объект JSON.':e.message);process.exitCode=2}
 }
}
