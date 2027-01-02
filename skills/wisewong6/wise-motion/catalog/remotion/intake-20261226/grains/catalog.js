// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import {SPECS} from './specs.js';
import {createGrainMotion} from './painter.js';

const factories = globalThis.MotionFactories ||= {};
for (const spec of SPECS) factories[spec.id] = host => createGrainMotion(host, spec);
