// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import {SPECS} from './specs.js';
import {createColonyMotion} from './painter.js';

const url = globalThis.document?.currentScript?.src;
const factories = globalThis.MotionFactories ||= {};
for (const spec of SPECS) {
  factories[spec.id] = host => {
    const base = new URL(url ? '../assets/knowledge-video/' : 'assets/knowledge-video/', url || host.ownerDocument.baseURI);
    return createColonyMotion(host, spec, base);
  };
}
