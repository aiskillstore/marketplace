'use strict';
function buildLink(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['url','source','medium','campaign','content'].includes(k)))throw new Error('Допустимы поля url, source, medium, campaign и content.');
 const raw=input.url;
 if(typeof raw!=='string'||!/^https:\/\/[^/?#@\\]+(\/|#|$)/i.test(raw)||/[\s?\\]/.test(raw))throw new Error('Дайте чистый https-адрес без параметров, пробелов и данных для входа. Существующие метки не перезаписываем.');
 let u;try{u=new URL(raw)}catch{throw new Error('Проверьте адрес страницы.')}
 if(u.username||u.password||u.search||!u.hostname.includes('.')||u.port)throw new Error('Нужен обычный https-адрес сайта без параметров и порта.');
 let decoded;
 try{decoded=decodeURIComponent(u.pathname+u.hash)}catch{throw new Error('Проверьте кодировку пути.')}
 if(/[@?%\\]|[0-9](?:[-. ()+]*[0-9]){6}/.test(decoded)||/^(?:\d+\.?)+$/.test(u.hostname))throw new Error('Проверьте путь и якорь. Уберите номера, почту, служебные параметры и данные пользователя.');
 for(const k of ['source','medium','campaign','content']){
  const v=input[k];
  if(k==='content'&&(v===undefined||v===''))continue;
  if(typeof v!=='string'||!/^[a-z][a-z0-9_-]{0,63}$/.test(v)||/\d{7}/.test(v))throw new Error('Поле '+k+' — начните с латинской буквы. Используйте строчные латинские буквы, цифры, дефисы и подчёркивания, до 64 знаков, без длинных номеров.');
  u.searchParams.set('utm_'+k,v);
 }
 return u.href;
}
if(typeof module!=='undefined'){
 module.exports=buildLink;
 if(require.main===module){
  try{console.log(buildLink(JSON.parse(process.argv[2])))}catch(e){console.error(e instanceof SyntaxError?'Нужен один JSON-объект.':e.message);process.exitCode=2}
 }
}
