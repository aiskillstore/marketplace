(function () {
  const { c, cl, lerp, seg, ez, rng, T, TW, TAU, circ, rr, ln, glowStroke, halo, node, dash, def, spark } = K;
  const M = (n, name, kind, title, sub, cap, foot = '') => ({ kick: `${n} / ${name}`, kind, title, sub, cap, foot, page: `${n} / 13` });
  // 粒子球（延续 P01 的模型语言）

  function orb(g, x, y, R, t) {
    // 所有模型球沿用开场的细密球壳、内部节点与深度亮度。
    modelOrb(g, x, y, R, t, 'ink');
  }
  K.orb = orb;

  /* ── P01-A 后厨出餐 · 隐喻场景 ── */
  def('p01a', 8, M('01', '定义', '隐喻场景', '同一位厨师，出菜靠调度', '手艺定上限，灶火给火力，派单决定快慢', '手艺定上限，【调度】定快慢和成本'), (g, t) => {
    const bx = [390, 540, 690, 840], by = 900, P = 8;
    T(g, '出餐调度 · 推理框架', 90, 318, 'tag', { col: c('gold') });
    T(g, '决定先做哪单、放哪口锅', 990, 318, 'note', { al: 'right', a: .62 });
    g.beginPath(); g.moveTo(90, 348); g.lineTo(990, 348); glowStroke(g, 'gold', 1.6, .8);
    // 厨师（几何线条人形）
    const cx = 185, cy = 560, act = Math.floor((t % P) / 2), sw = ez.io(cl((t % 2) / .7));
    const hx = lerp(bx[(act + 3) % 4], bx[act], sw);
    g.save(); g.strokeStyle = c('ink', .92); g.lineWidth = 2.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - 40, cy - 70); g.lineTo(cx - 40, cy - 104); g.arc(cx - 20, cy - 114, 24, Math.PI * .9, Math.PI * 1.75); g.arc(cx + 6, cy - 126, 26, Math.PI * 1.1, Math.PI * 1.9); g.arc(cx + 26, cy - 110, 22, Math.PI * 1.3, Math.PI * .15); g.lineTo(cx + 40, cy - 70); g.closePath(); g.stroke();
    circ(g, cx, cy - 30, 34); g.stroke();
    g.beginPath(); g.moveTo(cx - 86, cy + 100); g.quadraticCurveTo(cx - 80, cy + 26, cx, cy + 22); g.quadraticCurveTo(cx + 80, cy + 26, cx + 86, cy + 100); g.stroke();
    const ax = Math.min(cx + 150, lerp(cx + 60, hx, .4)), ay = lerp(cy + 50, by - 90, .5);
    g.beginPath(); g.moveTo(cx + 60, cy + 50); g.quadraticCurveTo(ax + 10, ay - 60, ax, ay); g.stroke(); g.restore();
    node(g, ax, ay, 'ink', 6, false);
    T(g, '手艺 · 模型', 90, 726, 'label'); T(g, '决定菜能做多好', 90, 764, 'body');
    for (let i = 0; i < 4; i++) {
      let u = ((t - i * 2) % P + P) % P; if (u > 6) u -= P;
      const cook = u >= .5 && u < 4.5, heat = cook ? 1 : .3;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 18; k++) { const a = k / 18 * TAU + t * .5, fl = .55 + .45 * Math.sin(t * 9 + k * 1.7 + i); const r1 = 72, r2 = 72 + (8 + 12 * fl) * heat; ln(g, bx[i] + Math.cos(a) * r1, by + Math.sin(a) * r1, bx[i] + Math.cos(a) * r2, by + Math.sin(a) * r2, c('gold', .25 + .55 * heat * fl), 2); }
      g.restore();
      circ(g, bx[i], by, 60); g.strokeStyle = c('ink', .45); g.lineWidth = 1.8; g.stroke();
      if (cook) { const p = seg(u, .5, 4.5); g.beginPath(); g.arc(bx[i], by, 46, -Math.PI / 2, -Math.PI / 2 + p * TAU); glowStroke(g, 'gold', 3); halo(g, bx[i], by, 120, 'gold', .12); }
      if (u < .5) {
        let x, y, a = 1, s = 1;
        if (u < 0) { x = lerp(60, bx[i], ez.o3(seg(u, -2, 0))); y = 400; a = cl((x - 60) / 120); } else { const d = ez.i2(seg(u, 0, .5)); x = bx[i]; y = lerp(400, by, d); s = 1 - .6 * d; a = 1 - d; }
        g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(s, s); ln(g, 0, -52, 0, -36, c('gold', .8), 1.5);
        rr(g, -28, -36, 56, 72, 4); g.fillStyle = c('ink', .92); g.fill();
        for (let k = 0; k < 3; k++) ln(g, -16, -16 + k * 14, 16 - k * 7, -16 + k * 14, 'rgba(5,5,5,.55)', 2.5); g.restore();
      }
      if (u >= 4.5 && u < 5.7) {
        const d = ez.io(seg(u, 4.5, 5.7)), x = lerp(bx[i], 1060, d), y = lerp(by, 1060, ez.o3(seg(u, 4.5, 5)));
        g.save(); g.globalAlpha = 1 - seg(u, 5.4, 5.7); g.beginPath(); g.ellipse(x, y, 44, 15, 0, 0, TAU); g.strokeStyle = c('ink', .9); g.lineWidth = 2; g.stroke();
        g.beginPath(); g.ellipse(x, y - 8, 20, 10, 0, Math.PI, TAU); g.fillStyle = c('gold'); g.fill(); g.restore();
      }
    }
    T(g, '灶火 · 显卡', 90, 1010, 'label'); T(g, '提供火力（算力）', 90, 1048, 'body');
    ln(g, 300, 1090, 990, 1090, c('ink', .2), 1.5); T(g, '出菜口', 990, 1130, 'note', { al: 'right', a: .62 });
  });

  /* ── P01-B 对照实验 · 数学/粒子 ── */
  // 两边使用同一段回答；三行是可视窗口，回答在镜头结束前持续生成。
  const OPENING_LINES = [
    '好的，这段代码可以这样改', '先把重复的逻辑提取出来', '再给输入加上边界检查',
    '空值就返回默认结果', '正常数据继续向后处理', '缓存已经计算过的结果',
    '避免每次从头重复计算', '多个请求可以一起执行', '完成一个就接着处理下一个',
    '错误单独记录并返回提示', '最后补上几个边界用例', '这样代码会更清晰',
    '调用时也更容易维护', '下面继续展开实现细节', '先定义统一的输入格式',
    '再把各个步骤依次连接', '每一步都保留必要结果', '输出完成后继续下一段',
  ];
  function openingStream(g, C, t) {
    const elapsed = Math.max(0, t - .12), rowH = 52, x = C.x - 180;
    let row = 0, start = 0;
    while (elapsed >= start + OPENING_LINES[row % OPENING_LINES.length].length / C.cps + .06) {
      start += OPENING_LINES[row % OPENING_LINES.length].length / C.cps + .06;
      row++;
    }
    // 新内容向下续写，窗口随光标下移；旧内容平滑向上退出，避免整屏清空。
    const scroll = row < 3 ? 0 : row - 3 + ez.io(seg(elapsed, start, start + .18));
    for (let k = 0; k < 3; k++) ln(g, x, 782 + k * rowH, C.x + 180, 782 + k * rowH, c('ink', .1), 1);
    g.save(); g.beginPath(); g.rect(x - 2, 740, 366, 150); g.clip();
    for (let i = Math.floor(scroll); i <= row; i++) {
      const line = OPENING_LINES[i % OPENING_LINES.length], active = i === row;
      const count = active ? Math.min(line.length, Math.floor((elapsed - start) * C.cps)) : line.length;
      const text = line.slice(0, count), y = 770 + (i - scroll) * rowH;
      const fade = cl((y - 739) / 25);
      T(g, text, x, y, 'body', { a: (active ? .98 : .75) * fade });
      if (active && t >= .12) {
        const cursorX = x + TW(g, text, 'body') + 3;
        ln(g, cursorX, y - 20, cursorX, y + 4, c('gold', (.7 + .3 * Math.sin(t * 14) ** 2) * fade), 2);
      } else if (!active) {
        g.save(); g.globalAlpha *= fade; node(g, C.x + 172, y - 8, 'gold', 3, false); g.restore();
      }
    }
    g.restore();
  }
  function coinFilaments(g, x, y, age, index, faceUp) {
    const faceY = y - 2, edgeY = y + 2, radiusX = 51.4, radiusY = 10.5;
    g.beginPath(); g.moveTo(x - radiusX, faceY);
    g.ellipse(x, faceY, radiusX, radiusY, 0, Math.PI, 0, true);
    g.lineTo(x + radiusX, edgeY);
    g.ellipse(x, edgeY, radiusX, radiusY, 0, 0, Math.PI);
    g.closePath(); g.fillStyle = '#191208'; g.fill();
    g.beginPath(); g.ellipse(x, faceY, radiusX, radiusY, 0, 0, TAU);
    const face = g.createLinearGradient(x - 36, faceY - 9, x + 32, faceY + 8);
    face.addColorStop(0, '#251b0c'); face.addColorStop(.51, '#0e0c09'); face.addColorStop(.85, '#352715'); face.addColorStop(1, '#1c1409');
    g.fillStyle = face; g.fill();
    for (let fiber = 0; fiber < 7; fiber++) {
      g.beginPath();
      for (let step = 0; step <= 64; step++) {
        const a = step * TAU / 64;
        const rx = radiusX - fiber * 1.17;
        const ry = radiusY - fiber * .87 + .54 * Math.sin(a * 3 + fiber * .92 + index * .36);
        const px = x + rx * Math.cos(a), py = faceY + ry * Math.sin(a);
        if (step) g.lineTo(px, py); else g.moveTo(px, py);
      }
      g.closePath();
      K.filamentStroke(g, 'gold', fiber === 0 ? 1.06 : .73, fiber === 0 ? .89 : .33 + .16 * Math.sin(fiber * 1.1) ** 2);
    }
    g.beginPath(); g.ellipse(x, edgeY, radiusX, radiusY, 0, .08, Math.PI - .08);
    K.filamentStroke(g, 'gold', .93, .73);
    for (let tick = 1; tick < 19; tick++) {
      const a = tick * Math.PI / 19;
      const px = x + radiusX * Math.cos(a), py = faceY + radiusY * Math.sin(a);
      ln(g, px, py + .65, px, py + 3.2, c('gold', .15 + .17 * Math.sin(a * 1.4) ** 2), .65);
    }
    if (faceUp) {
      const a = .45 + .43 * Math.sin(age * 2.9 + index * .71);
      K.jewelSpark(g, x + radiusX * Math.cos(a), faceY + radiusY * Math.sin(a), 1.28, 'gold', .65);
    }
  }
  const OPENING_SCALE = 1.13, OPENING_SOURCE_Y = 732, OPENING_CENTER_Y = 640;
  def('p01b', 7, M('01', '定义', '数学 · 粒子', '模型一样，框架不同', '只换框架：看出字速度和花费怎么变', '模型一样聪明，【快慢和花费】看框架', '示意 · 非实测'), (g, t) => {
    g.save();
    g.translate(540, OPENING_CENTER_Y); g.scale(OPENING_SCALE, OPENING_SCALE); g.translate(-540, -OPENING_SOURCE_Y);
    T(g, '同一个模型', 540, 318, 'tag', { al: 'center' });
    g.save(); g.strokeStyle = c('ink', .35); g.lineWidth = 1.5; g.beginPath(); g.moveTo(300, 348); g.lineTo(300, 334); g.lineTo(780, 334); g.lineTo(780, 348); g.stroke(); g.restore();
    const cols = [{ x: 300, nm: '框架 A', cps: 2.7, coinEvery: .42, k: 'ink' }, { x: 780, nm: '框架 B', cps: 28, coinEvery: 2.8, k: 'gold' }];
    for (const C of cols) {
      modelOrb(g, C.x, 500, 120, t, C.k);
      T(g, C.nm, C.x, 690, 'label', { al: 'center', col: C.k === 'gold' ? c('gold') : c('ink') });
      // 出字的细流：从球底流向文字
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 14; k++) { const ph = (t * (C.k === 'gold' ? 2.8 : .55) + k / 14) % 1; const y = lerp(625, 715, ph); spark(g, C.x + Math.sin(k * 3.1) * 6, y, 2, C.k, .9 * Math.sin(ph * Math.PI)); }
      g.restore();
      openingStream(g, C, t);
      T(g, '累计花费', C.x, 960, 'note', { al: 'center', a: .62 });
      // 累计花费与本镜头时间绑定：A 一直加高，B 只缓慢增加；拖动、重播可复现。
      const costTime = cl(t - .18, 0, 6.82);
      const upperCoin = Math.floor(costTime / C.coinEvery);
      for (let k = 0; k <= upperCoin && t >= .18; k++) {
        const age = costTime - k * C.coinEvery, d = ez.o3(seg(age, 0, .2));
        const y = 1140 - k * 9 - (1 - d) * 25;
        g.save(); g.globalAlpha *= seg(age, 0, .08);
        coinFilaments(g, C.x, y, age, k, k === upperCoin);
        g.restore();
        if (age < .3) { g.save(); g.globalAlpha *= (1 - seg(age, .08, .3)); halo(g, C.x, y, 70, 'gold', .14); g.restore(); }
      }
      ln(g, C.x - 90, 1158, C.x + 90, 1158, c('ink', .25), 1.5);
    }
    g.restore();
  });

  /* ── P01-C 模型内核 / 推理框架：承接对照，按两句配音揭示 ── */
  // 细密球壳与内部体积分别布点；避免放大旧球后只剩稀疏光斑和网格。
  const MODEL_CLOUD = (() => {
    const r = rng(81), points = [];
    for (let i = 0; i < 6600; i++) {
      const y = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - y * y);
      const radius = i < 4200 ? .96 + .04 * r() : Math.cbrt(r()) * .96;
      points.push([Math.cos(a) * q * radius, y * radius, Math.sin(a) * q * radius, r()]);
    }
    return points;
  })();
  const CORE_NODES = MODEL_CLOUD.slice(4500, 4650), CORE_EDGES = [];
  for (let i = 0; i < CORE_NODES.length; i++) {
    const nearby = CORE_NODES.map((p, j) => ({ j, d: Math.hypot(...p.slice(0, 3).map((v, k) => v - CORE_NODES[i][k])) }))
      .filter(p => p.j > i && p.d < .68).sort((a, b) => a.d - b.d).slice(0, 3);
    for (const p of nearby) CORE_EDGES.push([i, p.j]);
  }
  function modelCore(g, cy, radius, phase, tone = 'ink', accents = false) {
    const co = Math.cos(phase * .45), si = Math.sin(phase * .45);
    const project = ([x, y, z, w]) => [540 + (x * co + z * si) * radius, cy + y * radius, (-x * si + z * co + 1) / 2, w];
    const points = MODEL_CLOUD.map(project), nodes = CORE_NODES.map(project);
    halo(g, 540, cy, radius * 1.3, tone, .08);
    for (const [a, b] of CORE_EDGES) {
      const A = nodes[a], B = nodes[b];
      ln(g, A[0], A[1], B[0], B[1], c(tone, .025 + .1 * Math.min(A[2], B[2])), .55);
    }
    // 按深度分八批绘制微粒，保留锐利亮芯；仅少量主节点带柔光。
    for (let layer = 0; layer < 8; layer++) {
      g.beginPath();
      for (const [x, y, depth, w] of points) if (Math.min(7, Math.floor(depth * 8)) === layer) {
        const r = .6 + .8 * w ** 3 + .35 * depth;
        g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU);
      }
      g.fillStyle = c(tone === 'gold' && layer >= 3 ? 'hi' : tone, .38 + .085 * layer); g.fill();
    }
    for (let i = 0; i < 4200; i += 7) {
      const [x, y, depth] = points[i], rim = 1 - Math.abs(depth * 2 - 1);
      K.referenceSpark(g, x, y, 1.1, tone, .18 + .3 * rim);
    }
    for (let i = 0; i < points.length; i += 13) {
      const [x, y, depth, w] = points[i], twinkle = .8 + .2 * Math.sin(phase * 2 + i) ** 2;
      const color = accents && i % (tone === 'gold' ? 4 : 17) === 0 ? (tone === 'gold' ? 'ink' : 'gold') : tone;
      K.referenceSpark(g, x, y, 1.1 + 3.6 * w * depth, color, (.4 + .6 * depth) * twinkle);
      if (tone === 'gold') K.referenceSpark(g, x, y, .55 + 1.1 * w * depth, 'ink', (.6 + .4 * depth) * twinkle);
      if (w > .87 && depth > .5) {
        ln(g, x - 3, y, x + 3, y, c(color, .35), .65); ln(g, x, y - 3, x, y + 3, c(color, .35), .65);
      }
    }
    for (const [i, [x, y, depth, w]] of nodes.entries()) {
      const color = accents && i % (tone === 'gold' ? 4 : 17) === 0 ? (tone === 'gold' ? 'ink' : 'gold') : (tone === 'gold' ? 'hi' : tone);
      K.referenceSpark(g, x, y, 1.6 + 3.4 * w ** 2, color, .45 + .55 * depth);
      if (tone === 'gold') K.referenceSpark(g, x, y, .6 + 1.2 * w ** 2, 'ink', .6 + .4 * depth);
    }
  }
  // 双球共用几何与亮度：左银白中点缀金色，右暖金中保留白色亮芯。
  function modelOrb(g, x, y, radius, phase, tone = 'ink') {
    g.save(); g.translate(x, y); g.scale(radius / 245, radius / 245); g.translate(-540, -600);
    modelCore(g, 600, 245, phase, tone, true); g.restore();
  }
  // 四层职责直接复用 7 秒银白球体，尺寸缩放时粒子与柔光一并缩放。
  K.modelCloud = function (g, x, y, radius, phase) {
    g.save(); g.translate(x, y); g.scale(radius / 245, radius / 245); g.translate(-540, -600);
    modelCore(g, 600, 245, phase); g.restore();
  };
  const RUN_Y = [955, 1013, 1071], RUN_ENTRY = 1013;
  const RUN_LANES = RUN_Y.map(y => {
    const path = [[65, RUN_ENTRY], [185, RUN_ENTRY]];
    const curve = (A, B, C, D) => {
      for (let i = 1; i <= 48; i++) {
        const u = i / 48, v = 1 - u;
        path.push(A.map((a, k) => v ** 3 * a + 3 * v * v * u * B[k] + 3 * v * u * u * C[k] + u ** 3 * D[k]));
      }
    };
    curve([185, RUN_ENTRY], [250, RUN_ENTRY], [240, y], [315, y]);
    path.push([770, y]); curve([770, y], [845, y], [840, RUN_ENTRY], [900, RUN_ENTRY]);
    path.push([1015, RUN_ENTRY]); return path;
  });
  const RUN_LENGTHS = RUN_LANES.map(path => path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1])));
  const RUN_TOTALS = RUN_LENGTHS.map(lengths => lengths.reduce((a, b) => a + b, 0));
  const RUN_FIBERS = RUN_LANES.map(path => path.slice(1, -1).flatMap(([x, y], i, points) => {
    if (i === 0) return [[x, y]];
    const [px, py] = points[i - 1];
    const steps = Math.ceil(Math.hypot(x - px, y - py) / 10);
    return Array.from({length: steps}, (_, step) => [lerp(px, x, (step + 1) / steps), lerp(py, y, (step + 1) / steps)]);
  }));
  function lanePoint(i, u) {
    const path = RUN_LANES[i], lengths = RUN_LENGTHS[i];
    let d = cl(u) * RUN_TOTALS[i];
    for (let j = 0; j < lengths.length; j++) {
      if (d <= lengths[j] || j === lengths.length - 1) return path[j].map((v, k) => lerp(v, path[j + 1][k], d / lengths[j]));
      d -= lengths[j];
    }
  }
  function laneFilaments(g, t, lane) {
    for (let f = -4; f <= 4; f++) {
      g.beginPath();
      RUN_FIBERS[lane].forEach(([x, y], i) => {
        const s = (x - 185) / (900 - 185), taper = Math.max(0, Math.sin(Math.PI * s));
        const offset = taper * (f * 1.72 + 1.12 * Math.sin(s * 13 + f * .84 + lane + t * 1.12));
        if (i) g.lineTo(x, y + offset); else g.moveTo(x, y + offset);
      });
      K.filamentStroke(g, 'gold', f === 0 ? 1.18 : .8, f === 0 ? .72 : .26 + .09 * Math.cos(f * .85));
    }
  }
  def('p01c', 4.297, M('01', '定义', '模型与运行', '另一个核心是推理框架', '', '另一个核心是【推理框架】', '结构示意'), (g, t) => {
    const previousTime = 4.95 / 9.247 / .95 * 7;
    const merge = ez.io(seg(t, .04, .72)), modelIn = seg(t, .08, .36);
    // 从上镜的实际位置接住两颗球。底座进场前先展示居中的单球，再为底座让位。
    if (t < .36) {
      g.save(); g.globalAlpha *= 1 - modelIn;
      K.SC.p01b.draw(g, previousTime); g.restore();
    }
    const makeRoom = ez.io2(seg(t, 1.46, 2.55));
    const phase = previousTime + t * .48;
    const radius = lerp(120 * OPENING_SCALE, lerp(244, 224, makeRoom), merge);
    const cy = lerp(OPENING_CENTER_Y + (500 - OPENING_SOURCE_Y) * OPENING_SCALE, lerp(678, 494, makeRoom), merge);
    const detail = seg(t, .4, 1.02);
    g.save(); g.globalAlpha *= modelIn;
    if (detail < 1) {
      g.save(); g.globalAlpha *= 1 - detail;
      for (const side of [-1, 1]) {
        g.save(); g.globalAlpha *= 1 - .5 * merge;
        modelOrb(g, 540 + side * 240 * OPENING_SCALE * (1 - merge), cy, radius, phase, side < 0 ? 'ink' : 'gold'); g.restore();
      }
      g.restore();
    }
    if (detail > 0) { g.save(); g.globalAlpha *= detail; modelCore(g, cy, radius, phase); g.restore(); }
    g.save(); g.translate(540, cy - radius - 91); g.scale(1.18, 1.18);
    T(g, '模型', 0, 0, 'title', { al: 'center', alpha: seg(t, .22, .62) });
    T(g, '参数与权重', 0, 43, 'label', { al: 'center', a: .82, alpha: seg(t, .34, .74) });
    g.restore();
    g.restore();

    // 旧动画 6.775s 对应口播 7.58s；框架在该词句处展开并接通。
    const reveal = ez.o3(seg(t, 1.64, 2.5)), running = seg(t, 1.92, 2.58);
    const frameAlpha = .12 * seg(t, 1.15, 1.6) + .88 * reveal;
    const frameY = lerp(RUN_ENTRY + 4, RUN_ENTRY - 120, makeRoom);
    const frameScaleX = .96 * lerp(.84, 1, reveal), frameScaleY = lerp(.72, 1, reveal);
    g.save(); g.globalAlpha *= frameAlpha;
    g.translate(540, frameY); g.scale(frameScaleX, frameScaleY); g.translate(-540, -RUN_ENTRY);
    g.save(); g.translate(540, RUN_ENTRY); g.scale(1, .28); halo(g, 0, 0, 450, 'gold', .14); g.restore();
    const plate = [[248, 915], [832, 915], [944, 1115], [136, 1115]];
    g.beginPath(); plate.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
    const floor = g.createLinearGradient(0, 915, 0, 1115); floor.addColorStop(0, c('gold', .012)); floor.addColorStop(1, c('gold', .055));
    g.fillStyle = floor; g.fill(); glowStroke(g, 'gold', 1.1, .7);
    for (let i = 1; i < 8; i++) ln(g, lerp(248, 832, i / 8), 915, lerp(136, 944, i / 8), 1115, c('gold', .045), .7);
    for (let i = 1; i < 4; i++) ln(g, lerp(248, 136, i / 4), lerp(915, 1115, i / 4), lerp(832, 944, i / 4), lerp(915, 1115, i / 4), c('gold', .04), .7);
    ln(g, 136, 1122, 944, 1122, c('gold', .5), 1);
    ln(g, 136, 1115, 136, 1122, c('gold', .5), 1); ln(g, 944, 1115, 944, 1122, c('gold', .5), 1);
    for (let lane = 0; lane < 3; lane++) {
      const y = RUN_Y[lane];
      laneFilaments(g, t, lane);
      for (let k = 0; k < 35; k++) {
        const [x, yy] = lanePoint(lane, ((t - 1.92) * .38 + k / 35 + lane * .07 + 10) % 1);
        if (x >= 185 && x <= 900) K.jewelSpark(g, x, yy, k % 7 ? .58 : 1.25, 'gold', running * (k % 7 ? .47 : .90));
        const dx = 270 + ((t * 25 + k * 63 + lane * 91) % 540), dy = y - 8 - 13 * Math.sin(k * 1.8 + lane) ** 2;
        spark(g, dx, dy, .65, 'gold', running * (.2 + .35 * Math.sin(k + t) ** 2));
      }
      // 顶面、侧面与亮边分别着色，让模块有体积而非空心线框。
      const pulse = .55 + .45 * Math.sin(t * 5 - lane * .8) ** 2;
      g.beginPath(); g.moveTo(494, y - 11); g.lineTo(572, y - 11); g.lineTo(584, y - 25); g.lineTo(506, y - 25); g.closePath();
      K.fillLight(g,'gold',494,y-25,584,y-8,.70); glowStroke(g, 'gold', 1.2, 1);
      g.beginPath(); g.moveTo(494, y - 11); g.lineTo(572, y - 11); g.lineTo(572, y + 5); g.lineTo(494, y + 5); g.closePath();
      g.fillStyle = K.lightColor('gold', .32, 'body'); g.fill(); g.strokeStyle = c('gold', .85); g.lineWidth = 1; g.stroke();
      g.beginPath(); g.moveTo(572, y - 11); g.lineTo(584, y - 25); g.lineTo(584, y - 9); g.lineTo(572, y + 5); g.closePath();
      g.fillStyle = c('gold', .18); g.fill(); g.stroke();
      ln(g, 506, y - 25, 584, y - 25, c('hi', .95), 1.4);
      halo(g, 539, y - 12, 75, 'gold', .13 * pulse * running);
    }
    for (let k = 0; k < 4; k++) {
      const u = ((t * 21 + k * 27) % 110) / 110, x = 65 + u * 110, size = lerp(22, 8, u), y = RUN_ENTRY - size / 2;
      rr(g, x - size / 2, RUN_ENTRY - size / 2, size, size, 1);
      K.fillLight(g,'gold',x-size/2,y,x+size/2,y+size,.82); glowStroke(g, 'gold', 1.1, .95);
      g.beginPath(); g.moveTo(x - size / 2, y); g.lineTo(x - size / 2 + 3, y - 3); g.lineTo(x + size / 2 + 3, y - 3); g.lineTo(x + size / 2 + 3, y + size - 3); g.lineTo(x + size / 2, y + size); g.lineTo(x + size / 2, y); g.closePath();
      g.fillStyle = c('gold', .3); g.fill(); g.strokeStyle = c('hi', .8); g.lineWidth = .8; g.stroke();
    }
    for (let k = 0; k < 12; k++) {
      const x = 910 + ((t * 42 + k * 11) % 130), y = RUN_ENTRY + Math.sin(k * 2.4 + t) * 2;
      spark(g, x, y, 1 + 1.5 * (k % 4) / 3, 'gold', running * (.6 + .4 * (k % 3) / 2));
    }
    K.jewelSpark(g, 185, RUN_ENTRY, 2.1, 'gold', running); K.jewelSpark(g, 900, RUN_ENTRY, 2.1, 'gold', running);
    g.restore();
    // 模型与执行轨道间的连线占据纵向间隔，光点沿同一条线落到轨道。
    for (let i = 0; i < 3; i++) {
      const x = 540 + (i - 1) * 155 * frameScaleX;
      const y0 = cy + Math.sqrt(Math.max(0, radius ** 2 - (x - 540) ** 2));
      const y1 = frameY + (RUN_Y[i] - RUN_ENTRY) * frameScaleY;
      const head = lerp(y0, y1, ez.o3(seg(t, 1.68 + i * .08, 2.3 + i * .08)));
      for (let f = -2; f <= 2; f++) {
        g.beginPath(); g.moveTo(x, y0);
        g.bezierCurveTo(x + f * 1.85, lerp(y0, head, .3), x + f * 1.85, lerp(y0, head, .7), x, head);
        K.filamentStroke(g, 'gold', f === 0 ? 1.1 : .72, frameAlpha * (f === 0 ? .74 : .27));
      }
      if (running > 0) { const ph = ((t - 1.92) * .95 + i * .24 + 10) % 1; K.jewelSpark(g, x, lerp(y0, y1, ph), 1.8, 'gold', running * Math.sin(ph * Math.PI)); }
      K.jewelSpark(g, x, head, 2.2, 'gold', frameAlpha);
    }
    g.save(); g.translate(540, frameY + 197 * frameScaleY); g.scale(1.18, 1.18);
    T(g, '推理框架', 0, 0, 'title', { al: 'center', col: c('hi'), alpha: seg(t, 1.825, 2.15) });
    T(g, '排请求 · 管显存 · 跑计算', 0, 43, 'label', { al: 'center', col: c('gold', .88), alpha: seg(t, 1.98, 2.35) });
    g.restore();
  });

  /* ── P02-A 楼宇剖面 · 隐喻场景 ── */
  const NET = (() => { const r = rng(21), n = []; for (let i = 0; i < 22; i++) n.push([130 + r() * 680, 575 + r() * 80]); const e = []; for (let i = 0; i < 22; i++) for (let j = i + 1; j < 22; j++) if (Math.hypot(n[i][0] - n[j][0], n[i][1] - n[j][1]) < 150) e.push([i, j]); return { n, e }; })();
  def('p02a', 8, M('02', '四层', '隐喻场景', '四层，各管一件事', '一次请求坐电梯穿过整栋楼', '推理框架，在【模型和显卡之间】'), (g, t) => {
    const F = [{ y: 300, nm: '工程层', sub: '组织提示词、上下文与循环' }, { y: 490, nm: '模型', sub: '提供智力，决定能力上限' }, { y: 680, nm: '推理框架', sub: '运行模型，决定成本与速度', gold: 1 }, { y: 900, nm: '显卡', sub: '提供算力与显存' }];
    const down = ez.io(seg(t, .2, 3.4)), up = ez.io(seg(t, 4.2, 7.4));
    const ey = lerp(lerp(380, 990, down), 380, up), going = t < 4;
    for (const f of F) { g.beginPath(); g.moveTo(90, f.y + 180); g.lineTo(860, f.y + 180); if (f.gold) glowStroke(g, 'gold', 2.2); else { g.strokeStyle = c('ink', .25); g.lineWidth = 1.5; g.stroke(); } }
    ln(g, 90, 300, 860, 300, c('ink', .25), 1.5);
    ln(g, 60, 880, 1020, 880, c('ink', .55), 2); for (let x = 70; x < 1020; x += 22) ln(g, x, 885, x - 12, 897, c('ink', .14), 1);
    ln(g, 880, 300, 880, 1080, c('ink', .2), 1.5); ln(g, 960, 300, 960, 1080, c('ink', .2), 1.5);
    rr(g, 890, ey - 34, 60, 68, 8); g.fillStyle = going ? c('ink') : c('gold'); g.fill(); halo(g, 920, ey, 110, going ? 'ink' : 'gold', .25);
    T(g, going ? '请求' : '回答', 920, ey + 7, 'tag', { al: 'center', col: '#050505' });
    for (const [i, f] of F.entries()) {
      const near = cl(1 - Math.abs(ey - (f.y + 90)) / 120);
      T(g, f.nm, 110, f.y + 46, 'label', { col: f.gold ? c('gold') : c('ink') });
      T(g, f.sub, 110 + TW(g, f.nm, 'label') + 18, f.y + 46, 'body', { a: .72 });
      const yy = f.y + 110;
      if (i === 0) {
        const L = ['提示词', '上下文', '循环'];
        for (let k = 0; k < 3; k++) { const gx = lerp(130 + k * 220, 300 + k * 168, ez.io(near)); g.save(); g.translate(gx + 80, yy + Math.sin(t * 1.3 + k) * 3); g.rotate((k - 1) * .05 * (1 - near)); rr(g, -80, -26, 160, 52, 6); g.fillStyle = c('ink', .06 + .14 * near); g.fill(); g.strokeStyle = c('ink', .45 + .45 * near); g.lineWidth = 1.5; g.stroke(); T(g, L[k], 0, 7, 'tag', { al: 'center', a: .92 }); g.restore(); }
      } else if (i === 1) {
        for (const [a, b] of NET.e) ln(g, NET.n[a][0], NET.n[a][1], NET.n[b][0], NET.n[b][1], c('ink', .08 + .25 * near), 1);
        g.save(); g.globalCompositeOperation = 'lighter'; for (const [k, [x, y]] of NET.n.entries()) { const v = .5 + .5 * Math.sin(t * 3 + k * 1.3); circ(g, x, y, 3 + 2 * near * v); g.fillStyle = c('ink', .35 + .55 * near * v); g.fill(); } g.restore();
      } else if (i === 2) {
        const sp = .5 + 2.5 * near;
        const gear = (x, y, r, n, d) => { g.save(); g.translate(x, y); g.rotate(d * t * sp); g.beginPath(); for (let k = 0; k < n * 2; k++) { const a = k / (n * 2) * TAU, R = k % 2 ? r : r + 9; g.lineTo(Math.cos(a) * R, Math.sin(a) * R); } g.closePath(); g.strokeStyle = c('gold', .9); g.lineWidth = 2; g.stroke(); circ(g, 0, 0, r * .35); g.stroke(); g.restore(); };
        gear(150, yy + 6, 34, 12, 1); gear(222, yy + 6, 24, 9, -1.45);
        ln(g, 290, yy + 30, 840, yy + 30, c('gold', .35), 1.5);
        g.save(); g.globalCompositeOperation = 'lighter'; for (let k = 0; k < 12; k++) { const x = 290 + ((k * 46 + t * 50 * sp) % 550); circ(g, x, yy + 14, 6); g.fillStyle = c('gold', .9); g.fill(); halo(g, x, yy + 14, 22, 'gold', .2); } g.restore();
      } else {
        for (let r = 0; r < 4; r++) for (let q = 0; q < 24; q++) { const v = .5 + .5 * Math.sin(t * 6 + q * 1.7 + r * 2.3); g.fillStyle = c('cyan', .08 + .55 * near * v + .06 * v); g.fillRect(112 + q * 30, yy - 22 + r * 22, 22, 14); }
      }
    }
  });

  /* ── P02-B 四层透视平面 · 精致图示（替换旧「一路推进去」） ── */
  // 四张透视平面上下叠放；一束光从上往下穿过每一层，再以回答的颜色返回
  const PL = [{ y: 395, nm: 'Harness', sub: '组织提示词\n上下文、循环' }, { y: 590, nm: '模型', sub: '提供智力' }, { y: 785, nm: '推理框架', sub: '运行模型\n管成本、性能\n和稳定性', gold: 1 }, { y: 980, nm: '显卡', sub: '提供算力' }];
  const pp = (cy, u, v) => [460 + u * 280 - v * 90, cy + v * 64];
  function plane(g, cy, gold, lit) {
    const q = [pp(cy, -1, -1), pp(cy, 1, -1), pp(cy, 1, 1), pp(cy, -1, 1)];
    g.beginPath(); q.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
    g.fillStyle = gold ? c('gold', .05 + .08 * lit) : c('ink', .025 + .05 * lit); g.fill();
    if (gold) glowStroke(g, 'gold', 1.6, .7 + .3 * lit); else { g.strokeStyle = c('ink', .3 + .3 * lit); g.lineWidth = 1.5; g.stroke(); }
  }
  def('p02b', 9, M('02', '四层', '精致图示', '四层，各管一件事', '一束请求穿过四张平面，再带着回答返回', '推理框架，在【模型和显卡之间】'), (g, t) => {
    const down = seg(t, .3, 3.6), up = seg(t, 4.6, 7.9);
    const headY = t < 4.4 ? lerp(300, 1010, ez.io2(down)) : lerp(1010, 300, ez.io2(up));
    const goingUp = t >= 4.4;
    for (const [i, L] of PL.entries()) {
      const lit = cl(1 - Math.abs(headY - L.y) / 90);
      plane(g, L.y, L.gold, lit);
      // 每层平面上的纹理
      g.save(); g.beginPath(); const q = [pp(L.y, -1, -1), pp(L.y, 1, -1), pp(L.y, 1, 1), pp(L.y, -1, 1)]; q.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.clip();
      g.globalCompositeOperation = 'lighter';
      if (i === 0) { for (let k = 0; k < 4; k++) { const v = -.6 + k * .4, len = [1.4, 1.0, 1.6, .8][k]; const a = pp(L.y, -.8, v), b = pp(L.y, -.8 + len, v); ln(g, a[0], a[1], lerp(a[0], b[0], cl(.6 + .4 * Math.sin(t * 1.2 + k))), lerp(a[1], b[1], cl(.6 + .4 * Math.sin(t * 1.2 + k))), c('ink', .45 + .4 * lit), 4); } }
      if (i === 1) { for (let a = 0; a < 7; a++) for (let b = 0; b < 4; b++) { const p = pp(L.y, -.85 + a * .283, -.7 + b * .466); const v = .5 + .5 * Math.sin(t * 2.4 + a * 1.1 + b * 2); spark(g, p[0], p[1], 2.2 + 1.2 * lit, 'ink', .3 + .6 * v * (.4 + .6 * lit)); if (a < 6) { const p2 = pp(L.y, -.85 + (a + 1) * .283, -.7 + ((b + a) % 4) * .466); ln(g, p[0], p[1], p2[0], p2[1], c('ink', .07 + .12 * lit), 1); } } }
      if (i === 2) { for (let lane = 0; lane < 4; lane++) { const v = -.66 + lane * .44; const a = pp(L.y, -1, v), b = pp(L.y, 1, v); ln(g, a[0], a[1], b[0], b[1], c('gold', .18), 1); for (let k = 0; k < 5; k++) { const u = ((t * .22 + k / 5 + lane * .13) % 1) * 2 - 1; const p = pp(L.y, u, v); spark(g, p[0], p[1], 3.6, 'gold', .95); } } }
      if (i === 3) { for (let a = 0; a < 14; a++) for (let b = 0; b < 6; b++) { const v = .5 + .5 * Math.sin(t * 5 + a * 1.7 + b * 2.3); const p = pp(L.y, -.92 + a * .1415, -.83 + b * .333); g.fillStyle = c('cyan', .08 + .35 * v * (.35 + .65 * lit)); g.fillRect(p[0] - 9, p[1] - 4, 18, 8); } }
      g.restore();
      // 穿过时的涟漪
      if (lit > .02) { const p = pp(L.y, 0, 0); g.save(); g.translate(p[0], p[1]); g.scale(1, .23); circ(g, 0, 0, 40 + 150 * (1 - lit)); g.restore(); g.strokeStyle = c(goingUp ? 'gold' : 'ink', .6 * lit); g.lineWidth = 1.5; g.stroke(); }
      T(g, L.nm, 800, L.y - 4, 'label', { col: L.gold ? c('gold') : c('ink') });
      L.sub.split('\n').forEach((ln2, j) => T(g, ln2, 800, L.y + 32 + j * 30, 'body', { a: .72 }));
    }
    // 光束
    const top = 300, x0 = pp(0, 0, 0)[0];
    g.beginPath(); g.moveTo(x0, goingUp ? 1010 : top); g.lineTo(x0, headY); glowStroke(g, goingUp ? 'gold' : 'ink', 2.4, .9);
    node(g, x0, headY, goingUp ? 'gold' : 'ink', 7);
    T(g, goingUp ? '回答' : '请求', x0 - 24, headY + 7, 'tag', { al: 'right', col: goingUp ? c('gold') : c('ink', .8) });
    if (t > 3.6 && t < 4.6) { const f = 1 - Math.abs((t - 4.1) / .5); halo(g, x0, 980, 180, 'cyan', .35 * f); }
  });

  /* ── P03-A 剪纸盖章 · 隐喻场景 ── */
  const ZH = ['帮我', '把', '这段', '代码', '改成', 'Python'], IDS = ['7429', '2603', '25872', '2685', '13522', '919'], EN = ['un', 'believ', 'able'];
  function strip(g, toks, y, cut, spread, fade, tt = 0) {
    const pad = 18, gap = 30, ws = toks.map(s => TW(g, s, 'label') + pad * 2);
    const tot = ws.reduce((a, b) => a + b, 0) + gap * (toks.length - 1) * spread; let x = 540 - tot / 2; const out = [];
    for (let i = 0; i < toks.length; i++) {
      const jy = Math.sin(i * 2.1) * 8 * spread + Math.sin(tt * 1.6 + i) * 2 * spread, rot = Math.sin(i * 1.7) * .025 * spread;
      g.save(); g.translate(x + ws[i] / 2, y + jy); g.rotate(rot); g.fillStyle = c('ink', .94); g.fillRect(-ws[i] / 2, -36, ws[i], 64);
      T(g, toks[i], 0, 10, 'label', { al: 'center', col: `rgba(5,5,5,${1 - .78 * fade})` }); g.restore();
      out.push([x + ws[i] / 2, y + jy]);
      if (i < toks.length - 1 && cut[i] > 0) { const cx = x + ws[i] + gap * spread / 2; g.save(); dash(g, 5, 6); ln(g, cx, y - 50, cx, lerp(y - 50, y + 42, cut[i]), c('gold', .9), 1.5); g.restore(); }
      x += ws[i] + gap * spread;
    }
    return out;
  }
  def('p03a', 10, M('03', '分词', '隐喻场景', '模型只认编号', '剪开句子，每块盖一枚号码章', '模型不认识字，【只认识编号】'), (g, t) => {
    const F = 1 - seg(t, 9.3, 9.9); g.globalAlpha = F;
    T(g, '中文 · 按词切', 90, 400, 'tag', { a: .8 }); T(g, '6 个词元', 990, 400, 'tag', { al: 'right', col: c('gold'), alpha: seg(t, 2.6, 3) });
    const sl = ez.o3(seg(t, 0, .7)), cut = [0, 1, 2, 3, 4].map(i => ez.o3(seg(t, .9 + i * .22, 1.2 + i * .22))), sp = ez.back(seg(t, 2.2, 2.8)), fd = ez.io(seg(t, 4.6, 5.4));
    g.save(); g.translate((1 - sl) * -1100, 0); const pos = strip(g, ZH, 520, cut, sp, fd, t); g.restore();
    const ss = seg(t, .8, 2.2);
    if (ss > 0 && ss < 1) { const x = lerp(pos[0][0] - 70, pos[5][0] + 50, ss), y = 452, o = Math.sin(t * 30) * .25; g.save(); g.translate(x, y); g.strokeStyle = c('gold'); g.lineWidth = 2.4; circ(g, -24, -10, 9); g.stroke(); circ(g, -24, 10, 9); g.stroke(); g.beginPath(); g.moveTo(-16, -6); g.lineTo(22, 5 + o * 10); g.moveTo(-16, 6); g.lineTo(22, -5 - o * 10); g.stroke(); g.restore(); }
    for (let i = 0; i < 6; i++) {
      const s0 = 3 + i * .26, d = seg(t, s0, s0 + .26), [x, y] = pos[i];
      if (d > 0 && d < 1) { const h = Math.sin(d * Math.PI); circ(g, x, y + 118 - (1 - h) * 40, 38); g.strokeStyle = c('gold'); g.lineWidth = 3; g.stroke(); halo(g, x, y + 118, 70, 'gold', .3 * h); spark(g, x, y + 118, 5, 'gold', h); }
      const sh = seg(t, s0 + .13, s0 + .2), scan = t > 5.4 && Math.floor((t - 5.4) * 4) % 6 === i;
      if (sh > 0) T(g, IDS[i], x, y + 130, 'label', { al: 'center', col: c(scan ? 'hi' : 'gold', sh) });
      if (scan) { g.beginPath(); g.moveTo(x - 28, y + 146); g.lineTo(x + 28, y + 146); glowStroke(g, 'gold', 2); }
    }
    T(g, '模型只处理这串编号', 540, 740, 'body', { al: 'center', col: c('gold', fd) });
    T(g, '英文 · 长词拆成子词', 90, 850, 'tag', { a: .8, alpha: seg(t, 5.4, 5.8) });
    if (t > 5.4) { g.save(); g.globalAlpha *= seg(t, 5.4, 5.8); strip(g, EN, 960, [0, 1].map(i => ez.o3(seg(t, 6 + i * .3, 6.3 + i * .3))), ez.back(seg(t, 6.8, 7.4)), 0, t); g.restore(); T(g, '3 个词元', 990, 850, 'tag', { al: 'right', col: c('gold'), alpha: seg(t, 7.2, 7.6) }); }
    T(g, '词表通常十万量级；同一个词，编号固定', 540, 1140, 'body', { al: 'center', alpha: seg(t, 7.6, 8.2) });
    g.globalAlpha = 1;
  });

  /* ── P03-B 十万点向日葵 · 数学/粒子 ── */
  const SCX = 540, SCY = 790, SR = 350, GA = Math.PI * (3 - Math.sqrt(5));
  const spos = n => { const r = SR * Math.sqrt((n + .5) / 100000), a = n * GA; return [SCX + Math.cos(a) * r, SCY + Math.sin(a) * r]; };
  def('p03b', 10, M('03', '分词', '数学 · 粒子', '十万个编号，各有其位', '词表排成 100,000 个点，每个词落在自己那一点', '每个词在【十万个点】里，有固定的一点'), (g, t, S, k) => {
    if (!S.sf) { const cv = document.createElement('canvas'), sz = Math.ceil(2 * (SR + 6) * k); cv.width = cv.height = sz; const x = cv.getContext('2d'); for (let n = 0; n < 100000; n++) { const r = SR * Math.sqrt((n + .5) / 100000), a = n * GA; const px = (SR + 6 + Math.cos(a) * r) * k, py = (SR + 6 + Math.sin(a) * r) * k; const al = .55 - .35 * (r / SR); x.fillStyle = `rgba(242,242,240,${al.toFixed(3)})`; x.fillRect(px, py, Math.max(.8, 1.05 * k), Math.max(.8, 1.05 * k)); } S.sf = cv; }
    g.drawImage(S.sf, SCX - SR - 6, SCY - SR - 6, 2 * (SR + 6), 2 * (SR + 6));

    const xs = []; let x = 540 - (ZH.reduce((s, w) => s + TW(g, w, 'label') + 34, 0) - 34) / 2; for (const w of ZH) { const ww = TW(g, w, 'label'); xs.push(x + ww / 2); x += ww + 34; }
    for (let i = 0; i < 6; i++) {
      const s0 = .1 + i * .95, d = seg(t, s0, s0 + .8), hot = d > 0 && d < 1, [px, py] = spos(+IDS[i]);
      T(g, ZH[i], xs[i], 330, 'label', { al: 'center', col: hot ? c('gold') : c('ink') });
      T(g, IDS[i], xs[i], 372, 'tag', { al: 'center', col: c('gold', seg(t, s0 + .5, s0 + .8)) });
      if (d > 0) {
        const sx = xs[i], sy = 392, cy1 = lerp(sy, py, .55), n = 40, m = Math.ceil(ez.o3(d) * n);
        g.beginPath(); g.moveTo(sx, sy); let ex = sx, ey = sy;
        for (let j = 1; j <= m; j++) { const u = j / n; ex = (1 - u) ** 2 * sx + 2 * u * (1 - u) * sx + u * u * px; ey = (1 - u) ** 2 * sy + 2 * u * (1 - u) * cy1 + u * u * py; g.lineTo(ex, ey); }
        glowStroke(g, 'gold', 1.2, hot ? .9 : .35);
        if (hot) node(g, ex, ey, 'gold', 5, false);
        if (d >= 1) { const br = .5 + .5 * Math.sin(t * 4 + i); node(g, px, py, 'gold', 4 + 2 * br, false); }
        const rp = seg(t, s0 + .8, s0 + 1.7); if (rp > 0 && rp < 1) { circ(g, px, py, 6 + 46 * rp); g.strokeStyle = c('gold', 1 - rp); g.lineWidth = 1.5; g.stroke(); }
      }
    }
    const ag = seg(t, 6.9, 7.7);
    if (ag > 0) { const [px, py] = spos(2685), fx = 1 - seg(t, 9.3, 9.9); T(g, '再说一次「代码」，还是 2685 这一点', 540, 1190, 'body', { al: 'center', col: c('gold', fx * seg(t, 6.9, 7.2)) }); const p = ez.io(ag); if (ag < 1) node(g, lerp(540, px, p), lerp(1160, py, p), 'gold', 5, false); const rp = seg(t, 7.7, 8.8); if (rp > 0 && rp < 1) { circ(g, px, py, 6 + 70 * rp); g.strokeStyle = c('gold', 1 - rp); g.lineWidth = 2; g.stroke(); } }
  });

  /* ── P04-A 叫号吧台 · 隐喻场景 ── */
  const SEAT = Array.from({ length: 12 }, (_, i) => { const a = Math.PI * (1.08 + i / 11 * .84); return [540 + Math.cos(a) * 390, 900 + Math.sin(a) * 390]; });
  def('p04a', 10, M('04', '调度', '隐喻场景', '先放谁，看还剩几个座', '吧台 12 个座位就是显存，加座留给后来的词元', '坐得下才放进来，还要留出【加座】', '座位数为示意'), (g, t) => {
    g.beginPath(); g.arc(540, 900, 320, Math.PI * 1.05, Math.PI * 1.95); glowStroke(g, 'ink', 2, .5);

    const G = [{ n: 'A', s: [0, 1, 2], gr: 3, gt: 2.2, k: 'cyan' }, { n: 'B', s: [4, 5, 6], gr: 7, gt: 3, k: 'gold', lv: 4.6 }, { n: 'C', s: [8, 9], gr: 10, gt: 3.8, k: 'ink' }];
    const occ = new Array(12).fill(null);
    for (const q of G) { const gone = q.lv ? ez.io(seg(t, q.lv, q.lv + .6)) : 0; for (const s of q.s) occ[s] = { k: q.k, a: 1 - gone, n: q.n }; occ[q.gr] = { k: q.k, a: 1 - gone, n: q.n, res: 1 - seg(t, q.gt, q.gt + .4) }; }
    const dIn = ez.io(seg(t, 5.4, 6.2));
    if (dIn > 0) { for (const s of [4, 5, 6]) occ[s] = { k: 'red', a: 1, n: 'D', en: dIn }; occ[7] = { k: 'red', a: 1, n: 'D', res: 1 - seg(t, 7.6, 8), en: dIn }; }
    for (let i = 0; i < 12; i++) {
      const [x, y] = SEAT[i], o = occ[i]; circ(g, x, y, 30); g.strokeStyle = c('ink', .25); g.lineWidth = 1.5; g.stroke();
      if (!o || o.a <= 0) continue; const A = o.a * (o.en ?? 1);
      if (o.res > 0) { g.save(); dash(g, 4, 5); circ(g, x, y, 23); g.strokeStyle = c(o.k, A * (.4 + .6 * o.res)); g.lineWidth = 2; g.stroke(); g.restore(); }
      const fr = o.res > 0 ? 1 - o.res : 1; if (fr > 0) { circ(g, x, y, 23 * fr); g.fillStyle = c(o.k, A); g.fill(); halo(g, x, y, 60, o.k, .15 * A); }
      if (A > .5 && !(o.res > 0)) T(g, o.n, x, y + 7, 'tag', { al: 'center', col: '#050505' });
    }
    const hx = 540, hy = 1010; node(g, hx, hy, 'gold', 8); T(g, '调度', hx, hy + 50, 'tag', { al: 'center', col: c('gold') });
    if (dIn < 1) { for (let k = 0; k < 3; k++) { const x = lerp(170 + k * 56, SEAT[4 + k][0], dIn), y = lerp(1080, SEAT[4 + k][1], dIn); circ(g, x, y, 23); g.fillStyle = c('red'); g.fill(); T(g, 'D', x, y + 7, 'tag', { al: 'center', col: '#050505' }); } T(g, '请求 D · 3 座 + 1 加座', 90, 1150, 'body', { alpha: 1 - dIn }); }
    const eIn = ez.o3(seg(t, 6.6, 7.6)) * (1 - seg(t, 9.2, 9.6));
    if (eIn > 0) { for (let k = 0; k < 2; k++) { const x = lerp(-40, 170 + k * 56, eIn); circ(g, x, 1080, 23); g.fillStyle = c('cyan', .7); g.fill(); T(g, 'E', x, 1087, 'tag', { al: 'center', col: '#050505' }); } T(g, '请求 E · 等下一个空位', 90, 1150, 'body', { alpha: seg(t, 7.2, 7.6) * (1 - seg(t, 9.2, 9.6)) }); }
    T(g, '坐不下，先等', 990, 1090, 'body', { al: 'right', col: c('red', seg(t, .6, 1) * (1 - seg(t, 4.6, 5))) });
    T(g, 'B 走了，D 入座', 990, 1090, 'body', { al: 'right', col: c('gold', seg(t, 4.8, 5.2) * (1 - seg(t, 8.6, 9))) });
    { const b = (t * .8) % 1; circ(g, hx, hy, 8 + 26 * b); g.strokeStyle = c('gold', .5 * (1 - b)); g.lineWidth = 1.5; g.stroke(); }
    if (t > 9.4) { g.fillStyle = `rgba(5,5,5,${seg(t, 9.4, 10)})`; g.fillRect(0, 290, 1080, 920); }
  });

  /* ── P04-B 显存水箱 · 精致图示 ── */
  def('p04b', 10, M('04', '调度', '精致图示', '先放谁，看水位还剩多少', '现在占的 + 将来要长的，装得下才放进来', '水位要留出【增长空间】，才放下一个进来', '增长比例为示意'), (g, t) => {
    const L = 360, R = 720, B = 1150, T0 = 420, Hh = B - T0;
    const tank = () => { g.beginPath(); g.moveTo(L, T0 - 20); g.lineTo(L, B - 30); g.quadraticCurveTo(L, B, L + 30, B); g.lineTo(R - 30, B); g.quadraticCurveTo(R, B, R, B - 30); g.lineTo(R, T0 - 20); };
    tank(); glowStroke(g, 'ink', 2, .55);
    for (let i = 0; i <= 10; i++) ln(g, R + 12, B - i * Hh / 10, R + (i % 5 ? 26 : 40), B - i * Hh / 10, c('ink', .3), 1.5);
    T(g, '显存预算 80GB', R + 54, T0 + 8, 'body');
    const cG = ez.io(seg(t, 4.2, 5.2)), dIn = ez.io(seg(t, 6, 7.4)), G = .45;
    const Ls = [{ n: 'A', h0: .24, u: seg(t, 0, 9.4), k: 'cyan' }, { n: 'B', h0: .2, u: seg(t, 0, 9.4), k: 'gold' }, { n: 'C', h0: .16 * (1 - cG), u: seg(t, 0, 4.2), k: 'ink' }, { n: 'D', h0: .16 * dIn, u: seg(t, 7.4, 9.4), k: 'red' }];
    for (const l of Ls) { l.h = l.h0 * (1 + G * l.u * .5); l.fin = l.h0 * (1 + G); }
    let y = B; const last = Ls.findLastIndex(q => q.h * Hh >= .5);
    g.save(); tank(); g.lineTo(R, T0 - 600); g.lineTo(L, T0 - 600); g.closePath(); g.clip();
    for (const [i, l] of Ls.entries()) {
      const h = l.h * Hh; if (h < .5) continue; const top = y - h, wv = i === last;
      g.beginPath(); g.moveTo(L, y + .5); for (let x = L; x <= R + 8; x += 8) g.lineTo(x, top + (wv ? Math.sin(x * .03 + t * 3) * 3 : 0)); g.lineTo(R, y + .5); g.closePath();
      g.fillStyle = c(l.k, l.k === 'ink' ? .1 : .16); g.fill();
      g.beginPath(); for (let x = L; x <= R + 8; x += 8) g.lineTo(x, top + (wv ? Math.sin(x * .03 + t * 3) * 3 : 0)); glowStroke(g, l.k, 1.6, .8);
      if (h > 30) T(g, '请求 ' + l.n, L + 26, y - h / 2 + 8, 'body', { col: c(l.k === 'ink' ? 'ink' : l.k, .95) });
      y = top;
    }
    g.restore();
    const lv = y, fs = Ls.reduce((q, l) => q + l.fin, 0), rt = B - fs * Hh;
    g.save(); g.beginPath(); g.rect(L + 3, rt, R - L - 6, lv - rt); g.clip(); for (let x = L - 800; x < R; x += 14) ln(g, x, lv, x + 800, lv - 800, c('gold', .22), 1); g.restore();
    g.save(); dash(g); ln(g, L + 3, rt, R - 3, rt, c('gold', .85), 1.5); g.restore();
    T(g, '增长预留', L - 20, rt + 7, 'tag', { al: 'right', col: c('gold') }); T(g, '已用', L - 20, lv + 7, 'tag', { al: 'right' });
    const gA = (1 - seg(t, 5.6, 6)) * seg(t, .4, .8);
    if (gA > 0) { const dT = rt - .16 * (1 + G) * Hh, ov = dT < T0; g.save(); g.globalAlpha = gA; dash(g, 5, 5); g.beginPath(); g.rect(L + 10, dT, R - L - 20, rt - dT - 4); g.strokeStyle = ov ? c('red') : c('ink', .7); g.lineWidth = 2; g.stroke(); g.restore(); T(g, ov ? 'D 放进来会溢出' : 'D 放得下', 540, Math.max(dT + 34, T0 - 10), 'body', { al: 'center', col: c(ov ? 'red' : 'gold', gA) }); }
    const vx = 540, vy = 330, op = dIn > 0 && dIn < 1;
    circ(g, vx, vy, 16); g.strokeStyle = op ? c('gold') : c('ink', .6); g.lineWidth = 2; g.stroke(); const va = op ? t * 6 : 0; ln(g, vx - 12 * Math.cos(va), vy, vx + 12 * Math.cos(va), vy, c('ink', .85), 2);
    T(g, '调度阀', vx + 32, vy + 7, 'tag', { a: .72 });
    if (dIn < 1) { const bh = 70 * (1 - dIn); g.beginPath(); g.moveTo(150, 300); g.lineTo(150, 380); g.lineTo(250, 380); g.lineTo(250, 300); g.strokeStyle = c('ink', .5); g.lineWidth = 2; g.stroke(); g.fillStyle = c('red', .35); g.fillRect(151, 379 - bh, 98, bh); T(g, '请求 D', 200, 420, 'tag', { al: 'center', col: c('red') }); ln(g, 250, 320, vx - 20, vy, c('ink', .28), 1.5); }
    if (op) { g.beginPath(); g.moveTo(vx, vy + 16); g.lineTo(vx, lv - 2); glowStroke(g, 'red', 3, .8); }
    if (cG > 0 && cG < 1) { g.beginPath(); g.moveTo(R, B - 60); g.quadraticCurveTo(R + 60, B - 50, R + 80, B + 30); g.strokeStyle = c('ink', .5 * (1 - cG)); g.lineWidth = 5; g.stroke(); T(g, 'C 写完了，排走', R + 40, B - 90, 'body', { alpha: 1 - Math.abs(cG * 2 - 1) }); }
    if (t > 9.4) { g.fillStyle = `rgba(5,5,5,${seg(t, 9.4, 10)})`; g.fillRect(0, 290, 1080, 920); }
  });
})();
