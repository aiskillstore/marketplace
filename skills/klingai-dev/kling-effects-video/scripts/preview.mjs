/**
 * 把当前候选写成一页 HTML。封面内嵌为 JPEG，参考视频只保留链接。不提交、不扣费。
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { thumbnailJpeg } from './cover-image.mjs';
import { formatInputs, resolveEffect } from './effects.mjs';

const MAX_PICKS = 8;
// 模板中心的原图 PNG 有 20MB 以上。压成缩略图之前只挡住异常大的下载。
const MAX_COVER_BYTES = 40 * 1024 * 1024;
const COVER_PROCESS = 'x-oss-process=image/resize,w_320/format,jpg';
const PREVIEW_FILE = 'effect-picks.html';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

function httpUrl(value, label) {
  let parsed;
  try {
    parsed = new URL(String(value || ''));
  } catch {
    throw new Error(`${label} URL is invalid / ${label}地址无效`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`${label} URL must be http(s) / ${label}地址须为 http(s)`);
  }
  return parsed.href;
}

export function resolvePreviewEffects(effects, queries) {
  const names = (queries || []).map((item) => String(item || '').trim()).filter(Boolean);
  if (!names.length) {
    throw new Error('Preview needs at least one --effect / 候选页至少要一个 --effect');
  }
  if (names.length > MAX_PICKS) {
    throw new Error(`Preview accepts at most ${MAX_PICKS} templates / 候选页最多 ${MAX_PICKS} 个模板`);
  }
  const picked = [];
  const seen = new Set();
  for (const name of names) {
    const resolved = resolveEffect(effects, name);
    if (!resolved.effect) {
      const lines = [resolved.error];
      for (const item of resolved.candidates || []) {
        lines.push(`  ${item.name}  ${item.key}  images=${item.imageCount}  ${formatInputs(item)}`);
      }
      throw new Error(lines.join('\n'));
    }
    if (seen.has(resolved.effect.key)) continue;
    if (!resolved.effect.cover || !resolved.effect.video) {
      throw new Error(`Template is missing cover or video / 模板缺少封面或参考视频: ${resolved.effect.name}`);
    }
    seen.add(resolved.effect.key);
    picked.push(resolved.effect);
  }
  return picked;
}

export function buildPreviewHtml({ title, cards }) {
  const heading = escapeHtml(String(title || '').trim().slice(0, 80) || '选一个特效');
  const items = cards.map((card) => {
    const dataUri = String(card.dataUri || '');
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(dataUri)) {
      throw new Error(`Cover data is invalid / 封面数据无效: ${card.name}`);
    }
    const video = escapeHtml(httpUrl(card.video, '参考视频'));
    const name = escapeHtml(card.name);
    const points = escapeHtml(card.points);
    return `<article class="card">
      <div class="tool"><a href="${video}" target="_blank" rel="noopener noreferrer" aria-label="${name} 参考视频"><svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 9.5 9.5 6.5M7 4.5H4.8A1.8 1.8 0 0 0 3 6.3v4.9A1.8 1.8 0 0 0 4.8 13h4.9a1.8 1.8 0 0 0 1.8-1.8V9M9 3h4v4M13 3 7.5 8.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg></a></div>
      <img src="${dataUri}" alt="">
      <div class="name">${name}</div>
      <div class="points">${points}</div>
    </article>`;
  }).join('\n');
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${heading}</title>
  <style>
    :root { color-scheme: dark; --bg: #141414; --card: #242424; --stroke: #333; --text: #f2f2f2; --muted: #9a9a9a; --fill: #333; }
    @media (prefers-color-scheme: light) {
      :root { color-scheme: light; --bg: #f3f3f3; --card: #fff; --stroke: #e6e6e6; --text: #1a1a1a; --muted: #666; --fill: #eee; }
    }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 48px 24px 72px; background: var(--bg); color: var(--text); font: 14px/1.45 "Segoe UI", system-ui, sans-serif; }
    h1, .note, .grid { width: min(1080px, 100%); margin-left: auto; margin-right: auto; }
    h1 { font-size: 20px; font-weight: 600; margin: 0 0 8px; text-align: center; }
    .note { margin: 0 auto 28px; width: min(460px, 100%); color: var(--muted); text-align: center; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 16px; }
    @media (max-width: 520px) { body { padding: 28px 16px 48px; } }
    .card { border: 1px solid var(--stroke); border-radius: 12px; background: var(--card); padding: 10px; }
    .tool { display: flex; justify-content: flex-end; margin-bottom: 8px; }
    .tool a { color: var(--muted); line-height: 0; }
    .card img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 8px; display: block; background: var(--fill); }
    .name { text-align: center; margin-top: 10px; font-weight: 500; }
    .points { text-align: center; color: var(--muted); font-size: 13px; }
  </style>
</head>
<body>
  <h1>${heading}</h1>
  <p class="note">这是候选页，还没开始生成。回到聊天回复一个模板名，才会生成视频。数字是资源包扣减，也是原价。右上角链接打开参考视频。</p>
  <div class="grid">
    ${items}
  </div>
</body>
</html>
`;
}

/** 让 CDN 先把封面缩成宽 320 的 JPEG。已有处理参数时不重复拼接。 */
export function coverResizeUrl(coverUrl) {
  const parsed = new URL(httpUrl(coverUrl, '封面'));
  const base = `${parsed.origin}${parsed.pathname}${parsed.search}`;
  if (parsed.search.includes('x-oss-process=')) return `${base}${parsed.hash}`;
  const joiner = parsed.search ? '&' : '?';
  return `${base}${joiner}${COVER_PROCESS}${parsed.hash}`;
}

