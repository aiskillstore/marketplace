// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 像素检查只用于已有源码审查的白名单；不能根据四角透底自动批准整个目录。
import {writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {effectDefinitions,resolveEffect} from '../remotion/clock.mjs';
import contentApi from '../catalog/content.js';
import {layerFingerprint} from './layer-status.mjs';
import {LAYER_AUDIT_VERSION} from '../remotion/layer-policy.mjs';
import {openProbe} from './browser-probe.mjs';
import {assertRenderWrite} from './output-boundary.mjs';
const output=process.argv[2];if(!output)throw Error('请提供源码外的审计结果路径；可用 WISE_MOTION_RENDER_DIR 指定产物根');
await assertRenderWrite(path.resolve(output));
// 取证范围是目录里登记为透明叠加层的画面（条目的默认画面与各示例），不是写死的名单；
// 自定义内容按各内容槽的类型给一份中文样例，其他类型的槽只按默认内容取证。
const SAMPLE={text:'涂鸦做网站','text-list':['涂鸦','网站','发布']};
function customContent(definition){
  const values={};
  for(const slot of definition.content_slots||[]){
    if(slot.type==='text')values[slot.id]=SAMPLE.text;
    else if(slot.type==='text-list'){const list=SAMPLE['text-list'].slice(0,slot.max_items??3);if(list.length<(slot.min_items??0))return undefined;values[slot.id]=list;}
    else return undefined;
  }
  return Object.keys(values).length?values:undefined;
}
const reviewed=[];
for(const entry of effectDefinitions)for(const variant of entry.variants||[null]){
  const definition=resolveEffect(entry.id,variant?.id);
  if(definition.layer==='overlay-ok')reviewed.push([definition,customContent(definition)]);
}
const report={version:LAYER_AUDIT_VERSION,scope:'目录登记为透明叠加层的纯文字绘制；默认和中文内容、深浅外观；各取样帧整幅画面的透明通道。',fingerprintScope:'实际绘制依赖及顺序、共享样式与字体、帧适配器、组件和审计判断；不包含目录交互样式或无关绘制器清单。',results:[]};
const probe=await openProbe();
try{
  report.browser=await probe.page.evaluate(()=>navigator.userAgent);
  for(const [definition,content] of reviewed){
    const name=definition.id+'/'+(definition.variant_id||''),row={id:definition.id,variant:definition.variant_id||null,fingerprint:layerFingerprint(definition),status:'overlay-ok',samples:[]};
    for(const theme of ['dark','light'])for(const values of [undefined,content]){
      await probe.load(contentApi.withContent(definition,values),{transparent:true,theme});
      for(const t of [...new Set([0,150,350,700,1200,definition.preview_ms,definition.duration_ms])]){
        await probe.draw(t);const alpha=await probe.alpha(await probe.png());row.samples.push({theme,custom:!!values,time:t,...alpha});
        if(alpha.edge>0||alpha.fraction>.4||(t===definition.preview_ms&&alpha.visible<30))row.status='own-background';
      }
    }
    if(row.fingerprint!==layerFingerprint(definition))throw new Error('取证期间源码已变化：'+name+'；本轮结果无效，请稳定源码后重试');
    report.results.push(row);console.log(name+'：'+row.status);
  }
}finally{await probe.close();}
await mkdir(path.dirname(path.resolve(output)),{recursive:true});await writeFile(output,JSON.stringify(report,null,2)+'\n');
if(report.results.some(row=>row.status!=='overlay-ok'))process.exitCode=1;
