import {recordScene} from './scene-canvas-fixture.mjs';
// 推理框架视频使用的画布交给已有的绘图调用记录器，仅验证结构与控制，不生成像素。
export function installInferenceFixture(w, data) {
  const recordCanvas = work => recordScene(w, work);
  const sources = data.effects.flatMap(effect => [effect.source, ...(effect.variants || []).map(variant => variant.source)])
    .filter(source => source?.path === 'catalog/effects/intake-20261203-inference.js');
  for (const factory of new Set(sources.map(source => source.factory))) {
    const original = w.MotionFactories?.[factory];
    if (!original) continue;
    w.MotionFactories[factory] = Object.assign((...args) => {
      const draw = recordCanvas(() => original(...args));
      return Object.assign((...frameArgs) => recordCanvas(() => draw(...frameArgs)), draw);
    }, original);
  }
}
