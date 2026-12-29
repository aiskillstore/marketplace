/**
 * 把封面压成 JPEG。PNG 用 Node 自带的 zlib 解码；JPEG 编解码用随包的 jpeg-js。
 * 不引入 sharp，也不依赖本机的图像库。
 */
import { createRequire } from 'node:module';
import { inflateSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const jpeg = require('./vendor/jpeg-js/index.js');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_EDGE = 320;
const JPEG_QUALITY = 68;
const FLAT_BG = 38;
const MAX_PIXELS = 64_000_000;

const ADAM7 = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
];

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function assertDimensions(width, height) {
  if (!width || !height || width > 16384 || height > 16384 || width * height > MAX_PIXELS) {
    throw new Error(`Cover dimensions are unsupported / 封面尺寸无法处理: ${width}x${height}`);
  }
}

function unfilter(inflated, width, height, bpp) {
  const stride = width * bpp;
  const expected = (stride + 1) * height;
  if (inflated.length < expected) {
    throw new Error('Truncated PNG / PNG 数据不完整');
  }
  const out = Buffer.alloc(height * stride);
  let src = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = inflated[src];
    src += 1;
    const rowStart = y * stride;
    const prev = y === 0 ? -1 : rowStart - stride;
    for (let i = 0; i < stride; i += 1) {
      const raw = inflated[src + i];
      const left = i >= bpp ? out[rowStart + i - bpp] : 0;
      const up = prev < 0 ? 0 : out[prev + i];
      const upLeft = prev < 0 || i < bpp ? 0 : out[prev + i - bpp];
      let value = raw;
      if (filter === 1) value = raw + left;
      else if (filter === 2) value = raw + up;
      else if (filter === 3) value = raw + Math.floor((left + up) / 2);
      else if (filter === 4) value = raw + paeth(left, up, upLeft);
      else if (filter !== 0) throw new Error(`Unsupported PNG filter / 不支持的 PNG 过滤: ${filter}`);
      out[rowStart + i] = value & 255;
    }
    src += stride;
  }
  return out;
}

function sampleAlpha(trns, sample) {
  if (!trns || trns.length < 2) return 255;
  return sample === trns[1] ? 0 : 255;
}

function rgbAlpha(trns, r, g, b) {
  if (!trns || trns.length < 6) return 255;
  return r === trns[1] && g === trns[3] && b === trns[5] ? 0 : 255;
}

function toRgba(raw, width, height, colorType, palette, trns) {
  const count = width * height;
  const rgba = new Uint8Array(count * 4);
  if (colorType === 0) {
    for (let i = 0; i < count; i += 1) {
      const value = raw[i];
      const offset = i * 4;
      rgba[offset] = value;
      rgba[offset + 1] = value;
      rgba[offset + 2] = value;
      rgba[offset + 3] = sampleAlpha(trns, value);
    }
    return rgba;
  }
  if (colorType === 2) {
    for (let i = 0; i < count; i += 1) {
      const source = i * 3;
      const offset = i * 4;
      rgba[offset] = raw[source];
      rgba[offset + 1] = raw[source + 1];
      rgba[offset + 2] = raw[source + 2];
      rgba[offset + 3] = rgbAlpha(trns, raw[source], raw[source + 1], raw[source + 2]);
    }
    return rgba;
  }
  if (colorType === 4) {
    for (let i = 0; i < count; i += 1) {
      const value = raw[i * 2];
      const offset = i * 4;
      rgba[offset] = value;
      rgba[offset + 1] = value;
      rgba[offset + 2] = value;
      rgba[offset + 3] = raw[i * 2 + 1];
    }
    return rgba;
  }
  if (colorType === 6) {
    rgba.set(raw.subarray(0, count * 4));
    return rgba;
  }
  if (colorType === 3) {
    if (!palette) throw new Error('PNG palette is missing / PNG 缺少调色板');
    for (let i = 0; i < count; i += 1) {
      const index = raw[i];
      const source = index * 3;
      if (source + 2 >= palette.length) {
        throw new Error('PNG palette index is out of range / PNG 调色板下标越界');
      }
      const offset = i * 4;
      rgba[offset] = palette[source];
      rgba[offset + 1] = palette[source + 1];
      rgba[offset + 2] = palette[source + 2];
      rgba[offset + 3] = trns && index < trns.length ? trns[index] : 255;
    }
    return rgba;
  }
  throw new Error(`Unsupported PNG color type / 不支持的 PNG 颜色类型: ${colorType}`);
}

function passLength(size, origin, step) {
  if (size <= origin) return 0;
  return Math.ceil((size - origin) / step);
}

function paintPass(rgba, width, pass, pw, ph, x0, y0, dx, dy) {
  let index = 0;
  for (let y = 0; y < ph; y += 1) {
    for (let x = 0; x < pw; x += 1) {
      const offset = ((y0 + y * dy) * width + (x0 + x * dx)) * 4;
      rgba[offset] = pass[index];
      rgba[offset + 1] = pass[index + 1];
      rgba[offset + 2] = pass[index + 2];
      rgba[offset + 3] = pass[index + 3];
      index += 4;
    }
  }
}

