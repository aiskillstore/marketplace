(function () {
  const { c, cl, lerp, seg, ez, rng, T, TW, TAU, circ, rr, ln, glowStroke, halo, node, dash, def, spark } = K;
  const M = (n, name, kind, title, sub, cap, foot = '') => ({ kick: `${n} / ${name}`, kind, title, sub, cap, foot, page: `${n} / 13` });
  const SENT = ['好的', '，', '这段', '代码', '可以', '这样', '改'];

  /* ── P05-A 一次曝光 · 数学/粒子 ── 1,204 个短横铺成透视平面，一次全亮，再结晶成上方的 KV 面 */
  const COLS = 43, ROWS = 28; // 43 × 28 = 1,204
  const R5 = rng(5), DASH = []; for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) { if (DASH.length >= 1204) break; DASH.push([q, r, R5(), .5 + R5() * .9]); }
  const sheet = (q, r, y0, depth) => { const v = r / (ROWS - 1), w = lerp(300, 430, v), y = y0 + v * depth; return [540 + (q / (COLS - 1) * 2 - 1) * w, y, lerp(.7, 1.15, v)]; };
  def('p05a', 9, M('05', '预填充', '数学 · 粒子', '读题，是一次性算完的', '1,204 个词元铺成一张面，一次前向全部点亮', '读题像【一次曝光】，整段同时算完'), (g, t) => {
    const fill = seg(t, .2, 2.2), flash = seg(t, 2.5, 3.1), kv = seg(t, 3.2, 5.4), out = 1 - seg(t, 8.4, 9);
    T(g, '输入 · 1,204 个词元', 90, 760, 'tag', { a: .8, alpha: out });
    const nShow = Math.floor(fill * 1204);
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = out;
    for (let i = 0; i < nShow; i++) {
      const [q, r, w, len] = DASH[i], [x, y, s] = sheet(q, r, 800, 280);
      const fl = flash > 0 ? Math.max(0, 1 - Math.abs(flash - .3) * 2.2) : 0;
      const base = .35 + .2 * Math.sin(t * 2 + w * 9);
      g.fillStyle = fl > 0 ? c('gold', cl(base + fl)) : c('ink', base);
      g.fillRect(x - 5 * s * len, y - 1, 10 * s * len, 2 * s);
      // 结晶：每个词元升起一粒青色，落到上方 KV 面
      if (kv > 0) {
        const d = ez.io(seg(kv, w * .5, w * .5 + .5)), [kx, ky] = sheet(q, r, 400, 150);
        if (d > 0 && d < 1) { const px = lerp(x, kx, d), py = lerp(y, ky, d) - Math.sin(d * Math.PI) * 30; g.fillStyle = c('cyan', .7); g.fillRect(px - 1.2, py - 1.2, 2.4, 2.4); }
        if (d >= 1) { g.fillStyle = c('cyan', .45 + .25 * Math.sin(t * 3 + w * 12)); g.fillRect(kx - 3 * s, ky - 1, 6 * s, 2); }
      }
    }
    g.restore();
    if (flash > 0 && flash < 1) { const f = Math.sin(flash * Math.PI); halo(g, 540, 940, 560, 'gold', .3 * f); }
    T(g, '一次前向 · 整段并行', 540, 1150, 'label', { al: 'center', col: c('gold', seg(t, 2.6, 3) * out) });
    const ka = seg(t, 4.2, 4.8) * out; T(g, '产物 · KV 缓存', 90, 380, 'tag', { col: c('cyan', ka) }); T(g, '存下来，解码时复用', 990, 380, 'note', { al: 'right', a: .62, alpha: ka });
    // 首字：从平面中心升起
    const ft = ez.o3(seg(t, 5.6, 6.6));
    if (ft > 0) { const y = lerp(940, 640, ft); g.beginPath(); g.moveTo(540, 940); g.lineTo(540, y); glowStroke(g, 'gold', 1.6, .8 * out); node(g, 540, y, 'gold', 7); T(g, '好的', 574, y + 10, 'label', { col: c('gold', out * seg(t, 6.2, 6.6)) }); T(g, 'TTFT · 首字延迟', 574, y + 48, 'tag', { a: .72, alpha: out * seg(t, 6.4, 6.8) }); T(g, '之后进入解码，一个个往外写', 540, 1200, 'body', { al: 'center', alpha: out * seg(t, 6.8, 7.3) }); }
  });

  /* ── P05-B 宽口倾倒 · 数学/粒子 ── */
  const GR = (() => { const r = rng(55), a = []; for (let i = 0; i < 1204; i++) a.push([r(), r(), r()]); return a; })();
  def('p05b', 8, M('05', '预填充', '数学 · 粒子', '读题，是一次性算完的', '1,204 粒同时倒进宽口，算力一下吃满', '整段【一起倒进去】，算力一下吃满'), (g, t) => {
    const pour = seg(t, 1, 3.4), sett = seg(t, 3.4, 5), nx = ez.o3(seg(t, 5.6, 6.6)), out = 1 - seg(t, 7.4, 8);
    T(g, '1,204 个词元 · 一粒 = 一个词元', 90, 330, 'tag', { a: .8, alpha: out });
    // 宽口
    g.beginPath(); g.moveTo(180, 620); g.lineTo(400, 790); g.lineTo(400, 900); g.moveTo(900, 620); g.lineTo(680, 790); g.lineTo(680, 900); glowStroke(g, 'ink', 2, .6);
    // 算力条：24 根，跟着流量涨落
    const flow = Math.sin(seg(t, 1.3, 3.6) * Math.PI) ** .5;
    for (let k = 0; k < 24; k++) { const h = 8 + 92 * cl(flow * (.85 + .15 * Math.sin(t * 13 + k * 2.1))); g.fillStyle = c(flow > .8 ? 'red' : 'ink', .25 + .6 * flow); g.fillRect(416 + k * 10.5, 900 - h, 6, h); }
    T(g, '算力', 360, 890, 'tag', { al: 'right', a: .72 });
    T(g, '瓶颈在算力', 720, 890, 'body', { col: c('red', cl(flow * 1.4 - .4) * out) });
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = out;
    for (const [i, [a, b, w]] of GR.entries()) {
      const hx = 250 + a * 580, hy = 380 + b * 170 + Math.sin(t * 2 + i) * 2;
      const d = cl((pour - w * .35) / .65); let x, y, col = c('ink', .6);
      if (d <= 0) { x = hx; y = hy; }
      else if (d < 1) { const e = ez.i2(d); const tx = lerp(420, 660, a); x = lerp(hx, tx, ez.io(d)); y = lerp(hy, 960, e); col = c('ink', .8); }
      else { const s2 = cl((sett * 1.5 - w * .5)); x = lerp(420, 660, a) + (a - .5) * s2 * 300 + Math.sin(t * 1.3 + i) * 2 * s2; y = lerp(960, 1090 + b * 30, ez.o3(s2)); col = c('cyan', (.3 + .5 * s2) * (.75 + .25 * Math.sin(t * 3 + i * 1.7))); }
      g.fillStyle = col; g.fillRect(x - 1.3, y - 1.3, 2.6, 2.6);
    }
    g.restore();
    T(g, '落成 KV 缓存', 540, 1170, 'body', { al: 'center', col: c('cyan', seg(t, 4.4, 4.9) * out) });
    if (nx > 0) { g.save(); g.globalAlpha = nx * out; g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 400; i++) { const [a, b] = GR[i]; g.fillStyle = c('ink', .5); g.fillRect(250 + a * 580 - 1.2 + Math.sin(t * 2 + i) * 2, 380 + b * 170 - 1.2 - (1 - nx) * 60, 2.4, 2.4); } g.restore(); T(g, '下一段请求装进来', 990, 330, 'note', { al: 'right', a: .62, alpha: nx * out }); }
  });

  /* ── P06-A 翻笔记 · 隐喻场景 ── */
  const STEP6 = 1.2;
  def('p06a', 8.4, M('06', '解码', '隐喻场景', '写字，是一个一个往外蹦的', '每写一个词元，都把整本笔记从头翻一遍', '每写【一个】词元，都要把笔记翻一遍'), (g, t) => {
    const k = Math.floor(t / STEP6), u = (t % STEP6) / STEP6;
    // 笔记本（左）：书脊在 x=330
    const sx = 320, sy = 860, pw = 250;
    g.beginPath(); g.moveTo(sx - pw, sy); g.quadraticCurveTo(sx - pw / 2, sy + 18, sx, sy + 6); g.quadraticCurveTo(sx + pw / 2, sy + 18, sx + pw, sy); glowStroke(g, 'ink', 1.6, .5);
    const flip = seg(u, 0, .62);
    for (let p = 0; p < 18; p++) {
      const d = ez.io(cl(flip * 1.6 - p / 18 * .6)), ang = lerp(-.12, -Math.PI + .12, d) - p * .004;
      const lit = d > 0 && d < 1;
      g.beginPath(); g.moveTo(sx, sy + 6); const ex = sx + Math.cos(ang) * pw, ey = sy + 6 + Math.sin(ang) * pw * .95; g.quadraticCurveTo(sx + Math.cos(ang) * pw * .5, sy + 6 + Math.sin(ang) * pw * .5 - 20 * Math.sin(d * Math.PI), ex, ey);
      if (lit) glowStroke(g, 'cyan', 1.2, .8); else { g.strokeStyle = c('ink', .16); g.lineWidth = 1; g.stroke(); }
    }
    T(g, '翻一遍 · 读显存', sx, 960, 'label', { al: 'center', col: c('cyan', .5 + .5 * Math.sin(flip * Math.PI)) });
    T(g, '笔记 = 显存里的权重和 KV', sx, 1004, 'body', { al: 'center', a: .72 });
    // 稿纸（右）：每拍落一个词元
    const px = 620, py = 520;
    for (let r = 0; r < 3; r++) ln(g, px, py + 40 + r * 70, 990, py + 40 + r * 70, c('ink', .1), 1);
    let x = px, y = py + 30; for (let i = 0; i <= k && i < SENT.length; i++) { const a = i < k ? .92 : seg(u, .66, .9); if (x + TW(g, SENT[i], 'label') > 990) { x = px; y += 70; } T(g, SENT[i], x, y, 'label', { col: i === k ? c('gold', a) : c('ink', a) }); x += TW(g, SENT[i], 'label') + 4; }
    const pen = seg(u, .62, .95);
    if (pen > 0 && pen < 1) { const hx = x - 10 + Math.sin(pen * 30) * 4, hy = y - 8; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + 70, hy - 110); glowStroke(g, 'gold', 2.2); halo(g, hx, hy, 60, 'gold', .3); }
    T(g, '动笔 · 算力', 620, 960, 'label', { col: c('gold', .4 + .6 * Math.sin(pen * Math.PI)) });
    T(g, `第 ${Math.min(k + 1, 7)} 个词元：再翻一遍`, 620, 1004, 'body', { a: .72 });
    // 节拍刻度
    for (let i = 0; i < 7; i++) { const xx = 240 + i * 100; circ(g, xx, 1130, i === k ? 7 : 4); g.fillStyle = i < k ? c('ink', .6) : i === k ? c('gold') : c('ink', .2); g.fill(); }
    ln(g, 240, 1130, 840, 1130, c('ink', .12), 1);
  });

  /* ── P06-B 一步一个点 · 数学/粒子 ── 欧拉步式：一拍一跳，间隔均匀 = TPOT */
  const STEP = 1.1, NX = n => 170 + n * 115, NY = n => 760 - 210 * Math.sin(n / 7 * Math.PI * .95);
  def('p06b', 8.8, M('06', '解码', '数学 · 粒子', '写字，是一个一个往外蹦的', '一拍跳一步，每一步落下一个词元', '一拍一个词元，【拍子】就是 TPOT'), (g, t) => {
    // 理想轨迹（虚线）
    g.save(); dash(g, 4, 8); g.beginPath(); for (let n = 0; n <= 7; n += .05) g.lineTo(NX(n), NY(n)); g.strokeStyle = c('ink', .3); g.lineWidth = 1; g.stroke(); g.restore();
    const k = Math.min(7, Math.floor(t / STEP)), u = (t % STEP) / STEP, hop = ez.io(seg(u, 0, .45));
    const done = Math.min(k, 7);
    g.beginPath(); g.moveTo(NX(0), NY(0)); for (let n = 1; n <= done; n++) g.lineTo(NX(n), NY(n));
    if (k < 7) g.lineTo(lerp(NX(k), NX(k + 1), hop), lerp(NY(k), NY(k + 1), hop) - Math.sin(hop * Math.PI) * 26);
    glowStroke(g, 'gold', 2.4);
    for (let n = 0; n <= done; n++) { node(g, NX(n), NY(n), n === 0 ? 'ink' : 'gold', n === done ? 7 : 5, n === done); if (n > 0) T(g, SENT[n - 1], NX(n), NY(n) - 34, 'label', { al: 'center', col: n === done ? c('gold') : c('ink', .92) }); }
    if (k < 7) { const x = lerp(NX(k), NX(k + 1), hop), y = lerp(NY(k), NY(k + 1), hop) - Math.sin(hop * Math.PI) * 26; node(g, x, y, 'gold', 6, false); }
    { const b = (t * 2) % 1; circ(g, NX(done), NY(done), 10 + 26 * b); g.strokeStyle = c('gold', .6 * (1 - b)); g.lineWidth = 1.5; g.stroke(); }
    T(g, '读完题', NX(0), NY(0) + 44, 'tag', { al: 'center', a: .72 });
    // 时间轴：刻度均匀
    const ay = 960; ln(g, 150, ay, 990, ay, c('ink', .3), 1.5); T(g, '时间', 990, ay + 34, 'tag', { al: 'right', a: .62 });
    for (let n = 0; n <= 7; n++) { const on = n <= done; ln(g, NX(n), ay - 8, NX(n), ay + 8, c(on ? 'gold' : 'ink', on ? .9 : .25), 2); }
    const bk = Math.max(1, Math.min(done, 6)); if (done >= 1) { g.beginPath(); g.moveTo(NX(bk - 1), ay - 22); g.lineTo(NX(bk - 1), ay - 30); g.lineTo(NX(bk), ay - 30); g.lineTo(NX(bk), ay - 22); g.strokeStyle = c('gold', .8); g.lineWidth = 1.5; g.stroke(); T(g, 'TPOT', (NX(bk - 1) + NX(bk)) / 2, ay - 42, 'tag', { al: 'center', col: c('gold') }); }
    // KV：6 格起步，每拍 +1
    T(g, 'KV 缓存 · 每拍 +1', 150, 1050, 'tag', { col: c('cyan') });
    const cells = 6 + done; for (let i = 0; i < 13; i++) { const x = 150 + i * 64, on = i < cells, nw = i === cells - 1 && done > 0; rr(g, x, 1070, 52, 34, 4); if (on) { g.fillStyle = c('cyan', nw ? .85 * seg(u, .4, .7) + .15 : i < 6 ? .35 : .55); g.fill(); } else { g.strokeStyle = c('ink', .14); g.lineWidth = 1; g.stroke(); } }
    T(g, '输入留下的 6 格 + 每写一个词元多 1 格', 150, 1150, 'body', { a: .72 });
    if (t > 8.3) { g.fillStyle = `rgba(5,5,5,${seg(t, 8.3, 8.8)})`; g.fillRect(0, 290, 1080, 920); }
  });

  /* ── P07-A 只算新的那一截 · 数学/粒子（替换旧「铺路」） ──
     两束发光词元带：A 第一次来，热区扫过全长；算完的前缀结晶成青色缓存，
     垂直落到 B 的同一段；B 只有最后 32% 被加热。 */
  const X0 = 120, X1 = 960, SPL = X0 + (X1 - X0) * .68;
  function ribbon(g, y, t, colAt) {
    const NF = 17, fy = (f, x) => { const s = (x - X0) / (X1 - X0), env = 10 + 34 * Math.sin(Math.PI * (.08 + .84 * s)) ** .6; return y + (f / (NF - 1) * 2 - 1) * env + Math.sin(x * .011 + t * 1.4 + f * .9) * 3.5; };
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (let f = 0; f < NF; f++) {
      const edge = Math.abs(f / (NF - 1) * 2 - 1);
      for (let x = X0; x < X1; x += 10) { const [k, a] = colAt(x + 5); if (a <= 0) continue; g.beginPath(); g.moveTo(x, fy(f, x)); g.lineTo(x + 10, fy(f, x + 10)); g.strokeStyle = c(k, a * (.42 - .3 * edge)); g.lineWidth = 1.1; g.stroke(); }
    }
    // 中心亮芯
    for (let x = X0; x < X1; x += 10) { const [k, a] = colAt(x + 5); if (a <= 0) continue; g.beginPath(); g.moveTo(x, fy((NF - 1) / 2, x)); g.lineTo(x + 10, fy((NF - 1) / 2, x + 10)); g.strokeStyle = c(k, a * .12); g.lineWidth = 9; g.stroke(); g.strokeStyle = c(k, a * .9); g.lineWidth = 2.4; g.stroke(); }
    // 沿丝流动的粒子
    for (let i = 0; i < 70; i++) { const f = i % NF, x = X0 + ((i * 97.3 + t * 90 * (.6 + (i % 5) * .15)) % (X1 - X0)); const [k, a] = colAt(x); if (a <= 0) continue; circ(g, x, fy(f, x), 1.8); g.fillStyle = c(k, a * .9); g.fill(); }
    g.restore();
  }
  def('p07a', 10, M('07', 'KV 缓存', '数学 · 粒子', '算过的东西，不要算第二遍', '同样的前缀已经算过，第二次只算新的那一截', '算过的那一截，【不算第二遍】'), (g, t) => {
    const yA = 560, yB = 930, out = 1 - seg(t, 9.3, 9.9);
    const fA = X0 + (X1 - X0) * ez.io2(seg(t, .4, 3.4)), cool = seg(t, 3.6, 4.3), drop = seg(t, 4.3, 5.3), fB = SPL + (X1 - SPL) * ez.io2(seg(t, 5.5, 6.5));
    g.globalAlpha = out;
    T(g, '系统提示词', X0, yA - 92, 'tag', { a: .72 }); T(g, '历史对话', lerp(X0, SPL, .5), yA - 92, 'tag', { a: .72 }); T(g, '本轮问题', SPL + 12, yA - 92, 'tag', { a: .72 });
    for (const x of [X0, SPL, X1]) ln(g, x, yA - 78, x, yA - 62, c('ink', .3), 1.5);
    T(g, '请求 A · 第一次来', 90, 400, 'label'); g.globalCompositeOperation = 'lighter';
    ribbon(g, yA, t, x => x < fA ? (x < SPL && cool > 0 ? ['cyan', lerp(.7, .55, cool)] : ['gold', .75]) : ['ink', .2]);
    g.globalCompositeOperation = 'source-over';
    if (fA > X0 && fA < X1) { halo(g, fA, yA, 120, 'gold', .5); ln(g, fA, yA - 40, fA, yA + 40, c('hi', .9), 2); }
    // 缓存下落：青色细丝
    if (drop > 0) { g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 36; i++) { const x = X0 + (SPL - X0) * (i + .5) / 36, d = ez.io(cl(drop * 1.6 - (i % 7) * .08)); if (d <= 0) continue; const y = lerp(yA + 30, yB - 30, d); ln(g, x, Math.max(yA + 30, y - 60), x, y, c('cyan', .5 * (1 - seg(t, 6.2, 7))), 1); } g.restore(); }
    T(g, '请求 B · 前缀相同', 90, 770, 'label'); g.globalCompositeOperation = 'lighter';
    ribbon(g, yB, t, x => x < SPL ? ['cyan', .6 * ez.o3(cl(drop * 1.6 - .2))] : x < fB ? ['gold', .75] : ['ink', .2]);
    g.globalCompositeOperation = 'source-over';
    if (fB > SPL && fB < X1) { halo(g, fB, yB, 120, 'gold', .5); ln(g, fB, yB - 40, fB, yB + 40, c('hi', .9), 2); }
    // 底部计量：两条算量条
    const by = 1090; const mA = (fA - X0) / (X1 - X0), mB = (fB - SPL) / (X1 - X0);
    T(g, 'A', 90, by + 7, 'tag', { a: .72 }); g.fillStyle = c('ink', .08); g.fillRect(220, by - 6, 680, 12); g.fillStyle = c('gold', .85); g.fillRect(220, by - 6, 680 * mA, 12); T(g, 'B', 90, by + 57, 'tag', { a: .72 }); g.fillStyle = c('ink', .08); g.fillRect(220, by + 44, 680, 12); g.fillStyle = c('cyan', .5); g.fillRect(220, by + 44, 680 * .68 * ez.o3(cl(drop * 1.6 - .2)), 12); g.fillStyle = c('gold', .85); g.fillRect(220 + 680 * .68, by + 44, 680 * mB, 12);
    g.globalAlpha = 1;
  });

  /* ── P07-B 停车场 · 隐喻场景 ── */
  const CAR = (g, x, y, k, a, request) => {
    g.save(); g.globalAlpha *= a;
    rr(g, x - 39, y - 24, 78, 48, 9); K.fillLight(g, k, x - 39, y - 24, x + 39, y + 24, 1.25);
    g.strokeStyle = K.lightColor(k, .7, 'edge'); g.lineWidth = 1; g.stroke();
    g.fillStyle = 'rgba(5,5,5,.6)'; g.fillRect(x - 16, y - 16, 23, 32);
    spark(g, x + 39, y - 12, 3, k, .9 * a); spark(g, x + 39, y + 12, 3, k, .9 * a);
    if (request) T(g, request, x - 4, y + 7, 'tag', { al: 'center', col: c('ink') });
    g.restore();
  };
  def('p07b', 10, M('07', 'KV 缓存', '隐喻场景', '缓存按块停，不整排占位', '同一片车位：整排预留 vs 哪有空停哪', '按块停车，不再【整排占位】'), (g, t, _state, _scale, narrationTime = 17.816917 + t * 1.83) => {
    const LEFT = 66, CW = 118.5, RH = 113;
    const parked = [[1, 1], [2, 1], [5, 1], [0, 2], [3, 2], [6, 2], [7, 2]];
    const slot = (y0, q, r) => [LEFT + (q + .5) * CW, y0 + (r + .5) * RH];
    const carAt = (y0, q, r, color, progress) => {
      const [x, y] = slot(y0, q, r);
      CAR(g, x, y + (1 - progress) * 37, color, progress);
    };
    function allocate(y0, positions, color, request, start, spacing) {
      positions.forEach(([q, r], i) => {
        const elapsed = narrationTime - start - spacing * i;
        if (elapsed <= 0) return;
        const [x, y] = slot(y0, q, r);
        const select = seg(elapsed, 0, .22) * (1 - .84 * seg(elapsed, .50, .94));
        const arrival = ez.io(seg(elapsed, .15, .71));
        rr(g, x - 47, y - 48, 94, 96, 10);
        g.fillStyle = c(color, .13 * select); g.fill();
        g.strokeStyle = c(color, .90 * select); g.lineWidth = 2; g.stroke();
        if (arrival > 0) CAR(g, x, y + (1 - arrival) * 27, color, arrival, request);
      });
    }
    function lot(y0, label) {
      T(g, label, LEFT, y0 - 36, 'num');
      for (let r = 0; r < 3; r++) for (let q = 0; q <= 8; q++) {
        const x = LEFT + q * CW, y = y0 + r * RH;
        ln(g, x, y + 7, x, y + RH - 7, c('ink', .22), 2);
      }
      for (const [q, r] of parked) CAR(g, ...slot(y0, q, r), 'ink', .40);
    }
    // 上：整排预留
    const pRev = ez.io(seg(t, 4.55, 5.35));
    const blocked = ez.io(seg(t, 3.25, 3.86));
    const y1 = lerp(482 - 45 * blocked, 207, pRev);
    lot(y1, '传统 · 给一个请求预留一整排');
    g.save(); dash(g, 7, 7); rr(g, LEFT + 2, y1 + 8, CW * 8 - 4, RH - 16, 9);
    g.strokeStyle = c('cyan', .45); g.lineWidth = 2; g.stroke(); g.restore();
    for (let q = 0; q < 8; q++) {
      const [x, y] = slot(y1, q, 0);
      // The whole row is reserved until narration points out the actual five gaps.
      const inspect = narrationTime - 22.98 - (q - 3) * .15;
      const mark = q < 3 ? 0 : seg(inspect, .06, .43);
      rr(g, x - 47, y - 48, 94, 96, 10);
      g.fillStyle = c('cyan', lerp(.29, .015, mark)); g.fill();
      g.strokeStyle = c('cyan', lerp(.51, .12, mark)); g.lineWidth = 1.5; g.stroke();
      if (q < 3) {
        const arrived = ez.o3(seg(narrationTime, 17.72 + q * .07, 18.25 + q * .08));
        carAt(y1, q, 0, 'cyan', .5 + .5 * arrived);
        continue;
      }
      ln(g, x - 19, y - 19, x - 19 + 38 * mark, y - 19 + 38 * mark, c('red', .75 * mark), 2.5);
      ln(g, x + 19, y - 19, x + 19 - 38 * mark, y - 19 + 38 * mark, c('red', .75 * mark), 2.5);
    }
    // Trace the continuous reservation around the already colored row, up to the five-gap reveal.
    const reservation = seg(narrationTime, 18.20, 23.02);
    const span = CW * 8 - 4, traced = LEFT + 2 + span * reservation;
    const traceAlpha = 1 - .78 * seg(narrationTime, 23.02, 24.05);
    if (reservation > 0) {
      g.save();
      g.beginPath(); g.rect(LEFT - 6, y1, traced - LEFT + 10, RH); g.clip();
      rr(g, LEFT + 2, y1 + 8, span, RH - 16, 9);
      glowStroke(g, 'cyan', 2.1, traceAlpha);
      if (reservation < 1) {
        g.clip();
        const read = g.createLinearGradient(traced - 146, 0, traced + 8, 0);
        read.addColorStop(0, c('cyan', 0));
        read.addColorStop(.78, c('cyan', .29));
        read.addColorStop(1, c('cyan', .12));
        g.fillStyle = read; g.fillRect(traced - 146, y1 + 8, 154, RH - 16);
      }
      g.restore();
    }
    const bw = seg(t, 3, 5.2);
    if (bw > 0) {
      CAR(g, lerp(134, 947, bw), y1 + 376, 'gold', Math.min(seg(bw, 0, .1), 1 - seg(bw, .83, 1)));
      T(g, '请求 B 找不到连续空位', LEFT, y1 + 448, 'label', { col: c('gold', blocked) });
    }
    // 下：分页（先让观众看到上方 5 格浪费与 B 塞不进去，再揭晓按块分配）
    if (pRev > 0) {
      g.save(); g.globalAlpha *= pRev;
      const y2 = lerp(871, 785, pRev);
      lot(y2, '分页 · 按块分配，哪有空停哪');
      for (let q = 0; q < 3; q++) carAt(y2, q, 0, 'cyan', ez.o3(seg(t, 5.12 + q * .19, 5.85 + q * .19)));
      // Inspect noncontiguous free cells while introducing paging; place the blocks on the next cue.
      const requestB = [[3, 0], [4, 1], [6, 1], [7, 0]];
      const assignB = 29.478292, spacingB = .85;
      requestB.forEach(([q, r], i) => {
        const check = seg(narrationTime, 27.10 + .61 * i, 27.82 + .61 * i);
        const pending = 1 - seg(narrationTime, assignB + spacingB * i, assignB + spacingB * i + .30);
        if (check <= 0 || pending <= 0) return;
        const [x, y] = slot(y2, q, r);
        g.save(); g.beginPath(); g.rect(x - 49, y - 50, 98 * check, 100); g.clip();
        dash(g, 5, 5); rr(g, x - 47, y - 48, 94, 96, 10);
        g.strokeStyle = c('gold', lerp(.57, .30, check) * pending); g.lineWidth = 2; g.stroke();
        g.fillStyle = c('gold', .04 * pending); g.fill();
        g.restore();
      });
      // 两拍分别对应「哪里有空闲就使用哪里」与「能塞进更多请求」。
      allocate(y2, requestB, 'gold', 'B', assignB, spacingB);
      allocate(y2, [[5, 0], [7, 1], [4, 2], [0, 1]], 'ink', 'C', 33.226958, .65);
      g.restore();
    }
    g.globalAlpha = 1;
  });
})();
