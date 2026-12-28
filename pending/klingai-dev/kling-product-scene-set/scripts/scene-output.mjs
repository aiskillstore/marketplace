import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { digest } from './scene-project.mjs';

function localSharp(root) {
  try { return createRequire(resolve(root, 'package.json'))('sharp'); }
  catch (error) {
    throw new Error('本地技术验收与导出需要 sharp；请在项目目录运行 npm install --no-save sharp@0.33.5', { cause: error });
  }
}
const imageFormat = { jpeg: 'JPEG', png: 'PNG', webp: 'WEBP' };

export async function inspectImage(root, file, ratio, spec) {
  const sharp = localSharp(root);
  const meta = await sharp(file).metadata();
  // Decode the pixels too; metadata alone can pass a truncated file.
  await sharp(file).stats();
  const rotated = meta.orientation >= 5 && meta.orientation <= 8;
  const [width, height] = rotated ? [meta.height, meta.width] : [meta.width, meta.height];
  const bytes = statSync(file).size;
  const format = imageFormat[meta.format] ?? meta.format.toUpperCase();
  const [a, b] = ratio.split(':').map(Number);
  const [minW, minH] = spec.min_size ?? [1, 1];
  const errors = [];
  if (width * b !== height * a) errors.push(`画幅与目标 ${ratio} 不符`);
  if (width < minW || height < minH) errors.push(`最小尺寸为 ${minW}×${minH}`);
  if (spec.max_bytes && bytes > spec.max_bytes) errors.push('文件大小超限');
  if (spec.formats && !spec.formats.includes(format)) errors.push('文件格式不符');
  return { width, height, bytes, format, errors };
}

const escapeText = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function color(value, fallback) {
  const result = value ?? fallback;
  if (!/^#[a-f0-9]{6}$/i.test(result)) throw new Error('颜色须使用 #RRGGBB');
  return result;
}

export async function exportImage(root, item, source, spec, ratio) {
  const cfg = item.export;
  const [width, height] = cfg.size ?? [];
  const [a, b] = ratio.split(':').map(Number);
  if (![width, height].every(x => Number.isSafeInteger(x) && x > 0) || width * b !== height * a || width * height > 50_000_000) {
    throw new Error('export.size 须符合目标画幅且在 5000 万像素以内');
  }
  const format = (cfg.format ?? 'JPEG').toUpperCase();
  if (!['JPEG', 'PNG'].includes(format) || (spec.formats && !spec.formats.includes(format))) {
    throw new Error('请选择目标图位可用的 JPEG 或 PNG');
  }
  const fit = cfg.fit ?? 'contain';
  if (!['contain', 'crop'].includes(fit)) throw new Error('export.fit 仅支持 contain 或 crop');
  if (cfg.caption && cfg.caption !== item.text) throw new Error('export.caption 须等于该图位已确认的 text');
  const fontfile = cfg.caption ? resolve(root, cfg.font) : null;
  const folder = resolve(root, 'exports', item.id);
  const key = digest(JSON.stringify([digest(readFileSync(source)), cfg, ratio, spec, fontfile && digest(readFileSync(fontfile))]));
  const target = resolve(folder, `${key}.${format === 'JPEG' ? 'jpg' : 'png'}`);
  const sharp = localSharp(root);
  if (statSync(target, { throwIfNoEntry: false })?.isFile()) {
    try { if (!(await inspectImage(root, target, ratio, spec)).errors.length) return target; }
    catch { /* Rebuild a corrupt export from the original source. */ }
  }
  const background = color(cfg.background, '#ffffff');
  let band = 0;
  const overlays = [];
  if (cfg.caption) {
    const size = cfg.font_size ?? Math.max(16, Math.floor(width / 22));
    if (!Number.isSafeInteger(size) || size < 1 || size >= height) throw new Error('export.font_size 不合法');
    const foreground = color(cfg.color, '#161616');
    const { data, info } = await sharp({ text: { text: `<span foreground="${foreground}">${escapeText(cfg.caption)}</span>`,
      font: `${cfg.font_family ?? 'sans'} ${size}`, fontfile, rgba: true } }).png().toBuffer({ resolveWithObject: true });
    const padding = Math.max(8, Math.floor(size / 2));
    band = info.height + 2 * padding;
    if (info.width > width - 16 || band >= height) throw new Error('文案超出版心，请缩短文案或调整字号');
    overlays.push({ input: data, top: height - band + padding, left: Math.floor((width - info.width) / 2) });
  }
  const content = await sharp(source).rotate().flatten({ background }).resize(width, height - band,
    { fit: fit === 'crop' ? 'cover' : 'contain', background }).png().toBuffer();
  const image = sharp({ create: { width, height, channels: 3, background } })
    .composite([{ input: content, top: 0, left: 0 }, ...overlays]);
  mkdirSync(folder, { recursive: true });
  const temp = resolve(folder, `${randomUUID()}.tmp`);
  try {
    for (const quality of format === 'JPEG' ? [94, 88, 80, 70, 55, 40] : [null]) {
      await (quality ? image.clone().jpeg({ quality, mozjpeg: true }) : image.clone().png()).toFile(temp);
      if (!spec.max_bytes || statSync(temp).size <= spec.max_bytes) break;
    }
    const result = await inspectImage(root, temp, ratio, spec);
    if (result.errors.length) throw new Error(`${result.errors.join('、')}，请调整导出尺寸或格式`);
    renameSync(temp, target);
    return target;
  } finally { rmSync(temp, { force: true }); }
}