function decodeAdam7(inflated, width, height, bpp, colorType, palette, trns) {
  const rgba = new Uint8Array(width * height * 4);
  let src = 0;
  for (const [x0, y0, dx, dy] of ADAM7) {
    const pw = passLength(width, x0, dx);
    const ph = passLength(height, y0, dy);
    if (!pw || !ph) continue;
    const bytes = (pw * bpp + 1) * ph;
    if (src + bytes > inflated.length) throw new Error('Truncated PNG / PNG 数据不完整');
    const raw = unfilter(inflated.subarray(src, src + bytes), pw, ph, bpp);
    src += bytes;
    paintPass(rgba, width, toRgba(raw, pw, ph, colorType, palette, trns), pw, ph, x0, y0, dx, dy);
  }
  return rgba;
}

function decodePng(buffer) {
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Cover is not a PNG / 封面不是 PNG');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlace = 0;
  let palette = null;
  let trns = null;
  const idat = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const start = offset + 8;
    const end = start + length;
    if (end + 4 > buffer.length) throw new Error('Truncated PNG / PNG 数据不完整');
    const data = buffer.subarray(start, end);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (data[10] !== 0 || data[11] !== 0) {
        throw new Error('Unsupported PNG compression / 不支持的 PNG 压缩');
      }
      interlace = data[12];
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset = end + 4;
  }
  assertDimensions(width, height);
  if (bitDepth !== 8) {
    throw new Error(`Unsupported PNG bit depth / 不支持的 PNG 位深: ${bitDepth}`);
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!channels) throw new Error(`Unsupported PNG color type / 不支持的 PNG 颜色类型: ${colorType}`);
  if (!idat.length) throw new Error('PNG image data is missing / PNG 缺少图像数据');
  if (interlace > 1) throw new Error('Unsupported PNG interlace / 不支持的 PNG 交错');
  const inflated = inflateSync(Buffer.concat(idat));
  const data = interlace === 1
    ? decodeAdam7(inflated, width, height, channels, colorType, palette, trns)
    : toRgba(unfilter(inflated, width, height, channels), width, height, colorType, palette, trns);
  return { width, height, data };
}

function decodeJpeg(buffer) {
  const image = jpeg.decode(buffer, {
    useTArray: true,
    formatAsRGBA: true,
    maxResolutionInMP: 64,
    maxMemoryUsageInMB: 1024,
  });
  assertDimensions(image.width, image.height);
  return { width: image.width, height: image.height, data: image.data };
}

export function decodeCover(buffer) {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return decodePng(bytes);
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) return decodeJpeg(bytes);
  throw new Error('Cover must be png or jpeg / 封面只接受 png、jpg、jpeg');
}

function fitSize(width, height, maxEdge) {
  const edge = Math.max(width, height);
  if (edge <= maxEdge) return { width, height };
  const scale = maxEdge / edge;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function flatten(src, width, height) {
  const dst = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const alpha = src[i * 4 + 3] / 255;
    const offset = i * 4;
    dst[offset] = Math.round(src[offset] * alpha + FLAT_BG * (1 - alpha));
    dst[offset + 1] = Math.round(src[offset + 1] * alpha + FLAT_BG * (1 - alpha));
    dst[offset + 2] = Math.round(src[offset + 2] * alpha + FLAT_BG * (1 - alpha));
    dst[offset + 3] = 255;
  }
  return dst;
}

function resize(src, sw, sh, dw, dh) {
  const dst = new Uint8Array(dw * dh * 4);
  const xStart = new Int32Array(dw);
  const xEnd = new Int32Array(dw);
  for (let x = 0; x < dw; x += 1) {
    const start = Math.floor((x * sw) / dw);
    xStart[x] = start;
    xEnd[x] = Math.min(sw, Math.max(start + 1, Math.floor(((x + 1) * sw) / dw)));
  }
  for (let y = 0; y < dh; y += 1) {
    const y0 = Math.floor((y * sh) / dh);
    const y1 = Math.min(sh, Math.max(y0 + 1, Math.floor(((y + 1) * sh) / dh)));
    for (let x = 0; x < dw; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      const stepY = Math.max(1, Math.floor((y1 - y0) / 4));
      const stepX = Math.max(1, Math.floor((xEnd[x] - xStart[x]) / 4));
      for (let yy = y0; yy < y1; yy += stepY) {
        for (let xx = xStart[x]; xx < xEnd[x]; xx += stepX) {
          const index = (yy * sw + xx) * 4;
          const alpha = src[index + 3];
          r += src[index] * alpha;
          g += src[index + 1] * alpha;
          b += src[index + 2] * alpha;
          a += alpha;
        }
      }
      const offset = (y * dw + x) * 4;
      if (!a) {
        dst[offset] = FLAT_BG;
        dst[offset + 1] = FLAT_BG;
        dst[offset + 2] = FLAT_BG;
      } else {
        dst[offset] = Math.round(r / a);
        dst[offset + 1] = Math.round(g / a);
        dst[offset + 2] = Math.round(b / a);
      }
      dst[offset + 3] = 255;
    }
  }
  return dst;
}

/** 原图兜底：长边压到 320，输出 JPEG。CDN 已返回小 JPEG 时不走这里。 */
export function thumbnailJpeg(buffer, maxEdge = MAX_EDGE) {
  const image = decodeCover(buffer);
  const size = fitSize(image.width, image.height, maxEdge);
  const data = size.width === image.width && size.height === image.height
    ? flatten(image.data, image.width, image.height)
    : resize(image.data, image.width, image.height, size.width, size.height);
  const encoded = jpeg.encode({ data, width: size.width, height: size.height }, JPEG_QUALITY);
  return Buffer.from(encoded.data);
}
