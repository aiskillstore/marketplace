/**
 * 特效模板匹配、请求体和本地图片校验。不发 HTTP。
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** 正式调用读包内 effects.json。测试可设 KLING_EFFECTS_FILE 指向夹具，不要在正式调用里设置。 */
export function loadEffects() {
  const override = (process.env.KLING_EFFECTS_FILE || '').trim();
  const root = override || join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'effects.json');
  return JSON.parse(readFileSync(root, 'utf8'));
}

export function formatInputs(effect) {
  if (effect.inputs.length >= 2) {
    return `第一张: ${effect.inputs[0]}；第二张: ${effect.inputs[1]}`;
  }
  return effect.inputs[0] || '';
}

/** 只接受唯一的 key 或完整中文名。其余一律交回候选，不猜 ID。 */
export function resolveEffect(effects, query) {
  const name = String(query || '').trim();
  if (!name) {
    return { error: 'Missing --effect / 缺少 --effect' };
  }
  const byKey = effects.find((item) => item.key === name);
  if (byKey) return { effect: byKey };
  const byName = effects.filter((item) => item.name === name);
  if (byName.length === 1) return { effect: byName[0] };
  const folded = name.toLowerCase();
  const candidates = effects.filter((item) => (
    item.name.includes(name) || item.key.includes(folded)
  )).slice(0, 8);
  return {
    error: `Effect is not an exact match / 特效没有唯一匹配: ${name}`,
    candidates,
  };
}

export function imageCountError(effect, count) {
  if (count === effect.imageCount) return '';
  const hint = formatInputs(effect);
  return `Template needs ${effect.imageCount} image(s), got ${count} / 模板需要 ${effect.imageCount} 张图，当前 ${count} 张。${hint}`;
}

export function buildEffectBody(effect, values) {
  if (effect.imageCount === 1) {
    return { effect_scene: effect.key, input: { image: values[0] } };
  }
  return { effect_scene: effect.key, input: { images: values.slice(0, effect.imageCount) } };
}

export function imageSize(buf) {
  if (
    buf.length >= 24
    && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
  ) {
    return { type: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 8 < buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1];
      if (marker === 0xd8 || marker === 0xd9) {
        offset += 2;
        continue;
      }
      const size = buf.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xc3) {
        return {
          type: 'jpeg',
          height: buf.readUInt16BE(offset + 5),
          width: buf.readUInt16BE(offset + 7),
        };
      }
      if (size < 2) break;
      offset += 2 + size;
    }
  }
  return null;
}

export function assertLocalImage(buf, label) {
  if (buf.length > MAX_IMAGE_BYTES) {
    throw new Error(`Image exceeds 10MB / 图片超过 10MB: ${label}`);
  }
  const size = imageSize(buf);
  if (!size) {
    throw new Error(`Image must be jpg or png / 图片只接受 jpg、jpeg、png: ${label}`);
  }
  if (size.width < 300 || size.height < 300) {
    throw new Error(
      `Image side must be >= 300px / 图片边长不能小于 300px: ${label} (${size.width}x${size.height})`,
    );
  }
  const ratio = size.width / size.height;
  if (ratio < 1 / 2.5 || ratio > 2.5) {
    throw new Error(
      `Image aspect must be between 1:2.5 and 2.5:1 / 图片宽高比须在 1:2.5 到 2.5:1: ${label}`,
    );
  }
}

export function assertImageReference(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
  if (/\.(gif|webp|bmp|heic|avif)$/i.test(parsed.pathname)) {
    throw new Error(`Image must be jpg or png / 图片只接受 jpg、jpeg、png: ${value}`);
  }
}

export function isBalanceError(message) {
  return /余额|资源包|quota|balance|insufficient/i.test(String(message || ''));
}

export function formatDeduction(value) {
  if (value == null) return '';
  return typeof value === 'string' ? value : JSON.stringify(value);
}
