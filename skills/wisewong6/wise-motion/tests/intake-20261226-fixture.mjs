// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 目录结构回归只验证挂载、绘图调用和回收。像素及真实字形另用浏览器对照原作。
function recordingGL() {
  let lost = false;
  const api = {
    getProgramParameter: (_, param) => param === 'LINK_STATUS',
    getShaderParameter: () => true,
    getExtension: name => name === 'WEBGL_lose_context' ? {loseContext: () => { lost = true; }} : null,
    checkFramebufferStatus: () => 'FRAMEBUFFER_COMPLETE',
    isContextLost: () => lost
  };
  return new Proxy(api, {get(target, key) {
    if (key in target) return target[key];
    if (/^[A-Z_0-9]+$/.test(key)) return key;
    if (key.startsWith('create')) return () => ({});
    return () => {};
  }});
}

export function installIntakeFixture(w, data) {
  // 仅为这批工厂提供画布，不覆盖其他测试的能力探测。离屏画布也使用同一个文档。
  const doc = {
    baseURI: w.document.baseURI,
    fonts: w.document.fonts,
    createElement(tag) {
      const node = w.document.createElement(tag);
      if (tag !== 'canvas') return node;
      Object.defineProperty(node, 'ownerDocument', {value:doc});
      node.dataset.sceneSource = 'original';
      const get = node.getContext.bind(node);
      let gl;
      node.getContext = (kind, options) => {
        if (kind === 'webgl2') return gl ??= recordingGL();
        const ctx = get(kind, options);
        if (ctx && options?.willReadFrequently) {
          // 空的 jsdom 画布没有字形。提供一块确定的墨迹，驱动原采样算法。
          ctx.getImageData = (x, y, width, height) => {
            const out = ctx.createImageData(width, height);
            for (let row=30; row<height-30; row++) {
              for (let col=30; col<width-30; col++) out.data[(row*width+col)*4+3] = 255;
            }
            return out;
          };
        }
        return ctx;
      };
      return node;
    }
  };
  const factories = new Set(data.effects.flatMap(e => [e, ...(e.variants || [])])
    .filter(e => e.source?.path?.startsWith('catalog/effects/intake-20261226-'))
    .map(e => e.source.factory));
  for (const id of factories) {
    const create = w.MotionFactories?.[id];
    if (!create) continue;
    w.MotionFactories[id] = host => create({ownerDocument: doc, appendChild: node => host.appendChild(node)});
  }
}
