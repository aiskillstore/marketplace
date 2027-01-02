(function () {
  const { c, cl, lerp, seg, ez, rng, T, TW, TAU, circ, rr, ln, glowStroke, halo, node, dash, def, spark } = K;
  const M = (n, name, kind, title, sub, cap, foot = '') => ({ kick: `${n} / ${name}`, kind, title, sub, cap, foot, page: `${n} / 13` });

  /* ── P08-A 摩天轮 · 隐喻场景 ── 4 个座舱 = 4 条并发；座舱到底部时，写完的人下车、队首立刻补上 */
  const REV = 4, SW = [[1, 1, 1], [0, 0, 1], [0, 1, 1], [1, 0, 1]];
  const cross = i => [0, 1, 2].map(k => ((4 * k - i) % 12 + 12) % 12).sort((a, b) => a - b);
  def('p08a', 12, M('08', '连续批处理', '隐喻场景', '有人写完，新的立刻补上', '摩天轮的座舱从不空着转', '谁坐完谁下，【下一位立刻补上】'), (g, t) => {
    const cx = 540, cy = 740, R = 300;
    circ(g, cx, cy, R); glowStroke(g, 'ink', 1.6, .5); circ(g, cx, cy, R - 16); g.strokeStyle = c('ink', .12); g.lineWidth = 1; g.stroke();
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU + t / REV * TAU; ln(g, cx, cy, cx + Math.cos(a) * (R - 16), cy + Math.sin(a) * (R - 16), c('ink', .1), 1); }
    node(g, cx, cy, 'ink', 8);
    ln(g, cx - 120, cy + R + 60, cx + 120, cy + R + 60, c('ink', .4), 2); ln(g, cx, cy, cx - 90, cy + R + 60, c('ink', .18), 1.5); ln(g, cx, cy, cx + 90, cy + R + 60, c('ink', .18), 1.5);
    T(g, '上下车口', cx, cy + R + 96, 'tag', { al: 'center', a: .72 });
    let swaps = 0;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 2 + TAU * (t / REV + i / 4), x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R + 30;
      ln(g, cx + Math.cos(a) * R, cy + Math.sin(a) * R, x, y - 26, c('ink', .5), 1.5);
      rr(g, x - 34, y - 26, 68, 52, 10); g.fillStyle = '#050505'; g.fill(); g.strokeStyle = c('ink', .7); g.lineWidth = 1.8; g.stroke();
      // 这位乘客已坐了多久 / 需要坐多久
      const cs = cross(i), sw = cs.filter((_, k) => SW[i][[0, 1, 2].find(q => ((4 * q - i) % 12 + 12) % 12 === cs[k])]);
      const evs = sw.length ? sw : [0]; let last = -1e9, next = 1e9;
      for (const e of evs) for (const o of [-12, 0, 12]) { const v = e + o; if (v <= t && v > last) last = v; if (v > t && v < next) next = v; }
      const pr = (t - last) / (next - last), fresh = t - last < 1;
      circ(g, x, y, 15); g.fillStyle = c(fresh ? 'gold' : 'ink', .95); g.fill(); if (fresh) halo(g, x, y, 70, 'gold', .4 * (1 - (t - last)));
      g.beginPath(); g.arc(x, y, 22, -Math.PI / 2, -Math.PI / 2 + pr * TAU); g.strokeStyle = c('gold', .9); g.lineWidth = 2.4; g.stroke();
      if (t - last < .9) swaps++;
      // 下车
      const dl = t - last; if (dl >= 0 && dl < 1.4 && last > -1e8) { const d = ez.o2(seg(dl, 0, 1.4)); circ(g, lerp(cx, cx + 380, d), cy + R + 44, 12); g.fillStyle = c('ink', .7 * (1 - d)); g.fill(); }
    }
    // 排队
    const recent = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].filter(e => { for (let i = 0; i < 4; i++) if (cross(i).includes(e) && SW[i][[0, 1, 2].find(q => ((4 * q - i) % 12 + 12) % 12 === e)]) return true; return false; });
    let sh = 0; for (const e of recent) { const d = t - e; if (d >= 0 && d < .8) sh = ez.io(d / .8); }
    for (let k = 0; k < 4; k++) { const x = cx - 150 - k * 46 + sh * 46; circ(g, x, cy + R + 44, 12); g.fillStyle = c('ink', k === 0 ? .9 * (1 - sh) + .1 : .55); g.fill(); }
    T(g, '排队', cx - 330, cy + R + 96, 'tag', { al: 'center', a: .72 }); T(g, '写完下车', cx + 330, cy + R + 96, 'tag', { al: 'center', a: .72 });
     
    
  });

  /* ── P08-B 织布 · 隐喻场景 ── */
  const STA = [[13, 6, 9, 4, 11, 13, 7, 10], [5, 12, 8, 12, 3, 9, 12, 6]];
  const CON = [[13, 12], [6, 9, 10], [9, 8, 8], [4, 12, 9], [11, 3, 11], [13, 12], [7, 12, 6], [10, 6, 9]];
  const staCell = (col, r) => { r = ((r % 25) + 25) % 25; const b = r < 13 ? 0 : 1, rr2 = b ? r - 13 : r; return rr2 < STA[b][col] ? { s: rr2 === 0 } : null; };
  const conCell = (col, r) => { r = ((r % 25) + 25) % 25; let acc = 0; for (const L of CON[col]) { if (r < acc + L) return { s: r === acc }; acc += L; } return null; };
  const ROW = .4, RH = 47, NR = 20;
  function loom(g, x0, w, t, cell, lbl, k) {
    const top = 181, bottom = top + NR * RH;
    const cw = w / 8, s = t / ROW, base = Math.floor(s), fr = s - base;
    T(g, lbl, x0 + w / 2, top - 39, 'num', { al: 'center' });
    g.save(); g.beginPath(); g.rect(x0 - 4, top, w + 8, NR * RH); g.clip();
    for (let q = 0; q < 8; q++) ln(g, x0 + q * cw + cw / 2, top, x0 + q * cw + cw / 2, bottom, c('ink', .12), 1);
    for (let j = 0; j < NR + 1; j++) {
      const r = base - j, age = j + fr, y = bottom - age * RH;
      for (let q = 0; q < 8; q++) {
        const cc = cell(q, r), x = x0 + q * cw + 4;
        if (!cc) { if (k === 'sta') ln(g, x0 + q * cw + cw / 2, y, x0 + q * cw + cw / 2, y + RH, c('red', .55), 1.5); continue; }
        const needsReplacement = k === 'con' && cc.s;
        const fill = needsReplacement ? ez.io(seg(age, .85, 1.65)) : 1;
        const hot = cc.s ? 1 - seg(age, needsReplacement ? 1.65 : 0, 4.3) : 0;
        const cellW = cw - 8, cellH = RH - 12;
        rr(g, x, y + 6, cellW, cellH, 6);
        if (fill < 1) {
          // Make the newly open slot visible while it is still empty.
          g.strokeStyle = c('ink', .44 * (1 - fill)); g.lineWidth = 1.25; g.stroke();
          if (fill === 0) continue;
          const inset = (1 - fill) * 8;
          rr(g, x + inset, y + 6 + inset, cellW - 2 * inset, cellH - 2 * inset, 6);
        }
        if (hot < 1) {
          K.fillLight(g, 'ink', x, y + 6, x + cellW, y + 6 + cellH, (.65 + ((q + r) % 2) * .08) * (1 - hot));
          g.strokeStyle = K.lightColor('ink', .22 * (1 - hot), 'edge'); g.lineWidth = .7; g.stroke();
        }
        if (hot > 0) {
          K.fillLight(g, 'gold', x, y + 6, x + cellW, y + 6 + cellH, (1.2 * hot) * fill);
          g.strokeStyle = K.lightColor('gold', .75 * hot * fill, 'edge'); g.lineWidth = .7; g.stroke();
        }
      }
    }
    g.restore();
    // 梭子扫过最下面一行
    const sx = x0 + (base % 2 ? 1 - fr : fr) * w;
    ln(g, x0, bottom + 20, x0 + w, bottom + 20, c('ink', .25), 1.4);
    K.jewelSpark(g, sx, bottom + 20, 4.7, 'gold');
  }
  def('p08b', 10, M('08', '连续批处理', '隐喻场景', '有人写完，新的立刻补上', '两台织机：等整批 vs 谁写完谁补', '布上没有【空洞】，卡就没闲着'), (g, t, _state, _scale, narrationTime = t) => {
    // The first loom owns the center until the second needs space.
    const pair = ez.io(seg(t, 3.87, 4.58)), x = lerp(217, 64, pair), w = lerp(646, 430, pair);
    // Keep the rows moving at a constant speed across all narration retiming anchors.
    loom(g, x, w, narrationTime, staCell, '等整批写完再换', 'sta');
    if (pair > 0) {
      const aperture = lerp(1022, 580, pair);
      g.save(); g.globalAlpha *= ez.o3(seg(pair, .15, 1));
      g.beginPath(); g.rect(aperture, 0, 1040 - aperture, 1180); g.clip();
      loom(g, 586, 430, narrationTime, conCell, '谁写完谁补', 'con');
      g.restore();
    }
  });

  /* ── P09-A 分道 · 隐喻场景 ── */
  function road(g, y, w, t) { ln(g, 90, y - w / 2, 990, y - w / 2, c('ink', .35), 1.5); ln(g, 90, y + w / 2, 990, y + w / 2, c('ink', .35), 1.5); g.save(); dash(g, 18, 18); g.lineDashOffset = -t * 60; ln(g, 90, y, 990, y, c('ink', .12), 1.5); g.restore(); }
  const TRUCK = (g, x, y) => { rr(g, x - 110, y - 26, 220, 52, 6); g.fillStyle = c('gold', .16); g.fill(); g.strokeStyle = c('gold', .9); g.lineWidth = 2; g.stroke(); T(g, '读题', x, y + 7, 'tag', { al: 'center', col: c('gold') }); halo(g, x + 110, y, 60, 'gold', .2); };
  const BIKE = (g, x, y, a = 1) => { circ(g, x, y, 7); g.fillStyle = c('cyan', a); g.fill(); halo(g, x, y, 26, 'cyan', .25 * a); };
  def('p09a', 8, M('09', 'PD 分离', '隐喻场景', '读题和写字，交给不同的机器', '同一条路上互相抢；分开之后各走各的道', '读题和写字【分道走】，谁也不堵谁'), (g, t) => {
    // 上：混行
    const y1 = 470; T(g, '放在一起 · 互相抢', 90, 380, 'label'); road(g, y1, 90, t);
    const tx = 90 + ((t / 8) * 1300 % 1300) - 150; TRUCK(g, tx, y1);
    for (let i = 0; i < 6; i++) { let x = 120 + ((t * 120 + i * 150) % 900); const block = x > tx - 140 && x < tx + 120; if (x > tx - 140 && x < tx + 130) x = tx - 132 - (5 - i) * 0; BIKE(g, Math.min(x, 980), y1 + (block ? 0 : 0), block ? .5 : 1); }
    const jam = (tx > 150 && tx < 900); 
    // 下：分道
    const yP = 760, yD = 960; T(g, '分开之后 · 各走各的道', 90, 670, 'label');
    road(g, yP, 80, t); road(g, yD, 80, t);
    const tx2 = 90 + ((t / 8) * 1300 % 1300) - 150; TRUCK(g, tx2, yP);
    for (let i = 0; i < 7; i++) { const x = 100 + ((t * 130 + i * 128) % 890); BIKE(g, x, yD); }
    T(g, '读题 · Prefill · 吃算力 · 管 TTFT', 90, yP + 72, 'body', { col: c('gold', .9) });
    T(g, '写字 · Decode · 吃显存带宽 · 管 TPOT', 90, yD + 72, 'body', { col: c('cyan', .95) });
    // KV 交接：货车尾部落下一束青线到下层
    const hx = tx2 + 110; if (hx > 120 && hx < 980) { const u = (t * 1.5) % 1; g.beginPath(); g.moveTo(hx, yP + 26); g.lineTo(hx, lerp(yP + 26, yD - 30, u)); glowStroke(g, 'cyan', 1.4, .8 * (1 - u)); T(g, 'KV 交接', hx + 16, (yP + yD) / 2 + 6, 'tag', { col: c('cyan', .85) }); }
  });

  /* ── P09-B 排版分家 · 精致图示 ── 时间轴：同机时读题块把写字的节拍打断；分机后节拍均匀 */
  const SEN = ['好的', '，', '这段', '代码', '可以', '这样', '改', '。'];
  def('p09b', 8, M('09', 'PD 分离', '精致图示', '读题和写字，交给不同的机器', '时间轴上看：一台机器时写字被打断，分开后节拍均匀', '拆开之后，【各按各的节奏】'), (g, t) => {
    const X0 = 180, X1 = 960, sp = (X1 - X0) / 8, play = X0 + (X1 - X0) * (t / 8);
    // 上：同一台机器
    
    const y1 = 450; ln(g, X0, y1, X1, y1, c('ink', .2), 1.5); T(g, '同机', 90, y1 + 7, 'tag', { a: .72 });
    const blocks = [[1.8, 3.2], [5.2, 6.4]], inB = s => blocks.some(([a, b]) => s >= a && s < b);
    for (const [a, b] of blocks) { const xa = X0 + (X1 - X0) * a / 8, xb = X0 + (X1 - X0) * b / 8, vis = cl((play - xa) / (xb - xa)); if (vis > 0) { rr(g, xa, y1 - 22, (xb - xa) * vis, 44, 4); g.fillStyle = c('gold', .2); g.fill(); g.strokeStyle = c('gold', .9); g.lineWidth = 1.5; g.stroke(); if (vis > .5) T(g, '读题', (xa + xb) / 2, y1 + 7, 'tag', { al: 'center', col: c('gold') }); } }
    // 同机的写字节拍：跳过读题块
    let ticks1 = [], s = .3; while (s < 8) { if (!inB(s)) ticks1.push(s); s += .55; while (inB(s)) s += .05; }
    for (const q of ticks1) { const x = X0 + (X1 - X0) * q / 8; if (x > play) break; ln(g, x, y1 - 14, x, y1 + 14, c('cyan', .9), 2.4); spark(g, x, y1, 2.5, 'cyan', .6); }
    for (const [a, b] of blocks) { const xa = X0 + (X1 - X0) * a / 8;  }
    // 下：两台机器
    const yP = 680, yD = 800; T(g, '分开之后', 90, 600, 'body', { a: .8 });
    ln(g, X0, yP, X1, yP, c('ink', .2), 1.5); ln(g, X0, yD, X1, yD, c('ink', .2), 1.5);
    T(g, 'Prefill', 90, yP - 4, 'tag', { col: c('gold') }); T(g, '机器', 90, yP + 22, 'tag', { a: .72 });
    T(g, 'Decode', 90, yD - 4, 'tag', { col: c('cyan') }); T(g, '机器', 90, yD + 22, 'tag', { a: .72 });
    for (const [a, b] of blocks) { const xa = X0 + (X1 - X0) * a / 8, xb = X0 + (X1 - X0) * b / 8, vis = cl((play - xa) / (xb - xa)); if (vis > 0) { rr(g, xa, yP - 22, (xb - xa) * vis, 44, 4); g.fillStyle = c('gold', .2); g.fill(); g.strokeStyle = c('gold', .9); g.lineWidth = 1.5; g.stroke(); if (vis > .5) T(g, '整块盖', (xa + xb) / 2, yP + 7, 'tag', { al: 'center', col: c('gold') }); } if (vis >= 1) { g.save(); dash(g, 3, 5); ln(g, xb, yP + 22, xb, yD - 16, c('cyan', .6), 1.5); g.restore(); } }
    for (let q = .3; q < 8; q += .4) { const x = X0 + (X1 - X0) * q / 8; if (x > play) break; ln(g, x, yD - 14, x, yD + 14, c('cyan', .9), 2.4); spark(g, x, yD, 2.5, 'cyan', .6); }
    T(g, '一个个打', X1, yD + 54, 'note', { al: 'right', col: c('cyan', .9) });
    // 播放头
    g.beginPath(); g.moveTo(play, 410); g.lineTo(play, 830); glowStroke(g, 'ink', 1, .5); spark(g, play, 410, 5, 'ink');
    // 屏幕上的出字：上面卡顿，下面均匀
    const n1 = ticks1.filter(q => X0 + (X1 - X0) * q / 8 <= play).length, n2 = Math.floor(Math.max(0, t - .3) / .4) + (t >= .3 ? 1 : 0);
    const line = (n, y, lbl, k) => { T(g, lbl, 90, y, 'tag', { a: .72 }); let x = 260; for (let i = 0; i < Math.min(n, 8); i++) { T(g, SEN[i], x, y, 'label', { col: i === Math.min(n, 8) - 1 ? c(k) : c('ink', .9) }); x += TW(g, SEN[i], 'label'); } if (Math.floor(t * 4) % 2 === 0) ln(g, x + 4, y - 26, x + 4, y + 4, c(k, .9), 2); };
    line(n1, 990, '同机出字', 'red'); line(Math.min(n2, 8), 1080, '分机出字', 'cyan');
    if (t > 7.5) { g.fillStyle = `rgba(5,5,5,${seg(t, 7.5, 8)})`; g.fillRect(0, 290, 1080, 920); }
  });

  /* ── P10-A 分诊 · 精致图示（改：一条街，四栋楼，一座天桥） ── */
  const BX = [72, 314, 556, 798], BW = 210, BT = 340, BB = 1055;
  const door = (b, k) => [BX[b] + 33 + (k % 4) * 48, BT + 98 + Math.floor(k / 4) * 170];
  // 一个词元只挂 4 个号：号散在不同楼；有的词元会把两个号挂进同一栋楼
  const PICK = [
    [[0, 5], [1, 7], [2, 10], [3, 2]],
    [[1, 2], [1, 13], [2, 6], [3, 9]],
    [[0, 11], [2, 3], [3, 6], [3, 14]],
  ];
  def('p10a', 9, M('10', '混合专家', '精致图示', '每个词元只挂四个号', '四栋楼共 64 个专科门诊，一座天桥连起来', '只挂四个号，但要【跨楼跑腿】'), (g, t) => {
    // 号晚半拍入场：让「只激活少数几位专家」这句正落在四个号同时亮起的一刻
    const PH = .9, t2 = t + PH;
    const k = Math.floor(t2 / 3) % 3, u = (t2 % 3) / 3, P = PICK[k];
    // 天桥
    const sy = 263; g.beginPath(); g.moveTo(72, sy); g.lineTo(1008, sy); glowStroke(g, 'ink', 1.4, .4);
    for (let b = 0; b < 4; b++) { ln(g, BX[b] + BW / 2, sy, BX[b] + BW / 2, BT, c('ink', .25), 1.5); rr(g, BX[b], BT, BW, BB - BT, 6); g.strokeStyle = c('ink', .4); g.lineWidth = 1.5; g.stroke(); T(g, `卡 ${b+1}`, BX[b] + BW / 2, BB + 44, 'sub', { al: 'center', a: .78 }); }
    for (let b = 0; b < 4; b++) for (let d = 0; d < 16; d++) { const [x, y] = door(b, d), on = P.some(([pb, pd]) => pb === b && pd === d); const lit = on ? seg(u, .38, .48) * (1 - seg(u, .7, .8)) * (.8 + .2 * Math.sin(t * 9)) : 0; rr(g, x - 17, y - 37, 34, 74, 5); K.fillLight(g,lit>0?'gold':'ink',x-17,y-37,x+17,y+37,lit>0?.65+.55*lit:.33); g.strokeStyle = c('ink', .25); g.lineWidth = 1; g.stroke(); if (lit > 0) halo(g, x, y, 58, 'gold', .34 * lit); }
    // 分诊台
    node(g, 110, sy, 'gold', 8); T(g, '分诊', 110, sy - 34, 'tag', { al: 'center', col: c('gold') });
    // 四个号：一个词元同时派出四张号，沿天桥走到各自的楼，再下到门口；然后回到汇合点
    for (const [j, [pb, pd]] of P.entries()) {
      const [dx, dy] = door(pb, pd), bx = BX[pb] + BW / 2;
      const pts = [[110, sy], [bx, sy], [bx, dy], [dx, dy]];
      const go = seg(u, .05 + j * .028, .4 + j * .028), back = seg(u, .72 + j * .02, .96 + j * .02);
      const path = (p) => { const L = [Math.abs(pts[1][0] - pts[0][0]), Math.abs(pts[2][1] - pts[1][1]), Math.abs(pts[3][0] - pts[2][0])], tot = L[0] + L[1] + L[2]; let d = p * tot; for (let s = 0; s < 3; s++) { if (d <= L[s] || s === 2) { const f = L[s] ? cl(d / L[s]) : 1; return [lerp(pts[s][0], pts[s + 1][0], f), lerp(pts[s][1], pts[s + 1][1], f)]; } d -= L[s]; } };
      g.beginPath(); for (let p = 0; p <= go; p += .02) { const [x, y] = path(p); p ? g.lineTo(x, y) : g.moveTo(x, y); } glowStroke(g, 'gold', 1.6, .8 * (1 - back));
      if (go < 1 || back <= 0) { const [x, y] = path(go); spark(g, x, y, 7, 'gold'); }
      // 回程沿原路退回分诊：四张号一起跑腿，才看得出跨楼来回的通信开销
      if (back > 0) {
        const p = ez.io(back), s0 = 1 - p;
        g.save(); dash(g, 5, 6); g.beginPath();
        for (let q = s0; q < 1; q += .02) { const [x, y] = path(q); q === s0 ? g.moveTo(x, y) : g.lineTo(x, y); }
        const [ex, ey] = path(1); g.lineTo(ex, ey);
        g.strokeStyle = c('red', .62); g.lineWidth = 1.5; g.stroke(); g.restore();
        const [rx, ry] = path(s0); node(g, rx, ry, 'gold', 5, false);
      }
    }
    { const b = (t * 1.6) % 1; circ(g, 110, sy, 8 + 24 * b); g.strokeStyle = c('gold', .6 * (1 - b)); g.lineWidth = 1.5; g.stroke(); }
  });

  /* ── P10-B 棱镜 · 数学/粒子 ── */
  const PX = 330, PY = 760, LR = 420, LA = i => (-52 + 104 * i / 63) * Math.PI / 180;
  const CH = [[11, 40], [27, 58], [5, 33]];
  def('p10b', 7.5, M('10', '混合专家', '数学 · 粒子', '每个词元只选少数专家', '一束光进棱镜，只点亮其中两片', '一束光只点亮【两颗】镜片'), (g, t) => {
    const k = Math.floor(t / 2.5), u = (t % 2.5) / 2.5, ch = CH[k];
    const inb = ez.o3(seg(u, 0, .25));
    g.beginPath(); g.moveTo(100, PY); g.lineTo(lerp(100, PX - 40, inb), PY); glowStroke(g, 'ink', 2.4);
    node(g, 100, PY, 'ink', 6, false); T(g, '一个词元', 100, PY + 44, 'tag', { a: .8 });
    g.beginPath(); g.moveTo(PX - 50, PY + 50); g.lineTo(PX + 40, PY); g.lineTo(PX - 50, PY - 50); g.closePath(); g.fillStyle = c('ink', .04); g.fill(); glowStroke(g, 'ink', 1.6, .7);
    const fan = seg(u, .22, .4), sel = seg(u, .35, .5), fade = 1 - seg(u, .88, 1);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 64; i++) {
      const a = LA(i), x = PX + Math.cos(a) * LR, y = PY + Math.sin(a) * LR, on = ch.includes(i);
      if (fan > 0) ln(g, PX + 40, PY, lerp(PX + 40, x, fan), lerp(PY, y, fan), c('ink', on ? 0 : .07), 1);
      g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, 0, 4, 15, 0, 0, TAU); g.fillStyle = c(on && sel > 0 ? 'gold' : 'ink', on && sel > 0 ? .3 + .7 * sel * fade : .42 + .1 * Math.sin(t * 2 + i)); g.fill(); g.restore();
      if (on && sel > 0) { g.beginPath(); g.moveTo(PX + 40, PY); g.lineTo(lerp(PX + 40, x, ez.o3(sel)), lerp(PY, y, ez.o3(sel))); glowStroke(g, 'gold', 2, fade); halo(g, x, y, 70, 'gold', .4 * sel * fade);
        const mg = seg(u, .55, .8); if (mg > 0) { g.beginPath(); g.moveTo(x, y); g.lineTo(lerp(x, 900, ez.io(mg)), lerp(y, PY, ez.io(mg))); glowStroke(g, 'gold', 1.6, fade); } }
    }
    g.restore();
    const mg = seg(u, .75, .82); if (mg > 0) { node(g, 900, PY, 'gold', 8); T(g, '合并输出', 900, PY + 50, 'tag', { al: 'center', col: c('gold', fade) }); }
    
    
    T(g, `第 ${k + 1} 个词元`, 990, 360, 'tag', { al: 'right', a: .72 });
  });
})();
