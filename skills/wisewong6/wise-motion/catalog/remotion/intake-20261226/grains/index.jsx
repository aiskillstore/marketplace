// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import React from 'react';
import {SceneSurface} from '../component.jsx';
import {createGrainMotion} from './painter.js';
import {resolveSpec} from './specs.js';

export function WiseGrainMotion({effectId = 'sand-fall-relief', variantId, speed = 1}) {
  const spec = resolveSpec(effectId, variantId);
  return <SceneSurface mount={createGrainMotion} spec={spec} speed={speed} />;
}
