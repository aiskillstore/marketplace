import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, relative, resolve, sep } from 'node:path';

const RULES = JSON.parse(readFileSync(new URL('../references/platform-rules.json', import.meta.url), 'utf8'));
const platforms = new Set(Object.values(RULES).flatMap(rule => rule.platforms));
const ratios = new Set(['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9']);
const takeOf = item => item.image_take ?? 1;
const sortJSON = v => (Array.isArray(v)
  ? `[${v.map(sortJSON).join(', ')}]`
  : v && typeof v === 'object'
    ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}: ${sortJSON(v[k])}`).join(', ')}}`
    : JSON.stringify(v ?? null));
const signature = value => digest(sortJSON(value));
export const digest = value => createHash('sha256').update(value).digest('hex');
export const readJSON = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
function writeJSON(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temp, JSON.stringify(value, null, 2), { flag: 'wx' });
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
}
function nonempty(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`请填写 ${label}`);
  return value.trim();
}
const isURL = value => /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
function httpsURL(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('远程素材需要 HTTPS URL');
  return value;
}
function isFile(path) {
  const st = statSync(path, { throwIfNoEntry: false });
  return st?.isFile() && st.size > 0;
}
function mode(item) {
  if (item.missing) return 'pending';
  if (item.from_slot) return 'shared';
  if (item.reuse) return 'reuse';
  return 'image';
}
function rules({ target: t }) {
  if (!t) return [];
  return Object.entries(RULES).filter(([id, r]) => r.platforms.includes(t.platform)
    && (r.site === '*' || r.site === t.site) && r.placements.includes(t.placement)
    && (!r.categories || r.categories.includes(t.category)) && (!r.opt_in || t.confirmed_rules?.includes(id)));
}
function limits(item) {
  const fields = ['ratio', 'min_size', 'max_bytes', 'formats', 'photo', 'no_overlay'];
  return Object.fromEntries(rules(item).filter(([, r]) => r.level === '硬性')
    .flatMap(([, r]) => fields.filter(key => key in r).map(key => [key, r[key]])));
}
const ratio = (doc, item) => item.aspect_ratio ?? limits(item).ratio ?? doc.aspect_ratio ?? '1:1';
export function validate(doc) {
  for (const k of ['title', 'sku', 'identity']) nonempty(doc[k], k);
  if (!Array.isArray(doc.slots) || !doc.slots.length) throw new Error('slots 必须至少包含一项');
  if (!Array.isArray(doc.photos ?? [])) throw new Error('photos 需为原实拍列表');
  for (const photo of doc.photos ?? []) for (const k of ['file', 'role']) nonempty(photo?.[k], `photos.${k}`);
  if (!ratios.has(doc.aspect_ratio ?? '1:1')) throw new Error('项目默认画幅不支持');
  const items = new Map(), ids = new Set();
  for (const item of doc.slots) {
    const id = nonempty(item?.id, '图位编号');
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,59}$/.test(item.id) || ids.has(id.toLowerCase())) {
      throw new Error('编号必须唯一且只用字母、数字、下划线、连字符');
    }
    if (!Number.isSafeInteger(takeOf(item)) || takeOf(item) < 1) throw new Error(`${id} 的 image_take 必须是正整数`);
    if (['missing', 'reuse', 'from_slot'].filter(k => item[k]).length > 1) {
      throw new Error(`${id} 只选一个素材来源：reuse、from_slot 或 missing`);
    }
    if (item.from_slot && !items.has(item.from_slot)) throw new Error(`${id} 的 from_slot 须引用排在前面的图位`);
    for (const k of ['purpose', 'direction']) nonempty(item[k], `${id}.${k}`);
    for (const k of ['reuse', 'missing', 'style_ref']) if (item[k] != null) nonempty(item[k], `${id}.${k}`);
    if (item.target) {
      for (const k of ['platform', 'site', 'category', 'placement']) nonempty(item.target[k], `${id}.target.${k}`);
      if (!platforms.has(item.target.platform)) throw new Error(`${id} 不支持的平台代号 ${item.target.platform}`);
      for (const k of ['question', 'source']) nonempty(item[k], `${id}.${k}`);
      const confirmed = item.target.confirmed_rules ?? [];
      if (!Array.isArray(confirmed) || !confirmed.every(k => RULES[k]?.opt_in)) throw new Error(`${id} 含未知类目确认项`);
    }
    if (!ratios.has(ratio(doc, item))) throw new Error(`${id} 的画幅不支持`);
    if (item.text || item.fact) nonempty(item.source, `${id}.source`);
    if (item.style_ref) nonempty(item.style_role, `${id}.style_role`);
    ids.add(id.toLowerCase());
    items.set(id, item);
  }
  return items;
}

