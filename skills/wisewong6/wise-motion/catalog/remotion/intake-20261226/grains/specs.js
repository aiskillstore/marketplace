// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 同一份演化可看材质或逐格观察。行水取首次铺满底面为止，不代表达到静止。
export const SPECS = Object.freeze([
  {"id":"sand-fall-relief","variant":"original","water":false,"grid":false,"rate":13,"end":177,"durationMs":13616,"previewMs":9923},
  {"id":"sand-fall-grid","variant":"grid","water":false,"grid":true,"rate":13,"end":177,"durationMs":13616,"previewMs":7308},
  {"id":"water-level-spread","variant":"original","water":true,"grid":false,"rate":52,"end":324,"durationMs":6231,"previewMs":3404},
  {"id":"water-level-grid","variant":"grid","water":true,"grid":true,"rate":52,"end":324,"durationMs":6231,"previewMs":2712}
]);

export function resolveSpec(effectId, variantId) {
  const base = SPECS.find(item => item.id === effectId);
  const chosen = !variantId ? base : SPECS.find(item => item.water === base?.water && item.variant === variantId);
  if (!chosen) throw new Error('未知的颗粒动作或视图 ' + effectId + ' ' + (variantId || ''));
  return chosen;
}
