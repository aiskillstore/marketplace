/* 换画面 · 定稿合成新增镜头（2026-11-11）
   p03p 整理输入 · p06o 解码油画 · p06t 三件事 · p07t KV 塔（单塔）· p09t PD 分离塔 · p10l 负载堆叠
   颜色、字号只用 kit.js 里的规范。 */
(function () {
  const { c, T, TW, ln, glowStroke, halo, node, spark, seg, ez, cl, lerp, rng, TAU, circ, rr, dash, def } = K;
  const M = (n, name, kind, title, sub, cap, foot = '') => ({ kick: `${n} / ${name}`, kind, title, sub, cap, foot, page: `${n} / 13` });

  /* ─────────── 分层透明塔（来自 P07-A 的画法，参数化） ─────────── */
  function slab(g, cx, by, i, k, a, glow, o) {
    const hw = o.hw, hd = o.hd, th = o.th, sh = o.sh, tt = o.t || 0;
    a *= .82 + .18 * Math.sin(tt * 2.6 - i * .5);
    const y = by - i * sh;
    const top = y - th;
    const emissive = k === 'cyan' || k === 'gold';
    g.beginPath(); g.moveTo(cx - hw, top); g.lineTo(cx, top - hd); g.lineTo(cx + hw, top); g.lineTo(cx, top + hd); g.closePath();
    const face = g.createLinearGradient(cx - hw, top - hd, cx + hw, top + hd);
    face.addColorStop(0, c(k, .12 * a + .07 * glow));
    face.addColorStop(.44, c(k, .053 * a + .05 * glow));
    face.addColorStop(1, c(k, .115 * a + .07 * glow));
    g.fillStyle = face; g.fill();
    K.filamentStroke(g, k, 1.23, (emissive ? .78 : .60) * a + .25 * glow);
    K.slabFilaments(g, cx, top, hw, hd, i, k, a, glow, tt);

    g.beginPath(); g.moveTo(cx - hw, top); g.lineTo(cx, top + hd); g.lineTo(cx + hw, top); g.lineTo(cx + hw, y); g.lineTo(cx, y + hd); g.lineTo(cx - hw, y); g.closePath();
    const side = g.createLinearGradient(cx - hw, y, cx + hw, y);
    side.addColorStop(0, c(k, .093 * a + .055 * glow));
    side.addColorStop(.55, c(k, .067 * a + .055 * glow));
    side.addColorStop(1, c(k, .037 * a + .055 * glow));
    g.fillStyle = side; g.fill();
    g.beginPath(); g.moveTo(cx - hw, top); g.lineTo(cx - hw, y); g.lineTo(cx, y + hd); g.lineTo(cx + hw, y); g.lineTo(cx + hw, top);
    K.filamentStroke(g, k, 1.12, (emissive ? .69 : .51) * a + .25 * glow);
    if (glow > 0) halo(g, cx, y, hw * .70, k, .071 * glow);
  }
  // 竖向刻度括号
  function brk(g, x, y0, y1, k, l1, l2, al) {
    const dx = al === 'right' ? 10 : -10;
    ln(g, x, y0, x, y1, c(k, .7), 1.5); ln(g, x, y0, x + dx, y0, c(k, .7), 1.5); ln(g, x, y1, x + dx, y1, c(k, .7), 1.5);
    const xm = x - dx * 1.6; T(g, l1, xm, (y0 + y1) / 2 - 2, 'tag', { al, col: c(k) }); if (l2) T(g, l2, xm, (y0 + y1) / 2 + 26, 'tag', { al, col: c(k, .8) });
  }
  const TOK = ['好的', '，', '这段', '代码', '可以', '这样', '改'];

  /* ── P07-1 · KV 塔：一层一层往上长 ──
     输入一次算完存成青色层；之后每个新词元：先自下而上读一遍已存的层（青光扫过），只在顶上算一层（金）。
     左边小塔：不存缓存，每个词都从底重算一遍（红）。 */
  def('p07t', 10, M('07', 'KV 缓存', '数学 · 几何', '前面算过的，存成一层层', '每生成一个词元，只在顶上加一层；下面的直接读', '前面保存的中间结果，就是【KV Cache】', '示意 · 层数非实测'), (g, t) => {
    // 两塔宽度不同，按共同外框居中：左边界 145、右边界 935，中线为 540。
    const MX = 751, O = { hw: 184, hd: 53, th: 18, sh: 61, t };
    const GX = 271, GO = { hw: 126, hd: 38, th: 13, sh: 39, t };
    const NIN = 8, STEP = 1.32, S0 = 1.9;
    const pre = .28 + .72 * seg(t, 0, .85), cool = seg(t, 1.0, 1.6);
    const step = t < S0 ? -1 : Math.min(5, Math.floor((t - S0) / STEP)), u = t < S0 ? 0 : cl((t - S0 - Math.max(0, step) * STEP) / STEP);
    const done = t < S0 ? 0 : step + (u > .85 ? 1 : 0); // 已落定的新层数
    const BY = 767 + 128 * ez.io(pre) + 168 * seg(Math.max(0, step + u), 0, 5.7);
    // 开场：一束光落到塔顶（从塔顶上方一小段淡入，避免拉成横跨画面的长线）
    if (t < 1.6) {
      const fy = ez.o3(cl(t / 1.2));
      const topY = BY - NIN * O.sh - 46, yy = lerp(topY, BY, fy);
      g.save(); g.globalCompositeOperation = 'lighter';
      const span = Math.max(1, yy - topY);
      for (let k = 0; k < 4; k++) {
        const a0 = topY + span * k / 4, a1 = topY + span * (k + 1) / 4;
        g.beginPath(); g.moveTo(MX, a0); g.lineTo(MX, a1);
        K.filamentStroke(g, 'gold', 1.25, .46 * (1 - fy * .35) * (.2 + .8 * k / 4));
      }
      halo(g, MX, yy, 115, 'gold', .12 * (1 - fy * .5));
      K.jewelSpark(g, MX, yy, 3.8, 'gold', .9 * (1 - fy * .3));
      g.restore();
    }
    const nTop = NIN + done;
    // 主塔：输入层
    for (let i = 0; i < NIN; i++) {
      const f = ez.o3(cl(pre * 1.3 - i * .04)); if (f <= 0) continue;
      let k = cool > i / NIN * .8 ? 'cyan' : 'gold', glow = cool < 1 ? (1 - cool) * .8 * f : 0;
      if (step >= 0 && u < .45) { const band = ez.io(u / .45) * (nTop + .5); glow = Math.max(glow, cl(1 - Math.abs(band - i) / 1.4) * .9); }
      slab(g, MX, BY, i, k, f, glow, O);
    }
    // 主塔：新词元层
    for (let j = 0; j < 6; j++) {
      const i = NIN + j; let f, k = 'cyan', glow = 0;
      if (j < done) { f = 1; const age = (t - S0) - (j * STEP + .85 * STEP); k = age < .5 ? 'gold' : 'cyan'; glow = age < .5 ? (1 - age / .5) * .6 : 0;
        if (step >= 0 && u < .45 && j < step + (u > .85 ? 1 : 0)) { const band = ez.io(u / .45) * (nTop + .5); glow = Math.max(glow, cl(1 - Math.abs(band - i) / 1.4) * .9); } }
      else if (j === step && u >= .45) { f = ez.o3(seg(u, .45, .85)); k = 'gold'; glow = 1 - seg(u, .7, 1) * .5; }
      else continue;
      slab(g, MX, BY, i, k, f, glow, O);
      // 每一层 = 一个词元
      T(g, TOK[j], MX + O.hw + 26, BY - i * O.sh + 4, 'tag', { col: k === 'gold' ? c('gold', f) : c('ink', .8 * f) });
    }
    // 读的光：持续粒子流沿塔两侧往上，汇到顶层（不只在落层时）
    for (let q = 0; q < 12; q++) {
      const sp = .55 + (q % 3) * .12;
      const e = (t * sp + q / 12) % 1;
      const side = q % 2 ? 1 : -1;
      const y = lerp(BY + 10, BY - nTop * O.sh - 10, e);
      const x = MX + side * (O.hw - 26 - 44 * e);
      K.jewelSpark(g, x, y, 1.25 + .75 * (1 - e), 'cyan', .60 * Math.sin(e * Math.PI) * cool);
    }
    // 顶层的呼吸光：这一层一直在被读
    {
      const br = .5 + .5 * Math.sin(t * 2.1);
      const ty = BY - (nTop - 1) * O.sh - O.th;
      halo(g, MX, ty, 90, 'gold', .05 + .07 * br);
      K.jewelSpark(g, MX, ty, 2.8 + 1.2 * br, 'gold', .5 + .3 * br);
    }
    // 括号：输入（已存）/ 新的一层
    if (cool > .5) brk(g, MX - O.hw - 24, BY + 28, BY - (NIN - 1) * O.sh - 26, 'cyan', '已存的 K、V', '直接读', 'right');
    // All eight input slabs start visible together; reserve the next slab's headroom before it lights.
    const count = NIN + (t < S0 ? 0 : step + ez.io(seg(u, .14, .45)));
    T(g, '新词元 · 只算顶上一层', MX, BY - (count - 1) * O.sh - O.hd - O.th - 53, 'label',
      { al: 'center', col: c('gold', .44 + .56 * (step >= 0 && u >= .45 ? 1 : .4)) });
    
    // 左边：不存缓存，每次都从底重算
    const gn = t < S0 ? Math.round(NIN * pre) : NIN + (step + (u > .85 ? 1 : 0));
    const sweep = t < S0 ? pre : seg(u, 0, .85);
    // 左塔：重算的光带持续从底扫到顶
    const redo = (t / 1.7) % 1;
    for (let i = 0; i < gn; i++) {
      const lit = t < S0 ? 1 : cl(sweep * gn - i);
      const band = cl(1 - Math.abs(redo * gn - i) / 1.6);
      slab(g, GX, BY, i, 'red', .25 + .55 * lit, Math.max(lit > 0 && lit < 1 ? .5 : 0, band * .75), GO);
    }
    const ghostCount = t < S0 ? NIN * pre : NIN + step + ez.io(seg(u, .28, .85));
    T(g, '不存缓存', GX, BY - (ghostCount - 1) * GO.sh - GO.hd - GO.th - 45, 'label', { al: 'center', col: c('red', .9) });
    
    
    // 底部：这一步算了几层（由层数直接数出）
    const calcL = t < S0 ? 0 : gn, calcR = t < S0 ? 0 : 1;
    for (const [x, calc, color] of [[GX, calcL, 'red'], [MX, calcR, 'gold']]) {
      T(g, '这一步要算的层', x, BY + 102, 'body', { al: 'center', a: .68 });
      for (let i = 0; i < 14; i++) {
        g.fillStyle = i < calc ? c(color, .80) : c('ink', .10);
        g.fillRect(x - 109 + i * 16, BY + 121, 10, 20);
      }
    }
    g.globalAlpha = 1;
  });

  /* ── P09-1 · PD 分离：塔在左边一次盖完，传到右边一层层长 ── */
  function meter(g, x, y, lbl, v, k, t, seed, hot) {
    T(g, lbl, x, y + 34, 'tag', hot ? { col: c(k) } : { a: .62 });
    for (let i = 0; i < 14; i++) { const h = 4 + 34 * cl(v * (.8 + .2 * Math.sin(t * 9 + i * 1.7 + seed))); g.fillStyle = c(k, .18 + .7 * cl(v)); g.fillRect(x + 150 + i * 13, y + 40 - h, 8, h); }
  }
  def('p09t', 10, M('09', 'PD 分离', '数学 · 几何', '读题和写字，交给不同的机器', '左边一次盖完整座塔，右边一层层往上长', '把两者交给【不同的机器】'), (g, t) => {
    const out = 1 - seg(t, 9.4, 9.95); g.globalAlpha = out;
    const LX = 290, RX = 790, BY = 960, O = { hw: 120, hd: 32, th: 12, sh: 24, t }, NIN = 9;
    // 机器
    for (const [x, nm, s2, k] of [[LX, 'Prefill 机器', '整段一次算完', 'gold'], [RX, 'Decode 机器', '一次只写一个', 'cyan']]) {
      rr(g, x - 190, 1000, 380, 150, 14); g.strokeStyle = c(k, .45); g.lineWidth = 1.5; g.stroke();
      T(g, nm, x, 386, 'label', { al: 'center', col: c(k) }); T(g, s2, x, 424, 'body', { al: 'center', a: .72 });
    }
    // 请求进来
    const arr = seg(t, 0, .7);
    if (arr < 1) for (let q = 0; q < 10; q++) { const e = cl(arr * 1.4 - q * .04); spark(g, lerp(60, LX, ez.io(e)), 860 + Math.sin(q * 2.1) * 30 * (1 - e), 2, 'ink', .8 * (1 - e * .6)); }
    // 左：一次性整座塔亮起（算力吃满）
    const fl = seg(t, .7, 1.1), flOut = seg(t, 1.1, 2.0), sent = seg(t, 2.3, 3.8), fl2 = seg(t, 5.2, 5.6), sent2 = seg(t, 6.6, 8.1);
    const leftOn = (t < 2.3 ? fl : 1 - ez.io(sent)) + (t > 5.2 ? (t < 6.6 ? fl2 : 1 - ez.io(sent2)) : 0);
    if (leftOn > 0) for (let i = 0; i < NIN; i++) { const glow = t < 2.3 ? (1 - flOut) : (t > 5.2 && t < 6.6 ? 1 - seg(t, 5.6, 6.4) : 0); slab(g, LX, BY, i, glow > .3 ? 'gold' : 'cyan', cl(leftOn), glow, O); }
    
    // 传输：一层层青色粒子从左飞到右
    const fly = (sv, n) => { if (sv <= 0 || sv >= 1) return; for (let i = 0; i < n; i++) { const d = ez.io(cl(sv * 1.5 - i * .05)); if (d <= 0 || d >= 1) continue; const y = BY - i * O.sh - 6; for (let j = 0; j < 5; j++) { const e = cl(d - j * .04); spark(g, lerp(LX + 120, RX - 120, e), y - Math.sin(e * Math.PI) * 60, 2.2 - j * .3, 'cyan', .9 * (1 - j / 5)); } } };
    fly(sent, NIN); fly(sent2, NIN);
    
    // 右：收到的层 + 每拍加一层
    const got = Math.round(NIN * ez.io(sent)), DS = 3.9, DSTEP = .75;
    const ds = t < DS ? -1 : Math.floor((t - DS) / DSTEP), du = t < DS ? 0 : ((t - DS) % DSTEP) / DSTEP, add = Math.max(0, Math.min(7, ds + (du > .8 ? 1 : 0)));
    const nR = got + (t >= DS ? add : 0);
    for (let i = 0; i < nR; i++) {
      let glow = 0; const isNew = i >= NIN;
      if (t >= DS && ds < 7 && du < .55) { const band = ez.io(du / .55) * (nR + .5); glow = cl(1 - Math.abs(band - i) / 1.3) * .8; }
      const age = isNew ? (t - DS) - ((i - NIN) * DSTEP + .8 * DSTEP) : 9;
      slab(g, RX, BY, i, isNew && age < .4 ? 'gold' : 'cyan', 1, Math.max(glow, isNew && age < .4 ? .7 : 0), O);
    }
    if (t >= DS && ds < 7 && du >= .55) { const f = ez.o3(seg(du, .55, .8)); slab(g, RX, BY, nR, 'gold', f, 1, O); }
    // 仪表：左边算力满、读取少；右边读取满、算力少
    const busyL = (t > .7 && t < 2.0 ? 1 - seg(t, 1.4, 2.0) * .6 : 0) + (t > 5.2 && t < 6.4 ? 1 - seg(t, 5.8, 6.4) * .6 : 0);
    const busyR = t >= DS && ds < 7 ? (du < .55 ? .95 : .35) : .05;
    meter(g, LX - 165, 1020, '算力', .1 + .9 * cl(busyL), 'gold', t, 0, 1); meter(g, LX - 165, 1086, '显存读取', .12 + .15 * cl(busyL), 'ink', t, 2);
    meter(g, RX - 165, 1020, '算力', .1 + .2 * busyR, 'ink', t, 4); meter(g, RX - 165, 1086, '显存读取', .1 + .85 * busyR, 'cyan', t, 6, 1);
     
    g.globalAlpha = 1;
  });

  /* ── P10-2 · 负载堆叠：别让一张卡拖慢全部 ── */
  const LOAD0 = [5, 19, 6, 4], LOAD1 = [8, 9, 9, 8];
  def('p10l', 8, M('10', '混合专家', '数学 · 几何', '别让一张卡拖慢全部', '热门专家在空闲的卡上放一份副本，把活摊开', '避免有的卡【太忙】', '示意 · 负载与层数非实测'), (g, t, state, pixelScale, voiceTime) => {
    if (voiceTime !== undefined) {
      // 先看到拥堵，再在说到动态调度时把请求分给其他卡。
      t = voiceTime < 13.65
        ? lerp(0, 1.2, seg(voiceTime, 8.73, 13.65))
        : voiceTime < 16.5
          ? lerp(1.2, 1.6, seg(voiceTime, 13.65, 16.5))
          : lerp(1.6, 6.3, seg(voiceTime, 16.5, 20.0966));
    }
    const out = 1 - seg(t, 7.4, 7.95); g.globalAlpha = out;
    const XS = [180, 420, 660, 900], BY = 1030, LIM = 9.5;
    // 与 P07 共用透明玻璃片；层距小于菱形进深，底到顶逐片叠起。
    const O = { hw: 98, hd: 37, th: 11, sh: 31, t };
    const drop = seg(t, .1, 1.1), bal = ez.io(seg(t, 1.6, 3.4)), eat = seg(t, 3.9, 6.6);
    // 时限线
    const ly = BY - LIM * O.sh - 4; g.save(); dash(g, 6, 8); ln(g, 72, ly, 1008, ly, c('ink', .3), 1.2); g.restore(); T(g, '这一轮的节拍', 1008, ly - 18, 'note', { al: 'right', a: .62 });
    // 卡间通信线
    const routeY = 346;
    ln(g, 72, routeY, 1008, routeY, c('ink', .2), 1.2);
    for (let i = 0; i < 4; i++) { ln(g, XS[i], routeY, XS[i], routeY + 45, c('ink', .2), 1.2); for (let j = 0; j < 3; j++) { const e = (t * .35 + j / 3 + i * .17) % 1; spark(g, lerp(72, 1008, e), routeY, 1.8, 'ink', .5 * Math.sin(e * Math.PI)); } }
    for (let i = 0; i < 4; i++) {
      const base = lerp(LOAD0[i], LOAD1[i], bal), n = Math.max(0, base * (1 - eat));
      const staged = i === 1 ? Math.min(10.1, drop * LOAD0[i]) + (LOAD0[i] - 10.1) * seg(t, 1.19, 1.58) : drop * LOAD0[i];
      const shown = t < 1.6 ? Math.min(n, staged) : n;
      const layers = Math.ceil(shown - 1e-6);
      for (let s = 0; s < layers; s++) {
        const opacity = cl(shown - s), over = s + 1 > LIM;
        const active = s === layers - 1 && eat > 0 && eat < 1 ? .6 : 0;
        slab(g, XS[i], BY, s, over ? 'red' : i === 1 ? 'gold' : 'cyan', opacity, active, O);
      }
      rr(g, XS[i] - 90, 1110, 180, 46, 10); g.strokeStyle = c('ink', .35); g.lineWidth = 1.2; g.stroke();
      T(g, `卡 ${i + 1}`, XS[i], 1142, 'tag', { al: 'center', a: .8 });
      // 空等的卡：红色等待点
      if (t > 1.0 && t < 1.8 && i !== 1) { const w = .5 + .5 * Math.sin(t * 10 + i); T(g, '空等', XS[i], BY - (LOAD0[i] - 1) * O.sh - O.hd - O.th - 22, 'tag', { al: 'center', col: c('red', .6 + .4 * w) }); }
    }
    // 副本：从卡 2 飞到其他卡
    if (bal > 0 && bal < 1) for (const j of [0, 2, 3]) { const d = ez.io(cl(bal * 1.4 - (j === 0 ? 0 : j === 2 ? .1 : .2))); const x = lerp(XS[1], XS[j], d), y = lerp(BY - LOAD0[1] * O.sh, BY - LOAD1[j] * O.sh - 20, d) - Math.sin(d * Math.PI) * 90; spark(g, x, y, 4, 'gold', 1); halo(g, x, y, 50, 'gold', .3); }
    const lbl = t < 1.6 ? ['热门专家都在卡 2', '这张卡太忙，其余的卡空等', 'red'] : t < 3.6 ? ['在别的卡放一份副本', '分走一部分词元', 'gold'] : ['四张卡一起算完', '谁也不拖后腿', 'cyan'];
    T(g, lbl[0], 540, 200, 'label', { al: 'center', col: c(lbl[2]) }); T(g, lbl[1], 540, 246, 'body', { al: 'center', a: .72 });
    g.globalAlpha = 1;
  });

  /* ── P03-0 · 整理输入：系统提示 + 历史 + 本轮问题 拼成一段 ── */
  const ROWS = [['系统', '你是一个编程助手'], ['历史', '上一轮你写了一段 JS 代码'], ['你', '帮我把这段代码改成 Python']];
  def('p03p', 6, M('03', '分词', '隐喻场景', '先整理，再切开', '你的问题 + 历史对话，先拼成一整段输入', '系统先把你的问题和历史对话【整理好】'), (g, t) => {
    const out = 1 - seg(t, 5.4, 5.95); g.globalAlpha = out;
    const X0 = 170, X1 = 910, Y = [600, 690, 780], from = [[-700, -160, -.12], [760, 40, .1], [-200, 420, -.06]];
    for (let r = 0; r < 3; r++) {
      const d = ez.o3(seg(t, .05 + r * .22, .85 + r * .22)), [fx, fy, fr] = from[r];
      g.save(); g.translate((1 - d) * fx, (1 - d) * fy); g.translate(540, Y[r]); g.rotate((1 - d) * fr); g.translate(-540, -Y[r]);
      g.globalAlpha = out * cl(d * 2);
      g.fillStyle = r === 2 ? c('ink', .94) : c('ink', .8); g.fillRect(X0, Y[r] - 34, X1 - X0, 64);
      T(g, ROWS[r][0], X0 + 22, Y[r] + 10, 'tag', { col: 'rgba(5,5,5,.75)' });
      T(g, ROWS[r][1], X0 + 110, Y[r] + 10, 'label', { col: 'rgba(5,5,5,1)' });
      g.restore();
    }
    g.globalAlpha = out;
    // 拼好：金色订线 + 外框光
    const pin = seg(t, 1.6, 2.1);
    if (pin > 0) {
      g.beginPath(); g.moveTo(X0 - 26, Y[0] - 34); g.lineTo(X0 - 26, lerp(Y[0] - 34, Y[2] + 30, ez.io(pin))); glowStroke(g, 'gold', 2.2, 1);
      for (let r = 0; r < 3; r++) if (pin > r / 3) { node(g, X0 - 26, Y[r], 'gold', 5, false); }
      
      
    }
    // 预告：剪刀线
    const cut = seg(t, 2.6, 3.6);
    if (cut > 0) { const xs = [300, 390, 486, 560, 660]; g.save(); dash(g, 5, 6); for (let i = 0; i < xs.length; i++) { const e = ez.o3(cl(cut * 1.6 - i * .12)); if (e > 0) ln(g, xs[i] + 110, Y[2] - 48, xs[i] + 110, lerp(Y[2] - 48, Y[2] + 42, e), c('gold', .9), 1.5); } g.restore();
       }
    halo(g, 540, 690, 520, 'gold', .04 + .03 * Math.sin(t * 1.4));
  });

  /* ── P06-2 · 更省、更快：三件事 ── */
  const THREE = [['一', '减少重复计算', 'KV Cache · 前缀缓存', 'cyan'], ['二', '让更多请求一起算', '连续批处理', 'gold'], ['三', '把不同的工作分开', 'PD 分离', 'ink']];
  const FIB = (() => { const r = rng(61), a = []; for (let i = 0; i < 90; i++) a.push([r(), r(), r() * TAU, r()]); return a; })();
  def('p06t', 6, M('06', '解码', '数学 · 粒子', '更省、更快，主要有三件事', '从一条线，分成三条路', '那怎么让模型运行得【更省、更快】？'), (g, t) => {
    const SX = 74, SY = 640, BX = 364, ends = [[642, 231], [642, 640], [642, 1010]];
    const grow = ez.io(seg(t, -.42, 1.2));
    g.save();
    // As the branches open, the origin yields space to the whole comparison.
    g.translate(lerp(370, 0, ez.io(seg(t, -.24, 1.14))), 0);
    // 主干
    g.beginPath(); g.moveTo(SX, SY); g.lineTo(lerp(SX, BX, cl(grow * 2)), SY); glowStroke(g, 'ink', 2.4, .9);
    node(g, SX, SY, 'ink', 7);
    // 三束细丝
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const [o, w, ph, b] of FIB) {
      const j = Math.floor(b * 3), [ex, ey] = ends[j], k = THREE[j][3], rev = cl(grow * 2 - 1 - j * .10 + .15);
      if (rev <= 0) continue;
      const fiberY = s => {
        const span = Math.sin(s * Math.PI);
        const spread = 52 * (o - .5);
        const wobble = 5 * Math.sin(s * 7 + ph + t * 1.2);
        return lerp(SY, ey, ez.io(s)) + (spread + wobble) * span;
      };
      g.beginPath();
      for (let s = 0; s <= rev + 1e-4; s += .02) {
        g.lineTo(lerp(BX, ex, s), fiberY(s));
      }
      g.strokeStyle = c(k, .08 + .16 * w); g.lineWidth = 1; g.stroke();
      const q = (t * .35 + o) % 1;
      if (q < rev) spark(g, lerp(BX, ex, q), fiberY(q), 1.6 + w, k, .7 * Math.sin(q * Math.PI));
    }
    g.restore();
    for (let j = 0; j < 3; j++) {
      const [ex, ey] = ends[j], k = THREE[j][3], a = seg(t, 1.0 + j * .45, 1.5 + j * .45);
      if (a <= 0) continue;
      node(g, ex, ey, k, 7);
      T(g, THREE[j][0], ex + 39, ey + 9, 'num', { col: c(k, a) });
      T(g, THREE[j][1], ex + 101, ey + 5, 'label', { col: c(k, a) });
      T(g, THREE[j][2], ex + 101, ey + 48, 'sub', { a: .76 * a });
      halo(g, ex, ey, 110, k, .18 * a * (.7 + .3 * Math.sin(t * 2 + j)));
    }
    g.restore();
  });

  /* ── P06 · 解码 · 油画（重做）──
     一幅厚涂油画一笔一笔往上画：每落一笔 = 一个词元；落笔之前，先把整幅画看一遍（青光扫过已画的笔触 = 读缓存）。
     新的一笔接在上一笔的末端（= 把新内容接回去）。底层：下方青绿色场（保留 B 的绿色渐变），右上暖光。 */
  const W6 = 1080;
  function brush(g, R, x0, y0, ang, len, w, k, a, p = 1, opt = {}) {
    const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx, bend = opt.bend ?? (R() - .5) * len * .22;
    const P = s => [x0 + dx * len * s + nx * bend * Math.sin(Math.PI * s), y0 + dy * len * s + ny * bend * Math.sin(Math.PI * s)];
    const N = Math.max(10, Math.round(len / 6)), hi = opt.hi ?? .16, hik = opt.hik || 'ink', ph = R() * 6;
    const body = .78 + R() * .1, end = Math.min(p, body);           // 实色笔身止于 body，之后是干笔丝
    const wid = s => { const q = Math.min(1, s / body); return w * .5 * (.3 + .7 * Math.pow(Math.sin(Math.PI * Math.min(.5, q * .9 + .04) + (q > .5 ? Math.PI * (q - .5) * .9 : 0)), .45)) * (1 + (R() - .5) * .08 + .06 * Math.sin(s * 23 + ph) + .035 * Math.sin(s * 57 + ph * 2)); };
    const top = [], bot = [];
    for (let i = 0; i <= N; i++) { const s = end * i / N, [x, y] = P(s), h = wid(s); top.push([x - nx * h, y - ny * h]); bot.push([x + nx * h, y + ny * h]); }
    // 0 · 厚涂投影：笔身错位压暗（兼容写法，不用 canvas filter）
    if (opt.shadow) { g.beginPath(); top.forEach(([x, y], i) => i ? g.lineTo(x + 2.4, y + 3) : g.moveTo(x + 2.4, y + 3)); for (let i = bot.length - 1; i >= 0; i--) g.lineTo(bot[i][0] + 2.4, bot[i][1] + 3); g.closePath(); g.fillStyle = `rgba(5,5,5,${(opt.shadow * Math.min(1, a * 3)).toFixed(3)})`; g.fill(); }
    // 1 · 笔身：实色
    g.beginPath(); top.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); for (let i = bot.length - 1; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1]); g.closePath();
    const [ex, ey] = P(end), gr = g.createLinearGradient(x0 - nx * w * .3, y0 - ny * w * .3, ex + nx * w * .3, ey + ny * w * .3);
    gr.addColorStop(0, c(k, a * 1.0)); gr.addColorStop(.55, c(k, a * .8)); gr.addColorStop(1, c(k, a * .5)); g.fillStyle = gr; g.fill();
    // 2 · 刷痕：沿笔向的细纹（亮纹 + 暗槽），干笔段继续拉出几缕
    const B = Math.max(6, Math.round(w / 3));
    for (let b = 0; b < B; b++) {
      const off = (b / (B - 1) - .5) * w * .92, dark = R() < .45, len2 = Math.min(p, body + (R() < .5 ? R() * (1 - body) : 0));
      const st = R() * .1; if (len2 <= st) continue;
      g.beginPath();
      for (let s = st; s <= len2 + 1e-4; s += 1 / N) { const [x, y] = P(s), o = off * (wid(s) / (w * .5)); s === st ? g.moveTo(x + nx * o, y + ny * o) : g.lineTo(x + nx * o, y + ny * o); }
      g.lineCap = 'round'; g.lineWidth = .6 + R() * 1.4;
      const mix = opt.mix && R() < .28; g.strokeStyle = dark ? `rgba(5,5,5,${(.18 + .22 * R()).toFixed(3)})` : c(mix ? opt.mix : (R() < .3 ? hik : k), Math.min(1, a * (mix ? .9 : (.5 + .6 * R()))));
      g.stroke();
    }
    // 3 · 厚涂的脊：受光一侧高光，背光一侧暗边
    const edge = (arr, col, lw2) => { g.beginPath(); arr.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.strokeStyle = col; g.lineWidth = lw2; g.lineCap = 'round'; g.stroke(); };
    edge(top.slice(1, -1), c(hik, hi * Math.min(1, a * 2)), 1.4);
    edge(bot.slice(1, -1), 'rgba(5,5,5,.5)', 2);
    // 中脊高光：一条断续的亮线
    if (opt.ridge) { g.beginPath(); for (let i = 1; i < N; i++) { const s = end * i / N, [x, y] = P(s), o = -w * .12; if (i % 7 < 4) { i % 7 === 1 ? g.moveTo(x + nx * o, y + ny * o) : g.lineTo(x + nx * o, y + ny * o); } } g.strokeStyle = c(hik, opt.ridge); g.lineWidth = 1.6; g.stroke(); }
    // 4 · 起笔处的颜料堆
    if (p > .02 && !opt.noBlob) { const [x, y] = P(.03); g.beginPath(); g.ellipse(x, y, w * .36, w * .3, ang, 0, TAU); g.fillStyle = c(k, a * .55); g.fill(); g.beginPath(); g.ellipse(x - nx * w * .12, y - ny * w * .12, w * .22, w * .07, ang, 0, TAU); g.fillStyle = c(hik, hi * 1.2); g.fill(); }
    return P;
  }
  // 流场：两处旋涡（右中暖光、左上小涡）+ 下方水平波纹，笔触顺着它走（印象派 / 梵高式的短笔）
  const SW = [[640, 590, 200, 1], [250, 450, 110, .7]];
  function flow(x, y) {
    let vx = Math.cos(.12 * Math.sin(x / 90 + y / 70)), vy = Math.sin(.12 * Math.sin(x / 90 + y / 70)) , bend = 0; const lowW = cl((y - 800) / 120);
    for (const [cx, cy, rr2, st] of SW) { const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1; let w = st * Math.exp(-(d * d) / (2 * rr2 * rr2)) * 2.2; w *= 1 - .8 * lowW; vx += -dy / d * w; vy += dx / d * w; bend += w / (1 + w) / Math.max(d, 60); }
    return [Math.atan2(vy, vx), bend];
  }
  function underpaint(k) {
    const cv = document.createElement('canvas'); cv.width = Math.round(W6 * k); cv.height = Math.round(1440 * k);
    const g = cv.getContext('2d'); g.scale(k, k); const R = rng(606);
    const Y0 = 330, Y1 = 1060;
    // 0 · 打底：大块暗色
    
    const band = (y, k2, a) => { for (let i = 0; i < 14; i++) brush(g, R, 40 + R() * 120 + i * 70 - 60, y + (R() - .5) * 40, (R() - .5) * .12, 240 + R() * 200, 70 + R() * 40, k2, a * (.7 + .5 * R()), 1, { hi: .05 }); };
    band(380, 'ink', .05); band(470, 'ink', .045); band(560, 'gold', .045); band(650, 'ink', .04); band(740, 'cyan', .05); band(830, 'cyan', .09); band(920, 'cyan', .13); band(1000, 'cyan', .1);
    // 1 · 中笔：色彩交织
    for (let i = 0; i < 520; i++) {
      const y = Y0 + 20 + R() * (Y1 - Y0 - 40), x = 90 + R() * 860, low = (y - Y0) / (Y1 - Y0);
      let k2 = 'ink', a = .04 + .05 * R();
      if (low > .55) { k2 = R() < .85 ? 'cyan' : 'ink'; a = .08 + .18 * R() * low; }
      else if (Math.hypot(x - 640, y - 590) < 230) { k2 = R() < .8 ? 'gold' : 'hi'; a = .07 + .17 * R() * (1 - Math.hypot(x - 640, y - 590) / 260); }
      else if (R() < .3) { k2 = 'gold'; a = .03 + .04 * R(); }
      const [fa, fb] = flow(x, y), L = 50 + R() * 90; brush(g, R, x - Math.cos(fa) * L / 2, y - Math.sin(fa) * L / 2, fa + (R() - .5) * .25, L, 12 + R() * 20, k2, a, 1, { hi: .16, shadow: .35, mix: low > .55 ? (R() < .5 ? 'gold' : 'ink') : (k2 === 'gold' ? 'cyan' : 'gold'), bend: L * L / 8 * fb + (R() - .5) * 8 });
    }
    // 2 · 亮部厚涂（右上暖光、下方青光）
    for (let i = 0; i < 160; i++) {
      const warm = R() < .55, ra = R() * TAU, rd = 40 + R() * 200, x = warm ? 640 + Math.cos(ra) * rd : 110 + R() * 840, y = warm ? 590 + Math.sin(ra) * rd * .9 : 880 + R() * 160;
      const [fa, fb] = flow(x, y), L = 30 + R() * 50; brush(g, R, x, y, fa + (R() - .5) * .2, L, 6 + R() * 10, warm ? (R() < .4 ? 'hi' : 'gold') : 'cyan', .14 + .26 * R(), 1, { hi: .3, hik: warm ? 'hi' : 'ink', ridge: .2, shadow: .4, bend: L * L / 8 * fb });
    }
    // 3 · 画布肌理（亚麻布）
    for (let y = Y0 - 10; y < Y1 + 10; y += 3) { g.fillStyle = `rgba(5,5,5,${(.05 + .07 * R()).toFixed(3)})`; g.fillRect(70, y, 940, 1); }
    // 4 · 边缘不规则地收进黑底（遮罩）
    g.globalCompositeOperation = 'destination-in';
    const m = document.createElement('canvas'); m.width = cv.width; m.height = cv.height; const mg = m.getContext('2d'); mg.scale(k, k);
    const hz = mg.createLinearGradient(60, 0, 1020, 0); hz.addColorStop(0, 'rgba(5,5,5,0)'); hz.addColorStop(.13, 'rgba(5,5,5,1)'); hz.addColorStop(.87, 'rgba(5,5,5,1)'); hz.addColorStop(1, 'rgba(5,5,5,0)');
    mg.fillStyle = hz; mg.fillRect(0, 0, W6, 1440); mg.globalCompositeOperation = 'destination-in';
    const vt = mg.createLinearGradient(0, 300, 0, 1080); vt.addColorStop(0, 'rgba(5,5,5,0)'); vt.addColorStop(.14, 'rgba(5,5,5,1)'); vt.addColorStop(.86, 'rgba(5,5,5,1)'); vt.addColorStop(1, 'rgba(5,5,5,0)');
    mg.fillStyle = vt; mg.fillRect(0, 0, W6, 1440);
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(m, 0, 0);
    return cv;
  }
  // 七笔的路径：从左下（青）接力向右上（暖光）
  // 七笔：各自独立，绕暖光旋涡排成一圈（每笔有起笔颜料堆、收笔干丝；方向、粗细、弧度各不相同）
  const STROKES = (() => { const R = rng(77), a = []; for (let i = 0; i < 7; i++) { const th = -2.75 + i * .8 + (R() - .5) * .12, r = 215 - i * 10, len = 150 + R() * 50, w = [32, 42, 28, 46, 30, 40, 36][i];
    const x = 640 + Math.cos(th) * r, y = 610 + Math.sin(th) * r * .86; a.push({ x, y, ang: th + Math.PI / 2 + (R() - .5) * .25, len, w, seed: 900 + i * 13, bend: len * len / (8 * r) * (.8 + .5 * R()) }); } return a; })();
  const STEP = 1.25, T0 = .3;
  def('p06o', 10.4, M('06', '解码', '隐喻场景 · 油画', '写字，是一个一个往外蹦的', '每落一笔之前，都把整幅画再看一遍', '每写【一个】词元，都要把前面的看一遍'), (g, t, S, k) => {
    if (S.k !== k || !S.up) { S.k = k; S.up = underpaint(k); }
    const fade = 1 - seg(t, 9.75, 10.35);
    // 底画：极慢的呼吸与漂移，暖光在画面上移动
    g.save(); g.translate(Math.sin(t * .25) * 3, Math.cos(t * .2) * 2); g.drawImage(S.up, 0, 0, W6, 1440); g.restore();
    halo(g, 640 + Math.sin(t * .35) * 30, 590 + Math.cos(t * .3) * 20, 300, 'gold', .08);
    halo(g, 330 + Math.sin(t * .28) * 60, 1000, 380, 'cyan', .07);
    const kk = t < T0 ? -1 : Math.floor((t - T0) / STEP), u = t < T0 ? 0 : (t - T0 - kk * STEP) / STEP;
    const nDone = Math.max(0, Math.min(7, kk + (u > .88 ? 1 : 0)));
    const look = kk >= 0 && kk < 7 && u < .4 ? ez.io(u / .4) : -1; // 回看：扫光位置 0→1
    // 回看扫光：一条竖向青光从左扫到右
    if (look >= 0 && kk > 0) { const sx = lerp(110, 990, look); const env = Math.sin(Math.PI * look); for (let yy = 420; yy <= 980; yy += 80) halo(g, sx, yy, 150, 'cyan', .07 * env * Math.sin(Math.PI * (yy - 340) / 720)); }
    // 已画的笔触
    for (let i = 0; i < 7; i++) {
      const s = STROKES[i]; let p, a, kc = 'gold';
      if (i < nDone) { p = 1; a = .85 * fade; }
      else if (i === kk && u >= .4) { p = ez.io(seg(u, .4, .88)); a = .95; }
      else continue;
      const R = rng(s.seed);
      brush(g, R, s.x, s.y, s.ang, s.len, s.w, kc, a, p, { bend: s.bend, hi: .7, hik: 'hi', ridge: .55, mix: i % 2 ? 'hi' : 'cyan', shadow: .6 });
      // 被回看到时：笔触泛青
      if (look >= 0 && i < nDone) { const sx = lerp(110, 990, look), cx2 = s.x + Math.cos(s.ang) * s.len / 2, hit = cl(1 - Math.abs(sx - cx2) / 110); if (hit > 0) { g.save(); g.globalCompositeOperation = 'lighter'; brush(g, rng(s.seed), s.x, s.y, s.ang, s.len, s.w, 'cyan', .5 * hit, 1, { bend: s.bend, hi: .3, hik: 'cyan' }); g.restore(); halo(g, cx2, s.y + Math.sin(s.ang) * s.len / 2, 110, 'cyan', .25 * hit); } }
      // 正在画：笔尖
      if (i === kk && u >= .4 && u < .9) { const P = (q => { const dx = Math.cos(s.ang), dy = Math.sin(s.ang), nx = -dy, ny = dx; return [s.x + dx * s.len * q + nx * s.bend * Math.sin(Math.PI * q), s.y + dy * s.len * q + ny * s.bend * Math.sin(Math.PI * q)]; })(p); spark(g, P[0], P[1], 6, 'gold', 1); halo(g, P[0], P[1], 100, 'gold', .35); g.beginPath(); g.moveTo(P[0], P[1]); g.lineTo(P[0] + 60, P[1] - 120); glowStroke(g, 'gold', 2, .8); }
      // 接回去：新笔的起点贴着上一笔末端，闪一下
      if (i === kk && u >= .4 && u < .55) halo(g, s.x, s.y, 70, 'hi', .35 * (1 - seg(u, .4, .55)));
    }
    // 角标
    
    
    // 输出行：词元陆续还原成文字
    let x = 90;  x = 210;
    for (let i = 0; i < 7; i++) { const a = i < nDone ? .95 : (i === kk ? seg(u, .82, .98) : 0); if (a <= 0) break; T(g, TOK[i], x, 1158, 'label', { col: i === nDone - 1 || i === kk ? c('gold', a * fade) : c('ink', a * fade) }); x += TW(g, TOK[i], 'label') + 4; }
    if (Math.floor(t * 3) % 2 === 0) ln(g, x + 4, 1126, x + 4, 1164, c('gold', .8 * fade), 2);
  });
})();