function blocks(doc, items) {
  const reasons = new Map(), real = new Map(), groups = new Map();
  const photos = new Set((doc.photos ?? []).map(p => p.file));
  for (const item of items.values()) {
    const { id, from_slot: parent, target } = item;
    const photo = parent ? real.get(parent) : photos.has(item.reuse);
    real.set(id, photo && !item.export?.caption);
    const spec = limits(item);
    if (item.missing) reasons.set(id, item.missing);
    else if (spec.photo && !photo) reasons.set(id, '需要该 SKU 的实拍，请在 photos 登记并使用实拍来源');
    else if (spec.no_overlay && (item.text || item.export?.caption)) reasons.set(id, '该图位不允许叠加文案');
    else if (spec.ratio && spec.ratio !== ratio(doc, item)) reasons.set(id, `图位要求画幅 ${spec.ratio}`);
    for (const [key, rule] of rules(item)) {
      if (!rule.max_count) continue;
      const group = JSON.stringify([key, target.platform, target.site]);
      if (!groups.has(group)) groups.set(group, [rule.max_count, []]);
      groups.get(group)[1].push(id);
    }
  }
  for (const [max, ids] of groups.values()) {
    if (ids.length > max) for (const id of ids) {
      if (!reasons.has(id)) reasons.set(id, `同一商品的该图集超过 ${max} 张，需精简图单`);
    }
  }
  for (const item of items.values()) blockDependency(item, reasons);
  return reasons;
}
function blockDependency({ id, from_slot: parent }, reasons) {
  if (parent && reasons.has(parent) && !reasons.has(id)) reasons.set(id, `来源图位 ${parent} 待处理`);
}

// Planning checks whether the declared inputs are available without building API arguments.
function checkReferences(root, doc, item) {
  if (!doc.photos?.length) throw new Error('生成前至少提供一张可辨认的原商品实拍');
  const refs = doc.photos.map(({ file }) => file);
  if (item.style_ref) refs.push(item.style_ref);
  if (refs.length > 10) throw new Error('单张图最多使用 10 个参考（含风格图）');
  for (const name of refs) {
    const ref = name.trim();
    if (ref.includes(',')) throw new Error('参考路径不能含逗号，HTTPS 链接中的逗号请编码为 %2C');
    if (isURL(ref)) { httpsURL(ref); continue; }
    const st = statSync(resolve(root, ref), { throwIfNoEntry: false });
    if (!st?.isFile() || !st.size || st.size > 30 * 1024 ** 2 || !/^\.(?:jpe?g|png)$/i.test(extname(ref))) {
      throw new Error(`参考图不存在或不是 30 MB 内的 PNG/JPEG：${ref}`);
    }
  }
}

function imageState(root, item) {
  let state;
  try { state = readJSON(resolve(root, 'jobs', item.id, `image-v${takeOf(item)}.json`)); }
  catch (e) {
    if (e.code === 'ENOENT') return { status: 'planned' };
    throw new Error('无法读取该版本的任务回执，请先核对，勿重新提交');
  }
  let status = state?.status;
  const task_id = state?.task_id ?? null;
  if (status === 'failed') return { status, task_id };
  if (status === 'succeed' || status === 'succeeded') {
    const artifact = state.artifact;
    return typeof artifact === 'string' && artifact && isFile(resolve(root, artifact))
      ? { status: 'succeeded', task_id, artifact } : { status: 'download_needed', task_id };
  }
  if (!task_id || !['submitted', 'processing'].includes(status)) status = 'submission_unknown';
  return { status, task_id };
}
function info(doc, item) {
  const applicable = rules(item);
  return { id: item.id, purpose: item.purpose, target: item.target ?? null, question: item.question ?? null,
    source: item.source ?? null, aspect_ratio: ratio(doc, item), rules: applicable.map(([id]) => id),
    rule_status: applicable.some(([, r]) => r.level === '硬性') ? '已匹配硬性规则，按类目和图位验收'
      : applicable.length ? '仅有设计建议或待核规则，平台要求待核验' : '未覆盖此图位的专门规则，待核验' };
}
export function plan(root, doc, items) {
  const blocked = blocks(doc, items);
  const destinations = new Map();
  const counts = { reuse_count: 0, local_export_count: 0, shared_count: 0, pending_count: 0, new_image_tasks: 0, existing_tasks: 0 };
  const slots = [...items.values()].map(item => {
    let method = mode(item);
    let count = { shared: 'shared_count', reuse: 'reuse_count', image: 'new_image_tasks' }[method];
    let task;
    blockDependency(item, blocked);
    if (!blocked.has(item.id)) {
      try {
        if (method === 'reuse') {
          if (isURL(item.reuse)) httpsURL(item.reuse);
          else if (!isFile(resolve(root, item.reuse))) throw new Error('复用原图尚未放入项目');
        } else if (method === 'image') {
          task = imageState(root, item);
          if (task.status === 'failed') throw new Error('该版本的任务已失败；确认付费后再增加 image_take');
          if (task.status === 'planned') checkReferences(root, doc, item);
          else count = 'existing_tasks';
        }
      } catch (e) { blocked.set(item.id, e.message); }
    }
    const platform = item.target?.platform ?? null, site = item.target?.site ?? null;
    const dest = JSON.stringify([platform, site]);
    if (!destinations.has(dest)) destinations.set(dest, { platform, site, delivery_count: 0,
      ...Object.fromEntries(Object.keys(counts).map(k => [k, 0])) });
    const group = destinations.get(dest);
    group.delivery_count += 1;
    if (blocked.has(item.id)) { method = 'pending'; count = 'pending_count'; }
    group[count]++; counts[count]++;
    if (item.export && method !== 'pending') { group.local_export_count++; counts.local_export_count++; }
    return { ...info(doc, item), mode: method, reason: blocked.get(item.id) ?? null, direction: item.direction,
      text: item.text ?? '', from_slot: item.from_slot ?? null, reuse: item.reuse ?? null, export: item.export ?? null,
      ...(task && { status: task.status, task_id: task.task_id ?? null }) };
  });
  const needs_confirmation = items.size > 1 && counts.new_image_tasks > 0;
  return { sku: doc.sku, delivery_count: items.size, needs_confirmation, available_to_prepare: items.size - counts.pending_count,
    ...counts, destinations: [...destinations.values()], slots };
}

