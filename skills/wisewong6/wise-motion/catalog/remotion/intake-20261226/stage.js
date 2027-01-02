// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 画面在原片的设计尺寸上求值，外层布局只做等比缩放。
export function mountSurface(host, {width, height, background, durationMs}, create, acquire) {
  const canvas = host.ownerDocument.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain;background:' + background;
  const ctx = canvas.getContext('2d', {alpha: false});
  if (!ctx) throw new Error('需要 Canvas 2D 支持');
  const resource = acquire?.();
  host.appendChild(canvas);
  let stopped = false, painter, pending, last;
  function draw(ms) {
    if (stopped) return;
    const time = Math.max(0, Math.min(durationMs, Number(ms) || 0));
    if (!painter) { pending = time; return; }
    if (time === last) return;
    ctx.save();
    try {
      ctx.beginPath();
      painter(time / 1000);
      last = time;
    } finally {
      ctx.restore();
    }
  }
  draw.ready = Promise.resolve(resource?.ready).then(() => {
    if (stopped) return;
    painter = create(ctx, resource);
    if (pending !== undefined) draw(pending);
  }).catch(error => {
    if (stopped) return;
    draw.destroy();
    throw error;
  });
  draw.destroy = (preserve = false) => {
    if (stopped) return;
    stopped = true;
    resource?.release();
    painter?.dispose?.();
    painter = null;
    if (!preserve) {
      canvas.remove();
      canvas.width = canvas.height = 0;
    }
  };
  return draw;
}
