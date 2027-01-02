// 鸟群视频使用的画布交给已有的绘图调用记录器，仅验证结构与控制，不生成像素。
export function installBoidsFixture(w, data) {
  // 用 Node 原生流解压原始轨迹。jsdom 没有网络或图片解码器，沿用结构测试的图片就绪约定。
  Object.assign(w,{Response,Blob,DecompressionStream});
  function recordCanvas(work) {
    const Image = w.Image;
    w.Image = function() {
      const image = new Image();
      Object.defineProperty(image,'src',{set(url) {
        image.setAttribute('src',url);
        w.queueMicrotask(()=>image.onload?.());
      }});
      return image;
    };
    const create = w.document.createElement;
    w.document.createElement = function (tag, ...args) {
      const node = create.call(this, tag, ...args);
      if (String(tag).toLowerCase() === 'canvas') node.dataset.sceneSource = 'original';
      return node;
    };
    const getContext = w.HTMLCanvasElement.prototype.getContext;
    w.HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      // 主画布由绘制器创建，离屏纹理由上面的 createElement 标记。
      if (type === '2d') this.dataset.sceneSource = 'original';
      return getContext.call(this, type, ...args);
    };
    try { return work(); }
    finally {
      w.Image = Image;
      w.document.createElement = create;
      w.HTMLCanvasElement.prototype.getContext = getContext;
    }
  }
  const sources = data.effects.flatMap(effect => [effect.source, ...(effect.variants || []).map(variant => variant.source)])
    .filter(source => source?.path === 'catalog/effects/intake-20261203-boids.js');
  for (const factory of new Set(sources.map(source => source.factory))) {
    const original = w.MotionFactories?.[factory];
    if (!original) continue;
    w.MotionFactories[factory] = Object.assign((...args) => {
      const draw = recordCanvas(() => original(...args));
      return Object.assign((...frameArgs) => recordCanvas(() => draw(...frameArgs)), draw);
    }, original);
  }
}
