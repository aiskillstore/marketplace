// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import React from 'react';
import {staticFile} from 'remotion';
import {SceneSurface} from '../component.jsx';
import {SPECS} from './specs.js';
import {createColonyMotion} from './painter.js';

export function WiseColonyMotion({effectId = 'ant-march-traces', speed = 1, assetBaseUrl}) {
  const spec = SPECS.find(item => item.id === effectId);
  if (!spec) throw new Error('未知的蚁群动作 ' + effectId);
  const base = spec.font ? new URL((assetBaseUrl || staticFile('catalog/assets/knowledge-video')).replace(/\/?$/, '/'), document.baseURI).href : undefined;
  return <SceneSurface mount={createColonyMotion} spec={spec} speed={speed} assetBase={base} />;
}
