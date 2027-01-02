// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
const root = fileURLToPath(new URL('../', import.meta.url));
const checking = process.argv.includes('--check');
const {buildReelExtract} = await import('./build-reel-extract.mjs');
await buildReelExtract(checking);
const {buildCivilization} = await import('./build-civilization.mjs');
await buildCivilization(checking);
const {buildLegoMotion} = await import('./build-lego-motion.mjs');
await buildLegoMotion(checking);
const {buildReviewMotion} = await import('./build-review-motion.mjs');
await buildReviewMotion(checking);
const {buildKnowledgeMotion} = await import('./build-knowledge-motion.mjs');
await buildKnowledgeMotion(checking);
const {buildIntakeMotion} = await import('./build-intake-motion.mjs');
await buildIntakeMotion(checking);
const {spawnSync}=await import('node:child_process');
const sceneImages=spawnSync(process.execPath,[path.join(root,'scripts/build-scene-images.mjs'),...(checking?['--check']:[])],{encoding:'utf8'});
if(sceneImages.status!==0)throw new Error(sceneImages.stderr||sceneImages.stdout||'原图片封装生成失败');
// 思源黑体分段登记：目录会显示的文字或字体文件变了才重建，否则只核对摘要（核对不需要 fontTools）。
const fontSegments=spawnSync('python3',[path.join(root,'scripts/build-font-segments.py'),...(checking?['--check']:[])],{encoding:'utf8'});
if(fontSegments.status!==0)throw new Error(fontSegments.stderr||fontSegments.stdout||'思源黑体分段登记生成失败');
async function output(relative, content) {
  const target = path.join(root, relative);
  if (checking) {
    if (await readFile(target, 'utf8') !== content) throw new Error('生成文件与权威定义不同：' + relative + '；请运行 node scripts/build.mjs');
  } else await writeFile(target, content);
}
// 复制模板和使用说明共用项目版本；检查模式会拒绝未同步的发行指引。
const {version} = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const exporter = await readFile(path.join(root, 'catalog/export.js'), 'utf8');
const versionSlot = /const sharedPackageVersion = "[^"]+";/g;
if ([...exporter.matchAll(versionSlot)].length !== 1) throw new Error('复制模板的包版本位置须唯一');
await output('catalog/export.js', exporter.replace(versionSlot, () => `const sharedPackageVersion = ${JSON.stringify(version)};`));
for (const file of ['README.md', 'REMOTION.md']) {
  const content = await readFile(path.join(root, file), 'utf8');
  await output(file, content.replace(/wise-motion@\d+\.\d+\.\d+(?:-[\w.-]+)?/g, () => 'wise-motion@' + version));
}
function contentNotes(effect){
  if(!effect.content_slots?.length)return [];
  return ['### 可替换内容', '', '通过组件 `content` 为当前实例赋值；字段含义与字体、宽度限制见 [组件说明](../../REMOTION.md)。默认内容如下：', '', '```json',
    JSON.stringify(Object.fromEntries(effect.content_slots.map(slot=>[slot.id,slot.default])),null,2),'```','',
    ...effect.content_slots.map(slot=>`- ${slot.id}（${slot.label}）：${slot.type==='records'?`${slot.min_items}–${slot.max_items} 项，字段 ${JSON.stringify(slot.fields)}`:slot.type==='number'?`${slot.min} 至 ${slot.max}${slot.integer?'，整数':''}`:`${slot.min_items!==undefined?`${slot.min_items}–${slot.max_items} 项，每项`:''}最多 ${slot.max_chars} 字`}${slot.options?'；可选 '+slot.options.join('、'):''}。`),''];
}
const registry = JSON.parse(await readFile(path.join(root, 'catalog/registry.json'), 'utf8'));
// Freeze actual frame components and painters for offline copy; never read a private project at runtime.
const remotionFiles = {};
const sharedImagesFile = 'catalog/effects/civilization-images.js';
let sharedImagesSource;
for (const file of new Set(registry.effects.flatMap(e => [e, ...(e.variants || [])].flatMap(item => item.source?.remotion?.files || [])))) {
  if (path.isAbsolute(file) || file.split('/').includes('..')) throw new Error('复制源码路径越界：' + file);
  const content = await readFile(path.join(root, file), 'utf8');
  if (file === sharedImagesFile) sharedImagesSource = content;
  else remotionFiles[file] = content;
}
// 图片数据只存一份；用户复制独立工程时才重新组装共享图片文件。
const sharedImageParts = sharedImagesSource?.match(/^([\s\S]*?Object\.freeze\()(\{[^\n]+\})(\);\n)$/);
if (!sharedImageParts || JSON.stringify(JSON.parse(sharedImageParts[2])) !== sharedImageParts[2]) throw new Error('共享图片文件格式不完整：' + sharedImagesFile);
const sharedImageCopy = `Object.defineProperty(globalThis.MotionRemotionSources, ${JSON.stringify(sharedImagesFile)}, {enumerable:true,get(){
  if(!globalThis.WiseCivilizationImages)throw new Error('文明聚字的共享图片尚未加载');
  return ${JSON.stringify(sharedImageParts[1])}+JSON.stringify(globalThis.WiseCivilizationImages)+${JSON.stringify(sharedImageParts[3])};
}});\n`;
await output('catalog/remotion-sources.js', '/* Generated from registered Remotion source files. Apache-2.0. */\nglobalThis.MotionRemotionSources = ' + JSON.stringify(remotionFiles).replace(/</g, '\\u003c') + ';\n' + sharedImageCopy);
const {describe} = createRequire(import.meta.url)('../catalog/matching.js');
await mkdir(path.join(root, 'references/effects'), {recursive: true});
// 重复的长说明只写一份字符串；整块相同的对象或数组（同一作品的工程清单、来源记录等）写成一份模板，
// 每处调用各自新建，目录里的对象与数组仍互不共享，保持目录数据和可编辑性。
function browserRegistrySource(registry) {
  const counts=new Map();
  function count(value) {
    if(typeof value==='string')counts.set(value,(counts.get(value)||0)+1);
    else if(value&&typeof value==='object')for(const item of Object.values(value))count(item);
  }
  count(registry);
  const shared=new Map();
  for(const [value,n] of counts)if(n>1&&(n-1)*Buffer.byteLength(JSON.stringify(value))>n*6+12)shared.set(value,'$'+shared.size.toString(36));
  const texts=new Map();
  function literal(value) {
    if(typeof value==='string')return shared.get(value)||JSON.stringify(value);
    if(Array.isArray(value)||value&&typeof value==='object') {
      if(!texts.has(value))texts.set(value,Array.isArray(value)?'['+value.map(literal).join(',')+']':'{'+Object.entries(value).map(([key,item])=>JSON.stringify(key)+':'+literal(item)).join(',')+'}');
      return texts.get(value);
    }
    return JSON.stringify(value);
  }
  function tally(value) {
    if(!value||typeof value!=='object')return;
    const text=literal(value);
    if(text.length>60)repeats.set(text,(repeats.get(text)||0)+1);
    for(const item of Object.values(value))tally(item);
  }
  const repeats=new Map();
  tally(registry);
  const templates=new Map();
  function serialize(value) {
    if(typeof value==='string')return shared.get(value)||JSON.stringify(value);
    if(Array.isArray(value)||value&&typeof value==='object') {
      const text=literal(value),n=repeats.get(text)||0;
      // 引用处按次数摊薄后仍比重复写省才立模板；模板里的内容就是这段文字，不再引用别的模板。
      if(n>1&&(n-2)*Buffer.byteLength(text)>n*6+8) {
        if(!templates.has(text))templates.set(text,'$'+(shared.size+templates.size).toString(36));
        return templates.get(text)+'()';
      }
      return Array.isArray(value)?'['+value.map(serialize).join(',')+']':'{'+Object.entries(value).map(([key,item])=>JSON.stringify(key)+':'+serialize(item)).join(',')+'}';
    }
    return JSON.stringify(value);
  }
  const body=serialize(registry);
  const constants=[...shared].map(([value,name])=>name+'='+JSON.stringify(value)).concat([...templates].map(([text,name])=>name+'=()=>('+text+')'));
  return '(function(){const '+constants.join(',')+';\nglobalThis.MotionRegistry = '+body+';})();\n';
}
await output('catalog/registry-data.js', '/* 自动生成自 registry.json；请修改权威定义后运行 node scripts/build.mjs。Apache-2.0 */\n' + browserRegistrySource(registry));
// 首屏三个页签数量从正式目录生成。
const tabKinds=['action','composition','illustration'];
const tabCounts=Object.fromEntries(tabKinds.map(kind=>[kind,registry.effects.filter(effect=>effect.kind===kind).length]));
const countSummary=`目录有 ${tabCounts.action} 个单个动作、${tabCounts.illustration} 个插画单图、${tabCounts.composition} 个组合片段，共 ${registry.effects.length} 项；数量由目录定义自动生成，详见 [目录统计](CATALOG-STATS.md)。`;
const countSummaryEnglish=`The catalog contains ${tabCounts.action} individual motions, ${tabCounts.illustration} illustrations, and ${tabCounts.composition} sequences — ${registry.effects.length} entries in total. Counts are generated from the catalog definition; see [catalog statistics](CATALOG-STATS.md).`;
const readme=await readFile(path.join(root,'README.md'),'utf8');
const countBlock=/<!-- catalog-counts:start -->[\s\S]*?<!-- catalog-counts:end -->/g;
if([...readme.matchAll(countBlock)].length!==1)throw new Error('README 目录统计位置须唯一');
await output('README.md',readme.replace(countBlock,()=>`<!-- catalog-counts:start -->\n${countSummary}\n\n${countSummaryEnglish}\n<!-- catalog-counts:end -->`));
await output('CATALOG-STATS.md',[
  '# 目录统计', '',
  '数量的唯一来源为 [目录定义](catalog/registry.json)，本页及 README 概览由 `npm run build` 自动生成，`npm run check` 核对一致性。请勿手工维护数字。', '',
  '| 类别 | 数量 |', '| --- | ---: |',
  `| 单个动作 | ${tabCounts.action} |`, `| 插画单图 | ${tabCounts.illustration} |`,
  `| 组合片段 | ${tabCounts.composition} |`, `| 合计 | ${registry.effects.length} |`, '',
  '这里统计目录条目，不统计原创作品数量、资产权利归属或跨模型制作效果。', ''
].join('\n'));
const seenTabs=new Set();
const page=await readFile(path.join(root,'catalog/index.html'),'utf8');
const countedPage=page.replace(/(<button\b[^>]*data-kind="(action|composition|illustration)"[^>]*>[^<]*<span class="pill-count">)\d+(<\/span>)/g,(_,before,kind,after)=>{
  if(seenTabs.has(kind))throw new Error('目录页签重复：'+kind);
  seenTabs.add(kind);return before+tabCounts[kind]+after;
});
if(seenTabs.size!==tabKinds.length)throw new Error('目录页签数量节点缺失');
await output('catalog/index.html',countedPage);
const index = ['# 本地动效索引', '', '此索引和每项说明由 `catalog/registry.json` 生成。按 [需求方法](method.md) 提取主体、起止状态、动作关系与禁项；简单请求直接匹配，多段动作分别找。候选只提供线索，说明覆盖与缺口，再按 [快速上手](quickstart.md) 查看或导出源码。', '', `页面入口：\`catalog/index.html\`。${registry.effects.filter(e=>e.kind==='action').length} 个单个动作、${registry.effects.filter(e=>e.kind==='illustration').length} 个插画单图、${registry.effects.filter(e=>e.kind==='composition').length} 个组合片段。`, '', '历史页签已下线；已迁入条目从正式目录使用。出处与迁移依据见 [历史来源与维护](history.md)。'];
for (const c of registry.categories) {
  index.push('', '## ' + c.name, '', ...(c.description ? [c.description, ''] : []), '| 参考 | 用途与动作 | 行为线索 | 说明 |', '|---|---|---|---|');
  for (const e of registry.effects.filter(x => x.category === c.id)) {
    index.push(`| ${e.name} | ${e.summary} | ${e.aliases.join('、')} | [按需读取](effects/${e.id}.md) |`);
    const detail = [`# ${e.name}`, '', '以下说明描述现有实现，示例对象、时长和动作结构可按需求修改；以用户明确要求为准。', '', describe(e, {}, registry), '', '## 调整方式', '', `播放速度：${e.parameters.speed.min}–${e.parameters.speed.max} 倍。`, e.parameters.ease ? `速度变化：${e.parameters.ease.options.map(x => ({linear:'匀速',outCubic:'末尾减速',inOutCubic:'平缓加速、减速',inOutSine:'平缓往返',spring:'轻微回弹',outBounce:'回弹缓出',outElastic:'弹性缓出',outSine:'正弦缓出'}[x])).join('、')}。` : e.tempo_note, '', `预览定位：${e.preview_ms} 毫秒。固定演示总长：${e.duration_ms} 毫秒。`, '', '## 源码与使用', '', `- [${e.source.extraction ? "原码提取与接入源码" : "自编源码"}](../../${e.source.path})，${e.source.factory===e.id?"注册名称":"共享绘制入口"}：\`${e.source.factory}\`。`, '- [统一播放接口](../runtime-interface.md)，可播放、暂停、重播、定位时间和释放资源。', e.source.reference ? `- ${e.source.reference.credit_prefix || '效果参考'} ${e.source.reference.url ? `[${e.source.reference.name}](${e.source.reference.url})` : e.source.reference.name}${e.source.reference.credit_suffix ? ' ' + e.source.reference.credit_suffix : '。'}` : `- [Anime.js 官方文档](${e.source.reference_url})；使用固定版本 4.5.0 的计时器与速度曲线。`, e.source.extraction ? '- '+e.source.extraction+'许可为 Apache-2.0。'+(e.source.native_scene==='blender'?'Blender、Remotion与系统字体保留各自权利，详见随包来源说明。':e.source.library.startsWith('remotion@')?'Remotion、React与所用素材遵循各自许可，见来源说明。':'第三方 Anime.js 保留 MIT 许可。') : '- 自编效果未复制官方示例素材；许可为 Apache-2.0。第三方 Anime.js 保留 MIT 许可。', '', e.actions.length ? '所用动作：' + e.actions.map(id => `[${registry.effects.find(x => x.id === id).name}](${id}.md)`).join('、') + '。' : e.kind === 'composition' ? '这是一个组合片段；目录的组合拆解对照原画，相关动作弹窗播放已登记的独立动作。' : e.kind === 'illustration' ? '这是一个插画单图，可作为组合片段的图形素材复用。' : '这是一个单个动作，可在组合片段中复用。', ''];
    for (const reference of e.source.additional_references||[])detail.push(`补充效果参考：[${reference.name}](${reference.url})。`, '');
    if(!e.variants?.length)detail.push(...contentNotes(e));
    for (const variant of e.variants||[]) {
      const {id,label,...fields}=variant;
      detail.push('## 示例：'+label, '', describe({...e,...fields,variant_id:id,variant_name:label},{},registry), '', `使用同一动作定义，设置 \`variant_id: "${id}"\`；目录和相关动作弹窗均可切换。`, '');
      detail.push(...contentNotes({...e,...fields}));
      if (fields.source?.remotion && !e.source.remotion) detail.push('### 此示例的独立工程', '',
        `- [逐帧组件](../../${fields.source.remotion.component})与目录共用实际绘制函数。`,
        '- 复制源码或命令行导出包含固定依赖、绘制源码、本地素材清单与许可；字体素材随命令行导出复制。', '');
    }
    if(e.source.remotion)detail.push('## Remotion 复用', '', `- [逐帧画面组件](../../${e.source.remotion.component})与目录共用实际绘制源码。`, e.source.frame_cache?'- 目录“复制源码”提供完整独立工程、固定依赖版本与许可；二进制工程和素材单独准备，命令行导出自动复制；“复制提示词”按 Remotion 当前帧驱动画面。':e.aboutlove?'- 目录“复制源码”提供完整独立工程、实际绘制函数、固定依赖版本、本地字体清单与许可；字体和完整组合的原声由命令行导出自动复制。':'- 目录“复制源码”提供完整独立工程、固定依赖版本、内嵌矢量与许可；“复制提示词”按 Remotion 当前帧驱动画面。', `- 输出画幅 ${e.source.remotion.width}×${e.source.remotion.height}，每秒 ${e.source.remotion.fps} 帧；${e.source.frame_cache?'按原制作帧时钟定位视频缓存；运行素材与已登记文字源码随独立导出提供。原制作媒体按制作说明单独准备，修改三维场景须另行重渲染。':e.aboutlove?.composition?'等比保留1080×1440竖幅；字体与原声随独立工程交付并从本地加载。':e.aboutlove?'等比保留逻辑画板；原字体随独立工程交付并从本地加载。':'等比保留逻辑画板，无外部图片、声音或字体请求。'}`, '');
    await output(`references/effects/${e.id}.md`, detail.join('\n'));
  }
}
await output('references/index.md', index.join('\n') + '\n');
console.log(checking ? '统一定义与所有生成文件一致。' : `已生成 ${registry.effects.length} 个效果说明、轻量索引和页面数据。`);
