// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import './globals.js';
import { SPECS } from './specs.js';
import { createInferenceMotion } from './painter.js';
const scriptUrl = globalThis.document?.currentScript?.src;
for (const spec of SPECS) {
  (globalThis.MotionFactories ||= {})[spec.factory] = (root, viewport) => {
    const base = new URL(scriptUrl ? '../assets/intake-20261203/inference/' : 'assets/intake-20261203/inference/', scriptUrl || root.ownerDocument.baseURI).href;
    const paint = createInferenceMotion(root, spec, base, viewport);
    const draw = ms => paint(ms / 1000);
    draw.ready = paint.ready;
    draw.destroy = paint.destroy;
    return draw;
  };
}
