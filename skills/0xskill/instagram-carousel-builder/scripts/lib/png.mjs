// Read the size and the pixels of the PNGs the browser hands back (8-bit RGB or RGBA).

import { inflateSync } from "node:zlib";

const CHANNELS = { 2: 3, 6: 4 };

export function pngSize(buffer) {
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function paeth(left, up, upLeft) {
  const estimate = left + up - upLeft;
  const [dLeft, dUp, dUpLeft] = [Math.abs(estimate - left), Math.abs(estimate - up), Math.abs(estimate - upLeft)];
  if (dLeft <= dUp && dLeft <= dUpLeft) return left;
  return dUp <= dUpLeft ? up : upLeft;
}

/** The PNG row filters: what each byte was predicted from. */
function predict(filter, left, up, upLeft) {
  if (filter === 1) return left;
  if (filter === 2) return up;
  if (filter === 3) return (left + up) >> 1;
  return filter === 4 ? paeth(left, up, upLeft) : 0;
}

/** Returns { width, height, channels, data } with `channels` bytes per pixel. */
export function decodePng(buffer) {
  const { width, height } = pngSize(buffer);
  const channels = CHANNELS[buffer[25]];
  if (buffer[24] !== 8 || !channels || buffer[28] !== 0) throw new Error("unexpected PNG format from the browser");
  const parts = [];
  for (let at = 8; at < buffer.length; ) {
    const length = buffer.readUInt32BE(at);
    if (buffer.toString("latin1", at + 4, at + 8) === "IDAT") parts.push(buffer.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const data = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const source = y * (stride + 1) + 1;
    const row = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? data[row + x - channels] : 0;
      const up = y > 0 ? data[row + x - stride] : 0;
      const upLeft = x >= channels && y > 0 ? data[row + x - stride - channels] : 0;
      data[row + x] = raw[source + x] + predict(filter, left, up, upLeft);
    }
  }
  return { width, height, channels, data };
}