export async function report(root, path, doc, items, { exportImage, inspectImage }) {
  const out = resolve(root, 'product-delivery.json');
  if (out.toLowerCase() === path.toLowerCase()) throw new Error('请给项目源文件与交付清单使用不同文件名');
  const blocked = blocks(doc, items), finished = new Map();
  for (const item of items.values()) {
    const row = { ...info(doc, item), text: item.text ?? '', method: mode(item),
      from_slot: item.from_slot ?? null, file: null, task_id: null, review: '待成图' };
    try {
      if (blocked.has(item.id)) {
        Object.assign(row, { status: 'pending', reason: blocked.get(item.id) });
      } else {
        const source = finished.get(item.from_slot);
        const shared = source?.file && !['external_reference', 'technical_failed', 'review_failed'].includes(source.status);
        const state = source ? { status: shared ? 'shared' : 'waiting_source', artifact: shared ? source.file : null }
          : item.reuse ? (isURL(item.reuse) ? { status: 'external_reference', reference_url: httpsURL(item.reuse) }
            : isFile(resolve(root, item.reuse)) ? { status: 'reused', artifact: item.reuse } : { status: 'source_missing' })
            : imageState(root, item);
        Object.assign(row, { status: state.status, task_id: state.task_id ?? null });
        if (state.reference_url) Object.assign(row, { reference_url: state.reference_url, review: '下载到项目并检查原件后可交付' });
        if (state.artifact) {
          let file = resolve(root, state.artifact);
          row.file = state.artifact;
          const spec = limits(item), aspect = ratio(doc, item);
          if (item.export) file = await exportImage(root, item, file, spec, aspect);
          row.file = relative(root, file).split(sep).join('/');
          row.review = typeof item.review === 'string' ? item.review : '待视觉验收';
          row.technical = await inspectImage(root, file, aspect, spec);
          row.review_key = signature([digest(readFileSync(file)), doc.sku, doc.identity, takeOf(item), row.file,
            row.target, Object.fromEntries(rules(item)), item.purpose, item.direction, item.fact, item.source, item.question, item.text]);
          if (row.technical.errors.length) row.status = 'technical_failed';
          else if (item.review?.key === row.review_key && item.review.notes && ['pass', 'fail'].includes(item.review.result)) {
            row.review = item.review.notes;
            row.status = item.review.result === 'pass' ? 'reviewed' : 'review_failed';
          }
        }
      }
    } catch (e) { Object.assign(row, { status: 'technical_failed', reason: e.message, review: '待处理' }); }
    finished.set(item.id, row);
  }
  const slots = [...finished.values()];
  const result = { sku: doc.sku, rules: Object.fromEntries(slots.flatMap(row => row.rules).map(key => [key, RULES[key]])), slots };
  writeJSON(out, result);
  return { file: out, ...result };
}
