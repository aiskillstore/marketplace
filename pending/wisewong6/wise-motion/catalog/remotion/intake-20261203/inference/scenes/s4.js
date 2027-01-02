(function () {
  const { c, cl, lerp, seg, ez, rng, T, TW, TAU, circ, rr, ln, glowStroke, halo, node, dash, def, spark } = K;
  const M = (n, name, kind, title, sub, cap, foot = '') => ({ kick: `${n} / ${name}`, kind, title, sub, cap, foot, page: `${n} / 13` });

  /* ── P11-A 三根橡皮筋 · 数学/粒子 ── */
  const V = [[540, 430, '首字延迟', '更短'], [210, 1040, '吞吐', '更多'], [870, 1040, '单次成本', '更低']];
  def('p11a', 9, M('11', '目标', '数学 · 粒子', '在用户能接受的等待时间里', '三根橡皮筋拴着同一个点：拉紧一根，另外两根绷紧', '拉紧一个，【另外两个就绷紧】'), (g, t) => {
    const k = Math.floor(t / 3), u = (t % 3) / 3, pull = ez.io(seg(u, .1, .45)) * (1 - ez.back(seg(u, .7, .95)) * .999);
    const C0 = [540, 840], tgt = V[k];
    const P = [lerp(C0[0], lerp(C0[0], tgt[0], .55), pull), lerp(C0[1], lerp(C0[1], tgt[1], .55), pull)];
    const wob = Math.sin(t * 2.2) * 4; P[0] += wob * (1 - pull); P[1] += Math.cos(t * 1.7) * 3 * (1 - pull);
    g.beginPath(); V.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.save(); dash(g, 3, 9); g.strokeStyle = c('ink', .18); g.lineWidth = 1; g.stroke(); g.restore();
    for (const [i, [x, y, nm, sb]] of V.entries()) {
      const L = Math.hypot(x - P[0], y - P[1]), L0 = Math.hypot(x - C0[0], y - C0[1]), str = cl((L - L0) / 120), me = i === k;
      for (let f = -1; f <= 1; f++) { const nx = -(y - P[1]) / L, ny = (x - P[0]) / L, sp = 5 * (1 - str * .8); g.beginPath(); g.moveTo(P[0] + nx * f * sp, P[1] + ny * f * sp); g.quadraticCurveTo((x + P[0]) / 2 + nx * f * sp * 2 + nx * 18 * (1 - str) * Math.sin(t * 3 + i), (y + P[1]) / 2 + ny * f * sp * 2 + ny * 18 * (1 - str) * Math.sin(t * 3 + i), x, y); if (f === 0) glowStroke(g, me && pull > .1 ? 'gold' : str > .25 ? 'red' : 'ink', 2 - str, .9); else { g.strokeStyle = c(str > .25 ? 'red' : 'ink', .3); g.lineWidth = 1; g.stroke(); } }
      node(g, x, y, me && pull > .1 ? 'gold' : 'ink', 9);
      const below = y > 800, ty = below ? y + 64 : y - 72, al = i === 1 ? 'left' : i === 2 ? 'right' : 'center', tx = i === 1 ? 90 : i === 2 ? 990 : x;
      T(g, nm, tx, ty, 'label', { al, col: me && pull > .1 ? c('gold') : str > .25 ? c('red') : c('ink') });
      T(g, sb, tx, ty + 38, 'body', { al, a: .72 });
    }
    node(g, P[0], P[1], 'ink', 7);
    T(g, '反弹', P[0], P[1] + 46, 'tag', { al: 'center', col: c('gold', seg(u, .72, .8) * (1 - seg(u, .9, 1))) });
  });

  /* ── P11-B 公交发车 · 隐喻场景 ── */
  function bus(g, x, y, n, k) { rr(g, x - 150, y - 44, 300, 88, 16); g.fillStyle = '#050505'; g.fill(); g.strokeStyle = c(k, .9); g.lineWidth = 2; g.stroke(); for (let i = 0; i < 8; i++) { circ(g, x - 112 + i * 32, y, 10); if (i < n) { g.fillStyle = c(k, .9); g.fill(); } else { g.strokeStyle = c('ink', .25); g.lineWidth = 1; g.stroke(); } } halo(g, x + 150, y, 60, k, .25); }
  def('p11b', 10, M('11', '目标', '隐喻场景', '在用户能接受的等待时间里', '少等一会儿，还是坐满再走', '少等一会儿，还是【坐满再走】？'), (g, t) => {
    // 上：来人就发车
    const y1 = 520; T(g, '来人就发车', 90, 380, 'label'); g.save(); dash(g, 14, 14); g.lineDashOffset = -t * 80; ln(g, 90, y1 + 60, 990, y1 + 60, c('ink', .25), 1.5); g.restore();
    for (let j = 0; j < 4; j++) { const u = ((t - j * 2.5) % 10 + 10) % 10; if (u < 2.2) { const d = ez.i2(seg(u, .6, 2.2)); bus(g, lerp(260, 1200, d), y1, 1, 'cyan'); } if (u > 9.4 || u < .6) { const w = u > 9.4 ? u - 9.4 : u + .6; circ(g, 260 + lerp(-200, 0, ez.o3(cl(w / .6))) , y1 - 80, 12); g.fillStyle = c('ink', .8); g.fill(); } }
    // 下：坐满 8 人再发车
    const y2 = 900; T(g, '坐满 8 人再发车', 90, 760, 'label'); g.save(); dash(g, 14, 14); g.lineDashOffset = -t * 40; ln(g, 90, y2 + 60, 990, y2 + 60, c('ink', .25), 1.5); g.restore();
    const arr = i => .4 + i * .95, dep = arr(7) + .4, go = ez.i2(seg(t, dep, dep + 1.6));
    const n = [0, 1, 2, 3, 4, 5, 6, 7].filter(i => t > arr(i) + .3).length;
    bus(g, lerp(360, 1240, go), y2, n, 'gold');
    for (let i = 0; i < 8; i++) {
      const a = arr(i); if (t < a || t > arr(i) + .3 && go > 0) { if (t >= a && n >= 8) continue; }
      if (t < a) continue; const boarded = t > a + .3; if (boarded) continue;
      const x = lerp(-40, 200, ez.o3(seg(t, a, a + .3))); circ(g, x, y2 - 90, 12); g.fillStyle = c('ink', .8); g.fill();
    }
    // 头顶的圈：已经上车的人等了多久
    for (let i = 0; i < n && go === 0; i++) { const w = t - arr(i) - .3, x = 360 - 112 + i * 32; g.beginPath(); g.arc(x, y2 - 70, 12, -Math.PI / 2, -Math.PI / 2 + cl(w / 7.5) * TAU); g.strokeStyle = c('red', .9); g.lineWidth = 2; g.stroke(); }
    if (t > 9.4) { g.fillStyle = `rgba(5,5,5,${seg(t, 9.4, 10)})`; g.fillRect(0, 860, 1080, 140); }
  });

  /* ── P12-A 转盘 · 隐喻场景 ── 概率来自原页：0.62 / 0.18 / 0.09 / 0.04 */
  const WEIGHTS = [['这样', .62], ['可以', .18], ['这段', .09], ['就', .04], ['其他', .07]];
  def('p12a', 10, M('12', '采样', '隐喻场景', '再转换成文字', '下一个词元的候选，按概率转一次', '按概率【转一次】，挑出下一个词元'), (g, t) => {
    const cx = 540, cy = 583, R = 416, ring = 122;
    const target = 0, mid = WEIGHTS[target][1] / 2;
    const spin = ez.o3(seg(t, .15, 5.3)), land = seg(t, 4.8, 5.9);
    const rot = -Math.PI / 2 - mid * TAU - TAU * 2.35 * (1 - spin);
    let a0 = rot;
    for (const [i, [nm, p]] of WEIGHTS.entries()) {
      const a1 = a0 + p * TAU; g.beginPath(); g.arc(cx, cy, R, a0, a1); g.arc(cx, cy, R - ring, a1, a0, true); g.closePath();
      K.fillLight(g, i === target ? 'gold' : 'ink', cx - R, cy - R, cx + R, cy + R, i === target ? .8 + .4 * land : .24 + .08 * (i % 2));
      g.strokeStyle = '#050505'; g.lineWidth = 3; g.stroke();
      const am = (a0 + a1) / 2, dx = Math.cos(am), dy = Math.sin(am);
      const tone = i === target ? '#302817' : c('ink', .92);
      T(g, nm, cx + dx * (R - 36), cy + dy * (R - 36) + 8, p > .1 ? 'label' : 'tag', { al: 'center', col: tone });
      T(g, p.toFixed(2), cx + dx * (R - 86), cy + dy * (R - 86) + 6, 'tag', { al: 'center', col: tone });
      a0 = a1;
    }
    for (let j = 0; j < 40; j++) {
      const a = rot + j / 40 * TAU + t * .5;
      spark(g, cx + Math.cos(a) * (R + 12), cy + Math.sin(a) * (R + 12), 1.6, 'gold', .2 + .6 * (1 - spin));
    }
    circ(g, cx, cy, R); glowStroke(g, 'ink', 1.4, .5); circ(g, cx, cy, R - ring); g.strokeStyle = c('ink', .2); g.lineWidth = 1; g.stroke();
    g.beginPath(); g.moveTo(cx, cy - R - 6); g.lineTo(cx - 16, cy - R - 40); g.lineTo(cx + 16, cy - R - 40); g.closePath(); g.fillStyle = c('gold'); g.fill(); halo(g, cx, cy - R - 20, 60, 'gold', .3);
    T(g, '下一个词元的候选', cx, cy + 9, 'label', { al: 'center', a: .85 });
    const sentence = '好的，这段代码', result = WEIGHTS[target][0];
    const sentenceWidth = TW(g, sentence, 'label'), resultWidth = TW(g, result, 'label');
    const left = cx - (sentenceWidth + resultWidth * land) / 2;
    T(g, sentence, left, 1155, 'label');
    T(g, result, left + sentenceWidth, 1155, 'label', { col: c('gold', land) });
  });

  /* ── P12-B 编号显影 · 精致图示（改：只靠排版，不用方块） ── */
  const OUT = ['可以', '这样', '改', '。'];
  def('p12b', 8, M('12', '采样', '精致图示', '再转换成文字', '编号像老式翻牌器滚动，停下时显影成字', '编号【翻回文字】，才看得懂', '滚动与锁定的数字均为示意，非真实编号'), (g, t) => {
    const cols = [171, 417, 663, 909], top = 97, bot = 532, my = (top + bot) / 2;
    const bubble = { x: 64, y: 863, w: 952, h: 259 }, bw = 104;
    const textX = bubble.x + 67, textY = 1005, prefix = '好的，这段代码', textRole = 'num';
    const prefixWidth = TW(g, prefix, textRole);
    const starts = OUT.map((_, i) => .42 + i * .82);
    // 滚动数字带：clip 里竖向滚动，逐个减速锁定，再显影成字落进气泡
    for (let i = 0; i < 4; i++) {
      const st = starts[i], stop = seg(t, st, st + .75), dev = seg(t, st + 1, st + 1.64);
      const cx = cols[i], pitch = 76;
      g.save(); g.beginPath(); g.rect(cx - bw, top, 2 * bw, bot - top); g.clip();
      const roll = (st + t * (1 - ez.o3(stop))) * 840, base = Math.floor(roll / pitch), off = stop === 1 ? 0 : roll % pitch;
      for (let r = -3; r <= 2; r++) {
        const y = my + 14 + r * pitch + off, mid = r === 0;
        const edge = seg(y, top + 47, top + 75) * (1 - seg(y, bot - 35, bot));
        if (edge <= 0) continue;
        const seed = rng((base - r) * 7 + i * 101);
        const val = String(10000 + Math.floor(seed() * 89999));
        const a = edge * (mid ? .85 : .26) * (1 - Math.abs(r) * .20);
        T(g, val, cx, y, 'title', { al: 'center', col: c(mid && stop === 1 ? 'gold' : 'ink', a) });
      }
      g.restore();
      for (const side of [-1, 1]) {
        const x = cx + side * bw;
        g.beginPath();
        g.moveTo(x - side * 16, my - 36); g.lineTo(x, my - 36);
        g.lineTo(x, my + 33); g.lineTo(x - side * 16, my + 33);
        g.strokeStyle = c('ink', .28); g.lineWidth = 1.4; g.stroke();
      }
      if (stop === 1) halo(g, cx, my, 100, 'gold', .17 * (1 - dev));
      if (dev > 0) {
        const d = ez.io(seg(dev, 0, .8));
        const bx = textX + prefixWidth + OUT.slice(0, i).reduce((w, word) => w + TW(g, word, textRole), 0) + TW(g, OUT[i], textRole) / 2;
        const x = lerp(cx, bx, d), y = lerp(bot + 54, bubble.y - 37, d);
        const inFlight = 1 - seg(dev, .66, .84), arrived = seg(dev, .77, 1);
        g.beginPath(); g.moveTo(cx, bot + 8); g.lineTo(x, y - 33); glowStroke(g, 'gold', 1, .55 * d * inFlight);
        T(g, OUT[i], x, y, textRole, { al: 'center', col: c('gold', inFlight) });
        halo(g, x, y - 10, 54, 'gold', .28 * Math.sin(d * Math.PI) * inFlight);
        T(g, OUT[i], bx, textY, textRole, { al: 'center', col: c('ink', arrived) });
      }
    }
    // 聊天气泡
    rr(g, bubble.x, bubble.y, bubble.w, bubble.h, 26); g.strokeStyle = c('ink', .52); g.lineWidth = 1.8; g.stroke();
    const base = bubble.y + bubble.h;
    g.beginPath(); g.moveTo(133, base); g.lineTo(110, base + 38); g.lineTo(178, base); g.stroke();
    T(g, '回到聊天窗口', bubble.x, bubble.y - 28, 'body', { a: .8 });
    T(g, prefix, textX, textY, textRole);
    const settled = starts.filter(start => t >= start + 1.64).length;
    const receiving = t > starts[settled] + 1.49;
    const caretX = textX + prefixWidth + OUT.slice(0, settled).reduce((w, word) => w + TW(g, word, textRole), 0) + 8;
    if (!receiving && Math.floor(t * 4) % 2 === 0) ln(g, caretX, textY - 33, caretX, textY + 7, c('gold', .9), 2);
  });

  /* ── P13-A A 到 B 的那一束 · 数学/粒子（替换旧「圆环隧道」） ──
     一条发光轨迹从「你的一句话」到「回答」，穿过六站；下面一大束细丝 = 同时在跑的很多请求 */
  const ST = ['整理', '分词', '调度', '预填充', '解码', '采样输出'];
  const OUTRO_LABEL_OFFSETS = [[0, 72], [91, 10], [-105, -16], [105, -16], [-91, 10], [0, 72]];
  const FIL = (() => { const r = rng(13), a = []; for (let i = 0; i < 60; i++) a.push([r() * 2 - 1, r() * TAU, .6 + r() * .8, r()]); return a; })();
  function drawJourney(g, t, x0, width, y0, amplitude, labelOffsets) {
    const px = s => x0 + width * s, py = s => y0 + amplitude * Math.sin(TAU * s * 1.5);
    // 细丝束：每条在主轨迹法向上偏移，中段散开、两端收拢
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const [o, ph, sp, w] of FIL) { g.beginPath(); for (let step = 0; step <= 100; step++) { const s = step / 100, sprd = Math.sin(s * Math.PI) ** .8 * 70; const d = 1e-3, nx = -(py(s + d) - py(s)), ny = px(s + d) - px(s), L = Math.hypot(nx, ny); const off = o * sprd + Math.sin(s * 9 + ph + t * .6 * sp) * 8 * Math.sin(s * Math.PI); g.lineTo(px(s) + nx / L * off, py(s) + ny / L * off); } K.filamentStroke(g, 'ink', .85, .09 + .07 * w);
      for (let m = 0; m < 2; m++) { const q = (t * .09 * sp + w + m * .5) % 1, sprd = Math.sin(q * Math.PI) ** .8 * 70, d = 1e-3, nx = -(py(q + d) - py(q)), ny = px(q + d) - px(q), L = Math.hypot(nx, ny), off = o * sprd + Math.sin(q * 9 + ph + t * .6 * sp) * 8 * Math.sin(q * Math.PI); const big = w > .85; spark(g, px(q) + nx / L * off, py(q) + ny / L * off, big ? 2.6 : 1.3 + w, big ? 'gold' : 'ink', (big ? .9 : .35 + .4 * w) * Math.sin(q * Math.PI) ** .5); } }
    g.restore();
    // 主轨迹
    // 人物在 2.6 秒接手（outroAt），旅程必须在它之前走完六站，否则永远看不到点亮
    const h = ez.io2(seg(t, .2, 2.35)), tail = .22;
    g.beginPath(); for (let step = 0; step <= 200; step++) { const s = step / 200; g.lineTo(px(s), py(s)); } g.strokeStyle = c('ink', .14); g.lineWidth = 1.5; g.stroke();
    for (let j = 0; j < 24; j++) { const s0 = Math.max(0, h - tail * (j + 1) / 24), s1 = Math.max(0, h - tail * j / 24); if (s1 <= s0) continue; g.beginPath(); for (let step = 0, steps = Math.max(1, Math.ceil((s1 - s0) / .004)); step <= steps; step++) { const s = lerp(s0, s1, step / steps); g.lineTo(px(s), py(s)); } glowStroke(g, 'gold', 3, (1 - j / 24) ** 1.5 * (1 - seg(t, 8.2, 8.9))); }
    node(g, px(0), py(0), 'ink', 8); T(g, '你的一句话', px(0), py(0) - 44, 'label', { al: 'left' });
    node(g, px(1), py(1), h >= 1 ? 'gold' : 'ink', 8); T(g, '回答', px(1), py(1) - 44, 'label', { al: 'right', col: h >= 1 ? c('gold') : c('ink') });
    for (let i = 0; i < 6; i++) {
      const s = (i + 1) / 7, x = px(s), y = py(s), pass = h >= s, just = cl(1 - (h - s) / .06) * (pass ? 1 : 0);
      circ(g, x, y, 7); g.fillStyle = '#050505'; g.fill(); g.strokeStyle = c(pass ? 'gold' : 'ink', .8); g.lineWidth = 1.5; g.stroke(); if (pass) spark(g, x, y, 4.5, 'gold', .95);
      if (just > 0) { circ(g, x, y, 10 + 40 * (1 - just)); g.strokeStyle = c('gold', just); g.stroke(); halo(g, x, y, 90, 'gold', .4 * just); }
      const [dx, dy] = labelOffsets?.[i] ?? [0, y > y0 ? 58 : -34];
      T(g, ST[i], x + dx, y + dy, 'label', { al: 'center', col: pass ? c('gold') : c('ink', .72) });
    }
    if (h > 0 && h < 1) K.jewelSpark(g, px(h), py(h), 7.5, 'gold');
  }
  const journeyMeta = M('13', '收束', '数学 · 粒子', '模型与显卡之间，被忽略的那一层', '你的一句话，从发出到回答，穿过六站', '你发出的一句话，背后有着【很复杂的旅程】');
  def('p13a', 9, journeyMeta, (g, t) => drawJourney(g, t, 140, 800, 760, 190));
  def('p13outro', 7, journeyMeta, (g, t) => drawJourney(g, t, 88, 904, 640, 427, OUTRO_LABEL_OFFSETS));

  /* ── P13-B 之间 · 精致图示（整治：只用规范字号，不用圆环） ── */
  const GRID = (() => { const r = rng(31), a = []; for (let q = 0; q < 16; q++) for (let v = 0; v < 5; v++) a.push([q, v, r()]); return a; })();
  const LANE = ['缓存', '调度', '分工'];
  def('p13b', 8, M('13', '收束', '精致图示', '模型与显卡之间，被忽略的那一层', '上面是模型，下面是显卡，中间这层把它们接起来', '推理框架，就是模型与显卡【之间】那一层'), (g, t) => {
    K.orb(g, 540, 440, 135, t, 900);
    T(g, '模型', 720, 430, 'label'); // 显卡：透视芯片阵列
    const gp = (q, v) => { const y = 1040 + v * 26, w = lerp(330, 420, v / 4); return [540 + (q / 15 * 2 - 1) * w, y]; };
    for (const [q, v, w] of GRID) { const [x, y] = gp(q, v), b = .5 + .5 * Math.sin(t * 4 + w * 20); g.fillStyle = c('cyan', .12 + .4 * b * (.4 + .6 * Math.max(0, Math.sin(t * 2 - q * .4)))); g.fillRect(x - 15, y - 6, 30, 12); }
    T(g, '显卡', 90, 1060, 'label'); // 中间的那一层：发光平面 + 三条车道
    const yb = 770; const L = (v) => [lerp(200, 880, 0), yb]; g.beginPath(); g.moveTo(180, yb - 60); g.lineTo(900, yb - 60); g.lineTo(980, yb + 60); g.lineTo(100, yb + 60); g.closePath(); g.fillStyle = c('gold', .05); g.fill(); glowStroke(g, 'gold', 1.6, .8);
    T(g, '推理框架', 90, yb - 92, 'label', { col: c('gold') }); for (let i = 0; i < 3; i++) { const y = yb - 30 + i * 30; ln(g, 170, y, 910, y, c('gold', .14), 1); }
    g.save(); g.globalCompositeOperation = 'lighter';
    // 从模型落到框架、整理成车道、再落到显卡；回答沿反向上去
    for (let k = 0; k < 96; k++) {
      const ph = (t / 4 + k / 96) % 1, lane = k % 3, sx = 540 + Math.sin(k * 2.7) * 70, yL = yb - 30 + lane * 30;
      let x, y, col;
      if (ph < .25) { const d = ez.i2(ph / .25); x = lerp(sx, 220 + (k * 37) % 120, d); y = lerp(560, yL, d); col = c('ink', .7); }
      else if (ph < .75) { const d = (ph - .25) / .5; x = lerp(220 + (k * 37) % 120, 860, d); y = yL; col = c('gold', .95); }
      else { const d = ez.i2((ph - .75) / .25); x = lerp(860, 540 + Math.sin(k * 1.3) * 300, d); y = lerp(yL, 1040, d); col = c('cyan', .9 * (1 - d * .4)); }
      spark(g, x, y, 2, ph < .25 ? 'ink' : ph < .75 ? 'gold' : 'cyan', .9);
    }
    g.restore();
  });
})();
