// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 场景模块按原样保留，假定浏览器全局存在；目录检查（vm）只登记工厂、不绘制，
// 这里只在缺失时补齐最小全局，浏览器环境不受影响。
if (typeof requestAnimationFrame === 'undefined') globalThis.requestAnimationFrame = () => 0;
if (typeof performance === 'undefined') globalThis.performance = { now: () => 0 };
if (typeof window === 'undefined') globalThis.window = globalThis;
if (typeof document === 'undefined') {
  globalThis.document = {
    currentScript: null, getElementById: () => null,
    createElement: () => ({ getContext: () => null, width: 0, height: 0, attrs: {}, setAttribute(n, v) { this.attrs[n] = v; }, getAttribute(n) { return this.attrs[n]; } }),
    createElementNS: () => ({ setAttribute() {}, append() {}, getTotalLength: () => 0 }),
    body: { append() {} },
    fonts: { add() {}, delete() {}, load: () => Promise.resolve() },
  };
}