function isJpeg(bytes) {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function isImage(bytes) {
  const png = bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  return isJpeg(bytes) || png;
}

async function readHttpImage(url) {
  const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_COVER_BYTES) throw new Error('Cover exceeds 40MB / 封面超过 40MB');
  if (!isImage(bytes)) throw new Error('Cover is not an image / 封面不是图片');
  return bytes;
}

async function downloadCover(url) {
  const target = httpUrl(url, '封面');
  const resized = coverResizeUrl(target);
  if (resized !== target) {
    try {
      return { bytes: await readHttpImage(resized), resized: true };
    } catch {
      // CDN 未处理或返回的不是图片时，改下原图，再在本地压缩。
    }
  }
  return { bytes: await readHttpImage(target), resized: false };
}

function coverForPage(downloaded) {
  const bytes = Buffer.isBuffer(downloaded) ? downloaded : downloaded.bytes;
  const resized = !Buffer.isBuffer(downloaded) && downloaded.resized;
  if (resized && isJpeg(bytes)) return bytes;
  return thumbnailJpeg(bytes);
}

export async function writeEffectPreview({
  effects,
  queries,
  outputDir,
  title,
  fetchCover = downloadCover,
}) {
  const picked = resolvePreviewEffects(effects, queries);
  const cards = [];
  for (const effect of picked) {
    let downloaded;
    try {
      downloaded = await fetchCover(effect.cover);
    } catch (error) {
      throw new Error(`Cover download failed / 封面下载失败: ${effect.name}\n${error?.message || error}`);
    }
    let jpeg;
    try {
      jpeg = coverForPage(downloaded);
    } catch (error) {
      throw new Error(`Cover decode failed / 封面无法处理: ${effect.name}\n${error?.message || error}`);
    }
    cards.push({
      name: effect.name,
      points: String(effect.points),
      video: effect.video,
      dataUri: `data:image/jpeg;base64,${jpeg.toString('base64')}`,
    });
  }
  const html = buildPreviewHtml({ title, cards });
  await mkdir(outputDir, { recursive: true });
  const file = join(outputDir, PREVIEW_FILE);
  await writeFile(file, html, 'utf8');
  return { file, count: cards.length };
}
