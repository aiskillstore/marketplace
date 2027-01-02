/* v3 重画：P01-A P03-B P04-A P05 合成 P06-A 油画 P07-A 塔 P08-A 摩天轮 P10-B 棱镜 */
(function () {
  const { c, cl, lerp, seg, ez, rng, T, TW, TAU, circ, rr, ln, glowStroke, halo, node, dash, def, spark } = K;
  const M = (n, name, kind, title, sub, cap, foot = '') => ({ kick: `${n} / ${name}`, kind, title, sub, cap, foot, page: `${n} / 13` });
  const SENT = ['好的', '，', '这段', '代码', '可以', '这样', '改'];

  /* ── P01-A 后厨出餐（重画） ── */
  def('p01a', 8, M('01', '定义', '隐喻场景', '同一位厨师，出菜靠调度', '手艺定上限，灶火给火力，派单决定快慢', '手艺定上限，【调度】定快慢和成本'), (g, t) => {
    const BX = [350, 520, 690, 860], BY = 930, RB = 64, P = 8, RY = 360;
    T(g, '出餐调度 · 推理框架', 90, 318, 'tag', { col: c('gold') }); T(g, '决定先做哪单、放哪口锅', 990, 318, 'note', { al: 'right', a: .62 });
    g.beginPath(); g.moveTo(90, RY); g.lineTo(990, RY); glowStroke(g, 'gold', 1.4, .8);
    // 厨师：大号发光线稿
    const cx = 200, cy = 600, act = Math.floor((t % P) / 2), sw = ez.io(cl((t % 2) / .8)), tx = lerp(BX[(act + 3) % 4], BX[act], sw);
    g.beginPath(); g.moveTo(cx - 52, cy - 92); g.lineTo(cx - 52, cy - 130); g.arc(cx - 26, cy - 142, 30, Math.PI * .9, Math.PI * 1.75); g.arc(cx + 8, cy - 158, 32, Math.PI * 1.1, Math.PI * 1.9); g.arc(cx + 34, cy - 138, 28, Math.PI * 1.3, Math.PI * .15); g.lineTo(cx + 52, cy - 92); g.closePath(); glowStroke(g, 'ink', 2, .85);
    ln(g, cx - 52, cy - 104, cx + 52, cy - 104, c('ink', .5), 1.5);
    circ(g, cx, cy - 40, 44); glowStroke(g, 'ink', 2, .85);
    g.beginPath(); g.moveTo(cx - 110, cy + 150); g.quadraticCurveTo(cx - 102, cy + 30, cx, cy + 22); g.quadraticCurveTo(cx + 102, cy + 30, cx + 110, cy + 150); glowStroke(g, 'ink', 2, .85);
    const hx = Math.min(cx + 160, lerp(cx + 70, tx, .35)), hy = lerp(cy + 70, BY - 110, .55) + Math.sin(t * 6) * 4;
    g.beginPath(); g.moveTo(cx + 74, cy + 64); g.quadraticCurveTo(hx + 20, hy - 80, hx, hy); glowStroke(g, 'ink', 2, .85); spark(g, hx, hy, 4, 'ink', .9);
    T(g, '手艺 · 模型', 90, 816, 'label'); T(g, '决定菜能做多好', 90, 854, 'body');
    for (let i = 0; i < 4; i++) {
      let u = ((t - i * 2) % P + P) % P; if (u > 6) u -= P;
      const cook = u >= .5 && u < 4.5, heat = cook ? 1 : .25, x0 = BX[i];
      circ(g, x0, BY, RB); g.strokeStyle = c('ink', .4); g.lineWidth = 1.5; g.stroke(); circ(g, x0, BY, RB - 18); g.strokeStyle = c('ink', .14); g.lineWidth = 1; g.stroke();
      // 火苗：沿灶圈的发光粒子，往上飘
      for (let k = 0; k < 28; k++) { const a = k / 28 * TAU, ph = (t * (1.2 + (k % 5) * .2) + k * .37) % 1, r = RB + 6 + ph * 18 * heat; spark(g, x0 + Math.cos(a) * r, BY + Math.sin(a) * r - ph * 10 * heat, 1.6 + 1.4 * heat * (1 - ph), 'gold', (.2 + .75 * heat) * (1 - ph)); }
      if (cook) { const p = seg(u, .5, 4.5); g.beginPath(); g.arc(x0, BY, RB - 18, -Math.PI / 2, -Math.PI / 2 + p * TAU); glowStroke(g, 'gold', 3); halo(g, x0, BY, 140, 'gold', .14); }
      if (u < .5) { // 小票：沿轨道滑到这口锅上方，再顺着一根金线落下
        let x, y, s = 1, a = 1;
        if (u < 0) { x = lerp(90, x0, ez.o3(seg(u, -2, 0))); y = RY + 50; a = cl((x - 90) / 100); } else { const d = ez.i2(seg(u, 0, .5)); x = x0; y = lerp(RY + 50, BY, d); s = 1 - .7 * d; a = 1 - d * .8; if (d > 0) { g.beginPath(); g.moveTo(x0, RY + 92); g.lineTo(x0, y); glowStroke(g, 'gold', 1.2, .7 * (1 - d)); } }
        g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(s, s); ln(g, 0, -50, 0, -38, c('gold', .8), 1.5);
        rr(g, -30, -38, 60, 78, 4); g.fillStyle = '#050505'; g.fill(); glowStroke(g, 'ink', 1.4, .8);
        for (let k = 0; k < 3; k++) ln(g, -16, -16 + k * 16, 16 - k * 8, -16 + k * 16, c('gold', .9), 2); g.restore();
      }
      if (u >= 4.5 && u < 6) { // 出菜：盘子落到出菜口，滑出画面
        const d1 = ez.io(seg(u, 4.5, 5)), d2 = ez.i2(seg(u, 5, 6)), x = lerp(x0, 1100, d2), y = lerp(BY, 1110, d1);
        for (let j = 1; j < 10; j++) spark(g, x - j * 14 * d2 * 2, y, 2, 'ink', .3 * (1 - j / 10) * (d2 > 0 ? 1 : 0));
        g.beginPath(); g.ellipse(x, y, 46, 15, 0, 0, TAU); glowStroke(g, 'ink', 1.8, .9); spark(g, x, y - 6, 6, 'gold', .9);
      }
    }
    T(g, '灶火 · 显卡', 90, 1040, 'label'); T(g, '提供火力（算力）', 90, 1078, 'body');
    ln(g, 300, 1132, 990, 1132, c('ink', .2), 1.5); T(g, '出菜口', 990, 1172, 'note', { al: 'right', a: .62 });
  });

  /* ── P03-B 十万点词表（重画：透视点阵平面 + 光柱） ── */
  const QN = 400, RN = 250, IDS = [7429, 2603, 25872, 2685, 13522, 919], ZH = ['帮我', '把', '这段', '代码', '改成', 'Python'], PH = [110, 150, 110, 64, 110, 150];
  const gp = n => { const r = Math.floor(n / QN), q = n % QN, d = 1 + 3 * r / (RN - 1); return [540 + (q / (QN - 1) - .5) * 900 / d, 470 + 650 / d, d]; };
  def('p03b', 11, M('03', '分词', '数学 · 粒子', '十万个编号，各有其位', '词表铺成一片 100,000 个点；每个词落到自己那一点，亮起一根光柱', '每个词在【十万个点】里，有固定的一点'), (g, t, S, k) => {
    if (!S.pl) { const cv = document.createElement('canvas'); cv.width = 1080 * k; cv.height = 1440 * k; const x = cv.getContext('2d'); x.scale(k, k); x.globalCompositeOperation = 'lighter';
      for (let r = 0; r < RN; r++) { const d = 1 + 3 * r / (RN - 1), y = 470 + 650 / d, a = .55 / d ** .9, s = Math.max(.7, 1.5 / Math.sqrt(d)); x.fillStyle = `rgba(242,242,240,${a.toFixed(3)})`; for (let q = 0; q < QN; q++) { const px = 540 + (q / (QN - 1) - .5) * 900 / d; x.fillRect(px - s / 2, y - s / 2, s, s); } }
      S.pl = cv; }
    const out = 1 - seg(t, 10.3, 10.9);
    g.save(); g.globalAlpha = out; g.drawImage(S.pl, 0, 0, 1080, 1440);
    // 缓慢扫过的一盏灯
    const sx = 540 + Math.sin(t * .6) * 320; halo(g, sx, 1000, 420, 'ink', .05);
    g.restore();
    const xs = []; let x = 540 - (ZH.reduce((s2, w) => s2 + TW(g, w, 'label') + 34, 0) - 34) / 2; for (const w of ZH) { const ww = TW(g, w, 'label'); xs.push(x + ww / 2); x += ww + 34; }
    for (let i = 0; i < 6; i++) {
      const s0 = .3 + i * .9, d = seg(t, s0, s0 + .8), [px, py] = gp(IDS[i]), hot = d > 0 && d < 1;
      T(g, ZH[i], xs[i], 340, 'label', { al: 'center', col: hot ? c('gold') : c('ink', out) });
      T(g, String(IDS[i]), xs[i], 382, 'tag', { al: 'center', col: c('gold', seg(t, s0 + .4, s0 + .8) * out) });
      if (hot) { const sx0 = xs[i], sy0 = 400, cxp = lerp(sx0, px, .5), cyp = Math.min(sy0, py) - 40; for (let j = 0; j < 22; j++) { const e = cl(ez.io(d) - j * .012); const bx = (1 - e) ** 2 * sx0 + 2 * e * (1 - e) * cxp + e * e * px, by = (1 - e) ** 2 * sy0 + 2 * e * (1 - e) * cyp + e * e * py; spark(g, bx, by, j ? 3 - j * .1 : 6, 'gold', (1 - j / 22) * .9); } }
      if (d >= 1) {
        const gr = ez.o3(seg(t, s0 + .8, s0 + 1.3)), h = PH[i] * gr, br = .75 + .25 * Math.sin(t * 2.4 + i);
        g.beginPath(); g.moveTo(px, py); g.lineTo(px, py - h); glowStroke(g, 'gold', 2, br * out);
        spark(g, px, py, 5, 'gold', out); spark(g, px, py - h, 3, 'gold', .8 * out);
        const rp = seg(t, s0 + .8, s0 + 1.8); if (rp > 0 && rp < 1) { g.save(); g.translate(px, py); g.scale(1, .28); circ(g, 0, 0, 10 + 90 * rp); g.restore(); g.strokeStyle = c('gold', (1 - rp) * .8); g.lineWidth = 1.5; g.stroke(); }
        T(g, String(IDS[i]), px, py - h - 16, 'tag', { al: 'center', col: c('gold', gr * out) });
      }
    }
    // 再说一次「代码」
    const ag = seg(t, 6.6, 7.6), [qx, qy] = gp(2685);
    if (ag > 0) {
      if (ag < 1) for (let j = 0; j < 22; j++) { const e = cl(ez.io(ag) - j * .012), bx = lerp(540, qx, e), by = lerp(1170, qy, e) - Math.sin(e * Math.PI) * 120; spark(g, bx, by, j ? 3 - j * .1 : 6, 'gold', (1 - j / 22) * .9); }
      const fl = seg(t, 7.6, 8.6); if (fl > 0 && fl < 1) { halo(g, qx, qy - 30, 160, 'gold', .5 * (1 - fl)); g.save(); g.translate(qx, qy); g.scale(1, .28); circ(g, 0, 0, 10 + 130 * fl); g.restore(); g.strokeStyle = c('gold', 1 - fl); g.lineWidth = 2; g.stroke(); }
    }
  });

  /* ── P04-A 叫号吧台（重画） ── */
  const SEAT = Array.from({ length: 12 }, (_, i) => { const a = Math.PI * (1.08 + i / 11 * .84); return [540 + Math.cos(a) * 390, 930 + Math.sin(a) * 390, a]; });
  def('p04a', 10, M('04', '调度', '隐喻场景', '先放谁，看还剩几个座', '吧台 12 个座位就是显存，加座留给后来的词元', '坐得下才放进来，还要留出【加座】', '座位数为示意'), (g, t) => {
    // 吧台：一道发光的弧形台面
    g.beginPath(); g.arc(540, 930, 330, Math.PI * 1.04, Math.PI * 1.96); glowStroke(g, 'ink', 2, .55);
    g.beginPath(); g.arc(540, 930, 300, Math.PI * 1.05, Math.PI * 1.95); g.strokeStyle = c('ink', .12); g.lineWidth = 1; g.stroke();
    const G = [{ n: 'A', s: [0, 1, 2], gr: 3, gt: 2.2, k: 'cyan' }, { n: 'B', s: [4, 5, 6], gr: 7, gt: 3, k: 'gold', lv: 4.4 }, { n: 'C', s: [8, 9], gr: 10, gt: 3.8, k: 'ink' }];
    const occ = new Array(12).fill(null);
    for (const q of G) { const gone = q.lv ? ez.io(seg(t, q.lv, q.lv + .6)) : 0; for (const s of q.s) occ[s] = { k: q.k, a: 1 - gone, n: q.n }; occ[q.gr] = { k: q.k, a: 1 - gone, n: q.n, res: 1 - seg(t, q.gt, q.gt + .4) }; }
    const dIn = ez.io(seg(t, 5.4, 6.4));
    if (dIn > 0) { for (const s of [4, 5, 6]) occ[s] = { k: 'red', a: 1, n: 'D', en: dIn }; occ[7] = { k: 'red', a: 1, n: 'D', res: 1 - seg(t, 7.6, 8), en: dIn }; }
    // 调度的扫描光：从调度点扫过每个座位
    const hx = 540, hy = 1040, scan = (t * .7) % 1, sa = Math.PI * (1.08 + scan * .84);
    g.beginPath(); g.moveTo(hx, hy); g.lineTo(540 + Math.cos(sa) * 390, 930 + Math.sin(sa) * 390); glowStroke(g, 'gold', 1, .35);
    for (let i = 0; i < 12; i++) {
      const [x, y, a] = SEAT[i], o = occ[i], near = cl(1 - Math.abs(a - sa) / .12);
      circ(g, x, y, 34); g.strokeStyle = c('ink', .22 + .4 * near); g.lineWidth = 1.5; g.stroke();
      if (!o || o.a <= 0) { if (near > 0) spark(g, x, y, 4, 'gold', .5 * near); continue; }
      const A = o.a * (o.en ?? 1);
      if (o.res > 0) { g.save(); dash(g, 4, 5); circ(g, x, y, 25); g.strokeStyle = c(o.k, A * (.4 + .6 * o.res)); g.lineWidth = 2; g.stroke(); g.restore(); spark(g, x, y, 3, o.k, A * .5 * (.6 + .4 * Math.sin(t * 4 + i))); }
      const fr = o.res > 0 ? 1 - o.res : 1; if (fr > 0) { circ(g, x, y, 25 * fr); g.fillStyle = c(o.k, A * .9); g.fill(); spark(g, x, y, 9 * fr, o.k, A * .6); }
      if (A > .5 && !(o.res > 0)) T(g, o.n, x, y + 7, 'tag', { al: 'center', col: '#050505' });
    }
    node(g, hx, hy, 'gold', 8); T(g, '调度', hx, hy + 50, 'tag', { al: 'center', col: c('gold') });
    // 排队的 D：沿一条金线走进去
    if (dIn < 1) { for (let k = 0; k < 3; k++) { const sx = 170 + k * 60, sy = 1120, [ex, ey] = SEAT[4 + k], e = dIn, mx = (sx + ex) / 2 - 120, my = Math.min(sy, ey) - 30; const x = (1 - e) ** 2 * sx + 2 * e * (1 - e) * mx + e * e * ex, y = (1 - e) ** 2 * sy + 2 * e * (1 - e) * my + e * e * ey; circ(g, x, y, 25); g.fillStyle = c('red', .9); g.fill(); spark(g, x, y, 8, 'red', .5); T(g, 'D', x, y + 7, 'tag', { al: 'center', col: '#050505' }); } T(g, '请求 D · 3 座 + 1 加座', 90, 1190, 'body', { alpha: 1 - dIn }); }
    const eIn = ez.o3(seg(t, 6.8, 7.8)) * (1 - seg(t, 9.2, 9.6));
    if (eIn > 0) { for (let k = 0; k < 2; k++) { const x = lerp(-40, 170 + k * 60, eIn); circ(g, x, 1120, 25); g.fillStyle = c('cyan', .7); g.fill(); T(g, 'E', x, 1127, 'tag', { al: 'center', col: '#050505' }); } T(g, '请求 E · 等下一个空位', 90, 1190, 'body', { alpha: seg(t, 7.3, 7.7) * (1 - seg(t, 9.2, 9.6)) }); }
    if (t > 9.4) { g.fillStyle = `rgba(5,5,5,${seg(t, 9.4, 10)})`; g.fillRect(0, 290, 1080, 920); }
  });

  /* ── P05 合成：A 的构图 + B 的色彩 ── */
  // A readable particle field matches the following Decode comparison and macro.
  const COLS = 19, ROWS = 8, R5 = rng(5), GR = []; for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) GR.push([q, r, R5(), R5()]);
  const sheet = (q, r, y0, dep, wn = 300, wf = 430) => { const v = r / (ROWS - 1); return [540 + (q / (COLS - 1) * 2 - 1) * lerp(wn, wf, v), y0 + v * dep, lerp(.7, 1.15, v)]; };
  def('p05m', 9, M('05', '预填充', '数学 · 粒子', '读题，是一次性算完的', '整段词元一起落下、一起点亮，再结晶成 KV 缓存', '读题像【一次曝光】，整段同时算完'), (g, t) => {
    const fall = seg(t, -.16, 2.3), flash = seg(t, 2.5, 3.3), kv = seg(t, 3.3, 5.5);
    const split = ez.io(seg(t, 3.35, 4.95)), handoff = ez.io(seg(t, 8.35, 9)), inputAlpha = 1 - handoff;
    const inputTop = lerp(467, 797, split), inputDepth = lerp(395, 302, split);
    const inputLabelY = lerp(lerp(252, 398, ez.io(fall)), 735, split);
    const meterY = inputTop + inputDepth + 76;
    T(g, '输入 · 整段词元 · 一次并行计算', 78, inputLabelY, 'body', { a: .83, alpha: inputAlpha });
    const fl = flash > 0 ? Math.sin(flash * Math.PI) : 0;
    // Fine threads sit on the same perspective plane as the beads, not in a screen-space grid.
    const threadSheet = (y0, depth, wn, wf, alpha, color) => {
      if (alpha < .003) return;
      for (let q = 0; q < COLS; q += 2) {
        const a = sheet(q, 0, y0, depth, wn, wf), b = sheet(q, ROWS - 1, y0, depth, wn, wf);
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); K.filamentStroke(g, color, .6, alpha * .14);
      }
      for (let r = 0; r < ROWS; r++) {
        const a = sheet(0, r, y0, depth, wn, wf), b = sheet(COLS - 1, r, y0, depth, wn, wf);
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); K.filamentStroke(g, color, .55, alpha * lerp(.07, .18, r / (ROWS - 1)));
      }
    };
    threadSheet(inputTop, inputDepth, 325, 449, inputAlpha * ez.io(seg(fall, .78, 1)), 'ink');
    threadSheet(lerp(156, 449, handoff), lerp(231, 200, handoff), 330, 450, ez.io(seg(kv, .45, 1)), 'cyan');
    for (const [q, r, w, w2] of GR) {
      const [x, y] = sheet(q, r, inputTop, inputDepth, 325, 449);
      const [kx, ky] = sheet(q, r, lerp(156, 449, handoff), lerp(231, 200, handoff), 330, 450);
      const d = ez.i2(cl((fall - w * .47) / .53));
      const yy = lerp(321 + (y - inputTop) * .65 + w2 * 155, y, d);
      const xx = lerp(540 + (x - 540) * .88, x, d);
      const depth = r / (ROWS - 1), radius = lerp(2.7, 6.8, depth ** .85) * (.94 + .10 * w2);
      const tw = lerp(.48, .88, depth) + .10 * Math.sin(t * 2.3 + w * 20) ** 2;
      const visible = inputAlpha * (.23 + .77 * seg(fall, w * .47, w * .47 + .07));
      K.jewelSpark(g, xx, Math.max(yy, inputLabelY + 32), radius * (1 + fl * .16), fl > .05 ? 'red' : 'ink', visible * (fl > .05 ? .65 + .35 * fl : tw));
      if (kv > 0) {
        const e = ez.io(cl((kv - w * .5) / .5));
        if (e > 0 && e < 1) {
          // Keep the bright transfer out of the input label's band.
          const xmid = 540 + (x - 540) * .45, mid = Math.sin(e * Math.PI) ** 2;
          const sy = lerp(y, ky, e), sx = lerp(lerp(x, kx, e), xmid, mid);
          const clearLabel = 1 - ez.io(seg(Math.abs(sy - inputLabelY + 10), 24, 70));
          K.jewelSpark(g, lerp(sx, Math.max(371, sx), clearLabel), sy, radius * .8, 'cyan', .72 + .20 * depth);
        }
        if (e >= 1) K.jewelSpark(g, kx, ky, radius, 'cyan', lerp(.55, .92, depth) + .07 * Math.sin(t * 2.3 + w * 12) ** 2);
      }
    }
    if (fl > 0) halo(g, 540, inputTop + inputDepth / 2, 430, 'red', .20 * fl);
    // 算力条：沿平面前沿，闪光时一起顶满
    for (let i = 0; i < 40; i++) {
      const x = 188 + i * 18.55, h = 4 + 40 * cl(fl * (.85 + .15 * Math.sin(t * 17 + i * 2.1))) + 2 * Math.sin(t * 3 + i);
      g.fillStyle = c(fl > .3 ? 'red' : 'ink', inputAlpha * (.3 + .6 * fl)); g.fillRect(x, meterY - h, 7, h);
    }
    T(g, '算力', 170, meterY, 'body', { al: 'right', a: .72 * inputAlpha });
    const ka = seg(t, 4.3, 4.8) * inputAlpha;
    T(g, '产物 · KV 缓存', 78, 124, 'body', { col: c('cyan', ka) });
    const ft = ez.o3(seg(t, 5.6, 6.6));
    if (ft > 0) {
      const x = lerp(540, 822, handoff), y = lerp(lerp(748, 532, ft), 715, handoff);
      g.beginPath(); g.moveTo(540, 748); g.lineTo(540, y); K.filamentStroke(g, 'ink', 1.4, .8 * inputAlpha);
      K.jewelSpark(g, x, y, 6, 'ink');
      T(g, '好的', x + 37, y + 10, 'label', { alpha: seg(t, 6.2, 6.6) });
      T(g, 'TTFT · 首字延迟', 577, y + 49, 'body', { a: .72, alpha: inputAlpha * seg(t, 6.4, 6.8) });
    }
    });

  /* ── P06-A 翻笔记（油画层次） ── */
  const STEP6 = 1.2;
  def('p06a', 8.4, M('06', '解码', '隐喻场景', '写字，是一个一个往外蹦的', '每写一个词元，都把整本笔记从头翻一遍', '每写【一个】词元，都要把笔记翻一遍'), (g, t) => {
    const k = Math.floor(t / STEP6), u = (t % STEP6) / STEP6;
    // 底层色场：下方青绿渐变（来自 B）+ 右侧暖光 + 缓慢漂移的色团
    const bg = g.createLinearGradient(0, 860, 0, 1240); bg.addColorStop(0, c('cyan', 0)); bg.addColorStop(.6, c('cyan', .07)); bg.addColorStop(1, c('cyan', 0)); g.fillStyle = bg; g.fillRect(0, 860, 1080, 380);
    halo(g, 320 + Math.sin(t * .5) * 30, 960, 420, 'cyan', .1); halo(g, 760 + Math.cos(t * .4) * 20, 600, 380, 'gold', .07);
    halo(g, 200 + Math.sin(t * .3) * 40, 520, 300, 'ink', .03);
    // 笔记本：层层半透明纸页
    const sx = 320, sy = 860, pw = 250, flip = seg(u, 0, .62);
    const sh = g.createRadialGradient(sx, sy + 20, 0, sx, sy + 20, 300); sh.addColorStop(0, c('cyan', .12)); sh.addColorStop(1, c('cyan', 0)); g.fillStyle = sh; g.beginPath(); g.ellipse(sx, sy + 24, 300, 46, 0, 0, TAU); g.fill();
    for (let p = 0; p < 18; p++) {
      const d = ez.io(cl(flip * 1.6 - p / 18 * .6)), ang = lerp(-.1, -Math.PI + .1, d) - p * .004, lit = d > 0 && d < 1;
      const ex = sx + Math.cos(ang) * pw, ey = sy + 6 + Math.sin(ang) * pw * .95, bend = 26 * Math.sin(d * Math.PI);
      g.beginPath(); g.moveTo(sx, sy + 6); g.quadraticCurveTo(sx + Math.cos(ang) * pw * .5, sy + 6 + Math.sin(ang) * pw * .5 - bend, ex, ey); g.lineTo(ex, ey + 14); g.quadraticCurveTo(sx + Math.cos(ang) * pw * .5, sy + 20 + Math.sin(ang) * pw * .5 - bend, sx, sy + 20); g.closePath();
      const pg = g.createLinearGradient(sx, sy, ex, ey); pg.addColorStop(0, c(lit ? 'cyan' : 'ink', lit ? .22 : .05)); pg.addColorStop(1, c(lit ? 'cyan' : 'ink', lit ? .05 : .015)); g.fillStyle = pg; g.fill();
      g.beginPath(); g.moveTo(sx, sy + 6); g.quadraticCurveTo(sx + Math.cos(ang) * pw * .5, sy + 6 + Math.sin(ang) * pw * .5 - bend, ex, ey);
      if (lit) glowStroke(g, 'cyan', 1.2, .9); else { g.strokeStyle = c('ink', .2); g.lineWidth = 1; g.stroke(); }
    }
    T(g, '翻一遍 · 读显存', sx, 960, 'label', { al: 'center', col: c('cyan', .55 + .45 * Math.sin(flip * Math.PI)) });
    // 稿纸：带暖色的纸面
    const px = 620, py = 480; const pg = g.createLinearGradient(px, py, px, py + 300); pg.addColorStop(0, c('gold', .07)); pg.addColorStop(1, c('gold', 0)); rr(g, px - 20, py - 30, 390, 300, 10); g.fillStyle = pg; g.fill(); g.strokeStyle = c('ink', .12); g.lineWidth = 1; g.stroke();
    for (let r = 0; r < 3; r++) ln(g, px, py + 50 + r * 70, 990 - 20, py + 50 + r * 70, c('ink', .1), 1);
    let x = px, y = py + 40; for (let i = 0; i <= k && i < SENT.length; i++) { const a = i < k ? .92 : seg(u, .66, .9); if (x + TW(g, SENT[i], 'label') > 960) { x = px; y += 70; } T(g, SENT[i], x, y, 'label', { col: i === k ? c('gold', a) : c('ink', a) }); x += TW(g, SENT[i], 'label') + 4; }
    const pen = seg(u, .62, .95);
    if (pen > 0 && pen < 1) { const hx = x - 10 + Math.sin(pen * 30) * 4, hy = y - 8; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + 70, hy - 110); glowStroke(g, 'gold', 2.2); halo(g, hx, hy, 90, 'gold', .35); spark(g, hx, hy, 4, 'gold'); }
    T(g, '动笔 · 算力', 620, 960, 'label', { col: c('gold', .45 + .55 * Math.sin(pen * Math.PI)) });
    T(g, `第 ${Math.min(k + 1, 7)} 个词元：再翻一遍`, 620, 1000, 'body', { a: .72 });
    for (let i = 0; i < 7; i++) { const xx = 240 + i * 100; if (i === k) spark(g, xx, 1130, 6, 'gold'); else spark(g, xx, 1130, i < k ? 3 : 2, i < k ? 'cyan' : 'ink', i < k ? .8 : .3); }
    ln(g, 240, 1130, 840, 1130, c('ink', .1), 1);
  });

  /* ── P07-A 只算新的那一截（重画：两座 KV 塔） ──
     A 第一次来，从底到顶一层层算（金），算完冷却成青色缓存；
     B 前缀相同：下面 68% 从 A 那里直接复制过来，只在上面加 32%。 */
  const NS = 25, PRE = 17, SH = 36, KV_HALF_WIDTH = 144;
  let TT = 0;
  function slab(g, cx, by, i, k, a, glow) {
    a *= .82 + .18 * Math.sin(TT * 2.6 - i * .5);
    const y = by - i * SH, hw = KV_HALF_WIDTH, hd = 42, th = 15;
    const top = [[cx - hw, y - th], [cx, y - th - hd], [cx + hw, y - th], [cx, y - th + hd]];
    g.beginPath(); top.forEach(([x, yy], j) => j ? g.lineTo(x, yy) : g.moveTo(x, yy)); g.closePath(); const face = g.createLinearGradient(cx-hw,y-th-hd,cx+hw,y+hd);
    const emissive=k==='cyan'||k==='gold';
    face.addColorStop(0,c(k,.12*a+.07*glow));
    face.addColorStop(.44,c(k,.053*a+.05*glow));
    face.addColorStop(1,c(k,.115*a+.07*glow));
    g.fillStyle=face;g.fill();
    if(emissive)K.filamentStroke(g,k,1.2,.85*a+.45*glow);
    else {g.strokeStyle=K.lightColor(k,.64*a+.30*glow,'edge');g.lineWidth=1.2;g.stroke();}
    // Share the same perspective surface weave as the preceding cache tower.
    K.slabFilaments(g, cx, y - th, hw, hd, i, k, a, glow, TT);
    ln(g,cx-hw,y-th,cx,y-th-hd,K.lightColor(k,.32*a+.45*glow),.7);
    g.beginPath(); g.moveTo(cx - hw, y - th); g.lineTo(cx, y - th + hd); g.lineTo(cx + hw, y - th); g.lineTo(cx + hw, y); g.lineTo(cx, y + hd); g.lineTo(cx - hw, y); g.closePath(); g.fillStyle = c(k, .067*a+.055*glow); g.fill();
    g.beginPath(); g.moveTo(cx - hw, y); g.lineTo(cx, y + hd); g.lineTo(cx + hw, y); K.filamentStroke(g, k, 1.2, (emissive ? .80*a+.50*glow : .52*a+.48*glow));
    if (glow > 0) halo(g, cx, y, hw * .70, k, .071 * glow);
  }
  def('p07a', 10, M('07', 'KV 缓存', '数学 · 粒子', '算过的东西，不要算第二遍', '同样的前缀已经算过，第二次只算新的那一截', '算过的那一截，【不算第二遍】'), (g, t) => {
    TT = t;
    const nA = lerp(3, NS, seg(t, 0, 3.1)), cool = seg(t, 3.4, 4.1), cp = seg(t, 4.3, 5.3), nB = seg(t, 5.6, 6.6) * (NS - PRE);
    const pair = ez.io(seg(t, 4.43, 4.97));
    const AX = lerp(540, 354, pair), BX = lerp(868, 726, pair), BY = 647 + (nA - 1) * SH / 2;
    for (let i = 0; i < NS; i++) { const f = cl(nA - i); if (f <= 0) break; const cur = nA - i < 1.6 && nA < NS; const k = cool > 0 ? (cool * NS > i * .6 ? 'cyan' : 'gold') : 'gold'; slab(g, AX, BY, i, k, f, cur ? 1 - cl(nA - i - .6) : 0); }
    // 先显出右侧前缀的接收位置，再随复制一起排成双塔。
    const receive = .42 * ez.o3(seg(t, 4.30, 4.54));
    if (cp > 0) for (let i = 0; i < PRE; i++) {
      const d = ez.io(cl(cp * 1.6 - i * .035));
      const y = BY - i * SH - 6;
      if (d > 0 && d < 1) for (let j = 0; j < 6; j++) {
        const e = cl(d - j * .04);
        K.jewelSpark(g, lerp(AX + KV_HALF_WIDTH, BX - KV_HALF_WIDTH, e), y - Math.sin(e * Math.PI) * 12,
          2.1 - j * .22, 'cyan', .9 * (1 - j / 6));
      }
      slab(g, BX, BY, i, 'cyan', Math.max(receive, d), 0);
    }
    for (let i = 0; i < NS - PRE; i++) { const f = cl(nB - i); if (f <= 0) break; const cur = nB - i < 1.6 && nB < NS - PRE; slab(g, BX, BY, PRE + i, 'gold', f, cur ? 1 - cl(nB - i - .6) : 0); }
    // 刻度：A 左侧两段，B 右侧两段
    const yb = i => BY - i * SH + 20;
    const brk = (x, i0, i1, k, l1, l2, al) => {
      const y0 = yb(i0), y1 = yb(i1) - 6, dx = al === 'right' ? 10 : -10;
      ln(g, x, y0, x, y1, c(k, .7), 1.5); ln(g, x, y0, x + dx, y0, c(k, .7), 1.5); ln(g, x, y1, x + dx, y1, c(k, .7), 1.5);
      const xm = x - dx * 2;
      T(g, l1, xm, (y0 + y1) / 2 - 4, 'sub', { al, col: c(k) });
      T(g, l2, xm, (y0 + y1) / 2 + 30, 'sub', { al, col: c(k, .8) });
    };
    if (nA > PRE) brk(AX - 166, 0, PRE, 'ink', '相同开头', '提示词+历史', 'right');
    if (nA >= NS - .01) brk(AX - 166, PRE, NS, 'ink', '本轮问题', '新的一截', 'right');
    if (t > 5.3) brk(BX + 166, 0, PRE, 'cyan', '直接复用', '跳过重算', 'left');
    if (nB > .5) brk(BX + 166, PRE, NS, 'gold', '只算这些', '本轮问题', 'left');
    // 已缓存的层里，光点慢慢往上走
    for (let j = 0; j < 10; j++) { const e = (t * .12 + j / 10) % 1, i = e * NS; if (i < nA) K.jewelSpark(g, AX + Math.sin(j * 2.3) * 90, BY - i * SH - 6, 2.1, cool > 0 && i < PRE ? 'cyan' : 'gold', .7 * Math.sin(e * Math.PI)); if (t > 5.3 && i < PRE + nB) K.jewelSpark(g, BX + Math.cos(j * 1.9) * 90, BY - i * SH - 6, 2.1, i < PRE ? 'cyan' : 'gold', .7 * Math.sin(e * Math.PI)); }
    g.globalAlpha = 1;
  });

  /* ── P08-A 摩天轮（重画） ── */
  const REV = 4, SW = [[1, 1, 1], [0, 0, 1], [0, 1, 1], [1, 0, 1]];
  const evs = i => [0, 1, 2].filter(kk => SW[i][kk]).map(kk => ((4 * kk - i) % 12 + 12) % 12);
  const span = (i, t) => { let last = -1e9, next = 1e9; for (const e of evs(i)) for (const o of [-12, 0, 12]) { const v = e + o; if (v <= t && v > last) last = v; if (v > t && v < next) next = v; } return [last, next]; };
  const ALL = [...new Set([0, 1, 2, 3].flatMap(evs))].sort((a, b) => a - b);
  def('p08a', 12, M('08', '连续批处理', '隐喻场景', '有人写完，新的立刻补上', '每个人坐的圈数不同，座舱从不空着转', '谁坐完谁下，【下一位立刻补上】'), (g, t) => {
    const cx = 540, cy = 720, R = 330, rot = t / REV * TAU;
    // 轮子：细辐条丝 + 发光轮缘 + 缘上流动的光点
    g.save(); g.globalCompositeOperation = 'lighter'; for (let k = 0; k < 36; k++) { const a = k / 36 * TAU + rot; ln(g, cx + Math.cos(a) * 30, cy + Math.sin(a) * 30, cx + Math.cos(a + .18) * (R - 6), cy + Math.sin(a + .18) * (R - 6), c('ink', .07), 1); ln(g, cx + Math.cos(a) * 30, cy + Math.sin(a) * 30, cx + Math.cos(a - .18) * (R - 6), cy + Math.sin(a - .18) * (R - 6), c('ink', .05), 1); } g.restore();
    circ(g, cx, cy, R); glowStroke(g, 'ink', 1.8, .6); circ(g, cx, cy, R - 22); g.strokeStyle = c('ink', .14); g.lineWidth = 1; g.stroke();
    for (let k = 0; k < 48; k++) { const a = k / 48 * TAU + rot; spark(g, cx + Math.cos(a) * R, cy + Math.sin(a) * R, 1.5, 'ink', .35 + .25 * Math.sin(k * 1.7 + t * 2)); }
    circ(g, cx, cy, 30); glowStroke(g, 'ink', 1.4, .6); spark(g, cx, cy, 7, 'ink', .9);
    ln(g, cx, cy, cx - 100, cy + R + 80, c('ink', .18), 1.5); ln(g, cx, cy, cx + 100, cy + R + 80, c('ink', .18), 1.5);
    const PY = cy + R + 80; ln(g, cx - 380, PY, cx + 380, PY, c('ink', .2), 1.5); g.beginPath(); g.moveTo(cx - 70, PY); g.lineTo(cx + 70, PY); glowStroke(g, 'gold', 1.6, .8);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 2 + rot + i / 4 * TAU, ax = cx + Math.cos(a) * R, ay = cy + Math.sin(a) * R, x = ax, y = ay + 40;
      ln(g, ax, ay, x, y - 28, c('ink', .5), 1.5); spark(g, ax, ay, 3, 'ink', .8);
      rr(g, x - 38, y - 28, 76, 58, 14); g.fillStyle = '#050505'; g.fill(); glowStroke(g, 'ink', 1.4, .7);
      const [last, next] = span(i, t), pr = cl((t - last) / (next - last)), fresh = t - last;
      spark(g, x, y + 1, 10, fresh < 1 ? 'gold' : 'ink', .95);
      g.beginPath(); g.arc(x, y + 1, 21, -Math.PI / 2, -Math.PI / 2 + pr * TAU); glowStroke(g, 'gold', 2, .9);
      if (fresh < 1) halo(g, x, y, 100, 'gold', .4 * (1 - fresh));
      if (fresh >= 0 && fresh < 1.6) { const d = ez.o2(seg(fresh, 0, 1.6)); const ex = lerp(cx + 40, cx + 400, d); spark(g, ex, PY - 26, 8, 'ink', .9 * (1 - d)); for (let j = 1; j < 8; j++) spark(g, ex - j * 12, PY - 26, 2, 'ink', .3 * (1 - d) * (1 - j / 8)); }
    }
    // 排队：每次有人上车，队伍整体前移一格
    let sh = 0; for (const e of ALL) for (const o of [0, 12]) { const d = t + o - e; if (d >= 0 && d < .7) sh = ez.io(d / .7); }
    for (let k = 0; k < 5; k++) { const x = cx - 140 - k * 52 + sh * 52; spark(g, x, PY - 26, k === 0 ? 10 * (1 - sh) + 7 : 7, 'ink', k === 0 ? .9 * (1 - sh) + .1 : .6 - k * .08); }
    if (sh > 0 && sh < 1) { const x = lerp(cx - 140, cx, sh), y = lerp(PY - 26, cy + R + 40, sh) - Math.sin(sh * Math.PI) * 40; spark(g, x, y, 10, 'gold', .95); }
    T(g, '排队', cx - 360, PY + 40, 'tag', { a: .72 }); T(g, '上下车口', cx, PY + 40, 'tag', { al: 'center', col: c('gold', .9) }); T(g, '写完下车', cx + 380, PY + 40, 'tag', { al: 'right', a: .72 });
    const fl = ALL.some(e => [0, 12].some(o => { const d = t + o - e; return d >= 0 && d < 1; }));
    T(g, '立刻补上', cx - 140, PY - 66, 'body', { al: 'center', col: c('gold', fl ? .95 : .25) });
    T(g, '4 个座舱 = 4 条并发', 90, 360, 'body', { a: .8 }); T(g, '金色圈 = 这一位写了多少', 990, 360, 'note', { al: 'right', a: .62 });
  });

  /* ── P10-B 棱镜（重画） ── */
  const PX = 300, PY = 760, LR = 440, LA = i => (-54 + 108 * i / 63) * Math.PI / 180, CH = [[11, 40], [27, 58], [5, 33]];
  def('p10b', 7.5, M('10', '混合专家', '数学 · 粒子', '每个词元只选少数专家', '一束光进棱镜，分给 64 片镜片，只点亮两片', '一束光只点亮【两颗】镜片'), (g, t) => {
    const k = Math.floor(t / 2.5), u = (t % 2.5) / 2.5, ch = CH[k], fade = 1 - seg(u, .9, 1);
    const inb = ez.o3(seg(u, 0, .22));
    g.beginPath(); g.moveTo(90, PY); g.lineTo(lerp(90, PX - 30, inb), PY); glowStroke(g, 'ink', 2.6);
    for (let j = 0; j < 14; j++) { const x = lerp(90, PX - 30, ((t * 1.2 + j / 14) % 1)); spark(g, x, PY, 1.8, 'ink', .6); }
    T(g, '一个词元', 90, PY + 46, 'tag', { a: .8 });
    // 棱镜：玻璃渐变 + 发光边
    const tri = [[PX - 60, PY + 62], [PX + 50, PY], [PX - 60, PY - 62]];
    g.beginPath(); tri.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
    const pg = g.createLinearGradient(PX - 60, PY, PX + 50, PY); pg.addColorStop(0, c('ink', .02)); pg.addColorStop(1, c('ink', .12 + .1 * seg(u, .2, .3))); g.fillStyle = pg; g.fill(); glowStroke(g, 'ink', 1.4, .8);
    const fan = ez.o3(seg(u, .2, .4)), sel = ez.o3(seg(u, .34, .52));
    for (let i = 0; i < 64; i++) {
      const a = LA(i), x = PX + 50 + Math.cos(a) * LR, y = PY + Math.sin(a) * LR, on = ch.includes(i);
      if (fan > 0 && !on) ln(g, PX + 50, PY, lerp(PX + 50, x, fan), lerp(PY, y, fan), c('ink', .06 * fade), 1);
      const tw = .35 + .15 * Math.sin(t * 2 + i * .7);
      g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, 0, 3.5, 14, 0, 0, TAU); g.fillStyle = c(on && sel > 0 ? 'gold' : 'ink', on && sel > 0 ? .4 + .6 * sel * fade : tw); g.fill(); g.restore();
      if (on && sel > 0) {
        g.beginPath(); g.moveTo(PX + 50, PY); g.lineTo(lerp(PX + 50, x, sel), lerp(PY, y, sel)); glowStroke(g, 'gold', 2.2, fade);
        for (let j = 0; j < 10; j++) { const e = (t * .9 + j / 10) % 1; if (e < sel) spark(g, lerp(PX + 50, x, e), lerp(PY, y, e), 2, 'gold', .8 * fade); }
        spark(g, x, y, 10 * sel, 'gold', fade); halo(g, x, y, 90, 'gold', .4 * sel * fade);
        const mg = ez.io(seg(u, .56, .8)); if (mg > 0) { g.beginPath(); g.moveTo(x, y); g.lineTo(lerp(x, 940, mg), lerp(y, PY, mg)); glowStroke(g, 'gold', 1.6, fade); }
      }
    }
    if (seg(u, .76, .82) > 0) { spark(g, 940, PY, 10, 'gold', fade); circ(g, 940, PY, 18); g.strokeStyle = c('gold', .5 * fade); g.lineWidth = 1.5; g.stroke(); T(g, '合并输出', 940, PY + 54, 'tag', { al: 'center', col: c('gold', fade) }); }
    T(g, '64 个专家 · 激活 2 个', 90, 360, 'label'); T(g, '其余 62 个不参与', 90, 400, 'body', { a: .72 }); T(g, `第 ${k + 1} 个词元`, 990, 360, 'tag', { al: 'right', a: .72 });
  });
})();
