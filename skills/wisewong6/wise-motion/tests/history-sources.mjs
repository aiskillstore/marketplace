// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {state,originalCandidates,readArchivedOriginal} from '../scripts/history.mjs';

const crosswalk=JSON.parse(await readFile(state+'/crosswalk.json','utf8'));
const evidence=JSON.parse(await readFile(state+'/source-evidence.json','utf8'));
const records=[...evidence,...Object.values(crosswalk.rules).flatMap(rule=>rule.migration?.files||[])];
const cached=new Map();

// 原版依赖和辅助文件按现在的项目目录解析。登记过的原作一律验证收录时的指纹。
export const sourcePath = file => originalCandidates(file).find(existsSync) || file;
export async function readVideoSource(file, encoding) {
  const record=records.find(item=>item.file===file);
  return record ? readHistorySource(record,encoding) : readFile(sourcePath(file),encoding);
}

// 对照收录时的原作；原工程可以继续创作，历史指纹不能随之改成新预期。
export async function readHistorySource(source,encoding){
  const record=typeof source==='string'?records.find(record=>record.file===source):source;
  assert.ok(record?.sha256,'缺少历史来源指纹：'+source);
  const key=record.file+'#'+record.sha256;
  if(!cached.has(key))cached.set(key,(async()=>{
    const matches=bytes=>createHash('sha256').update(bytes).digest('hex')===record.sha256;
    for(const file of originalCandidates(record.file)){
      try{const bytes=await readFile(file);if(matches(bytes))return bytes;}
      catch(error){if(error.code!=='ENOENT')throw error;}
    }
    // 已清出工作区的原作的收录版本保存在其 Git 历史中；只读提取并核对原指纹。
    const archived=readArchivedOriginal(record.file);
    if(archived&&matches(archived))return archived;
    throw new Error('找不到指纹一致的历史原作：'+record.file);
  })());
  const bytes=await cached.get(key);
  return encoding?bytes.toString(encoding):Buffer.from(bytes);
}
