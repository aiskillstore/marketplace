// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 本批无画布（纯 DOM 引擎），目录页的 JSDOM 模拟测试不需要像素隔离；
// 夹具仅按 tests/knowledge-video-fixture.mjs 的约定把工厂创建的画布标记为原始素材，供 helpers 统一接入。
export function installAiCostlyFixture(w, data) {
  function recordCanvas(work) {
    const create = w.document.createElement;
    w.document.createElement = function (tag, ...args) {
      const node = create.call(this, tag, ...args);
      if (String(tag).toLowerCase() === 'canvas') node.dataset.sceneSource = 'original';
      return node;
    };
    try { return work(); }
    finally { w.document.createElement = create; }
  }
  const sources = data.effects.flatMap(effect => [effect.source, ...(effect.variants || []).map(variant => variant.source)])
    .filter(source => source?.path === 'catalog/effects/intake-20261203-ai-costly.js');
  for (const factory of new Set(sources.map(source => source.factory))) {
    const original = w.MotionFactories?.[factory];
    if (!original) continue;
    w.MotionFactories[factory] = Object.assign((...args) => {
      const draw = recordCanvas(() => original(...args));
      return Object.assign((...frameArgs) => recordCanvas(() => draw(...frameArgs)), draw);
    }, original);
  }
}
