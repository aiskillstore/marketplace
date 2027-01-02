// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 工厂登记入口（构建打包目标）。不得引用 remotion 包或 index.jsx。
import {SPECS} from './specs.js';
import {createSkillMotion} from './painter.js';
const scriptUrl = globalThis.document?.currentScript?.src;
for (const spec of SPECS) {
  const factory = (root, viewport) => {
    const base = new URL(scriptUrl ? '../assets/intake-20261203/codex6skill/' : 'assets/intake-20261203/codex6skill/', scriptUrl || root.ownerDocument.baseURI).href;
    const paint = createSkillMotion(root, spec, base, viewport);
    const draw = ms => paint(ms / 1000);
    draw.ready = paint.ready;
    draw.destroy = paint.destroy;
    return draw;
  };
  (globalThis.MotionFactories ||= {})[spec.factory] = factory;
}
