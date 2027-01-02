// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import {mountSurface} from '../stage.js';
import {Snapshot} from './sand.js';
import {Relief} from './optics.js';
import {viewAt} from './view.js';
import {Land} from './land.js';
import {Grid} from './grid.js';
import {acquireTimeline} from './timeline.js';

const width = 1080, height = 1080;
export function createGrainMotion(host, spec) {
  const background = '#f7f7f1';
  return mountSurface(host, {width, height, background, durationMs: spec.durationMs}, (ctx, timeline) => {
    const surface = host.ownerDocument.createElement('canvas');
    surface.width = width;
    surface.height = height;
    const gl = surface.getContext('webgl2', {
      alpha: false, antialias: !spec.grid, depth: true, premultipliedAlpha: false
    });
    if (!gl) throw new Error('颗粒动效需要 WebGL 2。无显卡导出请使用 Remotion 的 --gl=swangle。');
    const dispose = () => {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      surface.width = surface.height = 0;
    };
    try {
      const record = timeline.record;
      const snapshot = new Snapshot();
      const relief = new Relief();
      const Layer = spec.grid ? Grid : Land;
      const layer = new Layer(surface, gl, relief);
      function paint(seconds) {
        const step = Math.min(spec.end, spec.rate * seconds);
        const round = Math.ceil(step);
        if (snapshot.set(record, round) && relief.update(snapshot)) layer.update();
        const camera = viewAt(record, step, width / height);
        layer.render(camera, 1 + step - round, spec.grid ? -1 : spec.water);
        if (gl.isContextLost()) throw new Error('颗粒绘制上下文已中断');
        // 同步取走当前帧，缩略图无需继续持有 WebGL 上下文。
        ctx.drawImage(surface, 0, 0);
      }
      paint.dispose = dispose;
      return paint;
    } catch (error) {
      dispose();
      throw error;
    }
  }, () => acquireTimeline(spec));
}
