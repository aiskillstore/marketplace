// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 核对本批引用的字体与许可文本：库内副本必须与登记的校验值一致（本批不重复打包字体，
// 得意黑及其 OFL 文本引用 catalog/assets/knowledge-video/ 下的副本）。
import {readFile}from'node:fs/promises';import{createHash}from'node:crypto';
const lib=new URL('../../../../',import.meta.url);
const expected=[
 ['catalog/assets/knowledge-video/SmileySans-Oblique.otf','139b5dcbe70d6d52de85a62d148784c6af4bd161e38fdb62ba0c1e7e5065fca6'],
 ['catalog/assets/knowledge-video/OFL-SmileySans.txt','80e4190797817693e577ddf8d661149a7aa006f71b336e3f3b77512daffb9772'],
];
let ok=true;
for(const[file,sha]of expected){
 const bytes=await readFile(new URL(file,lib));
 const got=createHash('sha256').update(bytes).digest('hex');
 if(got!==sha){ok=false;console.error('校验不符：'+file+' '+got)}
}
if(!ok)process.exit(1);
console.log('已核对本批引用的字体与许可文本。');
