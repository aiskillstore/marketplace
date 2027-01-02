/* v3 新增：P11 两个不可能三角 */
(function () {
  const { c, cl, lerp, seg, ez, rng, T, TW, TAU, circ, rr, ln, glowStroke, halo, node, dash, def, spark } = K;
  const M = (n, name, kind, title, sub, cap, foot = '') => ({ kick: `${n} / ${name}`, kind, title, sub, cap, foot, page: `${n} / 13` });
  const N = 7; // 每条边 N+1 个单位长
  // 三根方柱：x 向、y 向、z 向，首尾在等轴视角下重合 → 不可能三角
  const BOX = { xr: [[1, 0, 0], [N + 1, 1, 1]], y: [[N, 1, 0], [N + 1, N + 1, 1]], z: [[N, N, 1], [N + 1, N + 1, N]], xs: [[1, 0, 0], [3, 1, 1]], a: [[0, 0, 0], [1, 1, 1]] };
  const SHADE = { x: .5, y: .26, z: .9 };
  function cam(az, el) { const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el); return { R: [-sa, ca, 0], U: [-se * ca, -se * sa, ce], D: [ce * ca, ce * sa, se] }; }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function makeProj(C, S, ox, oy) { return p => [ox + dot(p, C.R) * S, oy - dot(p, C.U) * S, dot(p, C.D)]; }
  // 画一个盒子的可见面；skip 指定不画的面（内部面）
  function drawBox(g, P, C, [lo, hi], skip, tint) {
    const faces = [];
    for (let ax = 0; ax < 3; ax++) for (const sgn of [-1, 1]) {
      const nrm = [0, 0, 0]; nrm[ax] = sgn; if (dot(nrm, C.D) <= 1e-4) continue;
      const key = (sgn > 0 ? '+' : '-') + 'xyz'[ax]; if (skip && skip.includes(key)) continue;
      const v = sgn > 0 ? hi[ax] : lo[ax], o1 = (ax + 1) % 3, o2 = (ax + 2) % 3, q = [];
      for (const [a, b] of [[lo[o1], lo[o2]], [hi[o1], lo[o2]], [hi[o1], hi[o2]], [lo[o1], hi[o2]]]) { const p = [0, 0, 0]; p[ax] = v; p[o1] = a; p[o2] = b; q.push(P(p)); }
      faces.push({ q, ax, d: q.reduce((s, p) => s + p[2], 0) / 4 });
    }
    faces.sort((a, b) => a.d - b.d);
    for (const f of faces) {
      g.beginPath(); f.q.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
      // 同一受光方向覆盖所有拼接面，避免盒体重叠处出现重复反射接缝。
      g.fillStyle = '#050505'; g.fill(); g.fillStyle = K.materialGradient(g, 'ink', 270, 410, 820, 1080, SHADE['xyz'[f.ax]]); g.fill();
      if (tint) { const gr = tint(f, P); if (gr) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.fill(); g.restore(); } }
    }
  }
  // 光沿路径走：u ∈ [0,3)，0–1 在 x 柱，1–2 在 y 柱，2–3 在 z 柱
  const pathPt = u => { u = ((u % 3) + 3) % 3; if (u < 1) return [lerp(.5, N + .5, u), .5, .5]; if (u < 2) return [N + .5, lerp(.5, N + .5, u - 1), .5]; return [N + .5, N + .5, lerp(.5, N + .5, u - 2)]; };
  function scene(g, C, S, ox, oy, iso, tintFor) {
    const P = makeProj(C, S, ox, oy);
    if (iso) {
      drawBox(g, P, C, BOX.xr, null, tintFor('x')); drawBox(g, P, C, BOX.y, ['-y'], tintFor('y')); drawBox(g, P, C, BOX.z, ['-z'], tintFor('z'));
      drawBox(g, P, C, BOX.xs, ['+x'], tintFor('x')); drawBox(g, P, C, BOX.a, ['+x'], tintFor('x'));
    } else {
      const L = [['xr', 'x'], ['y', 'y'], ['z', 'z'], ['a', 'x']].map(([k, ax]) => ({ k, ax, d: P(BOX[k][0].map((v, i) => (v + BOX[k][1][i]) / 2))[2] })).sort((a, b) => a.d - b.d);
      for (const b of L) drawBox(g, P, C, BOX[b.k], b.k === 'a' ? ['+x'] : b.k === 'y' ? ['-y'] : b.k === 'z' ? ['-z'] : null, tintFor(b.ax));
    }
    return P;
  }
  const ISO = [Math.PI / 4, Math.asin(1 / Math.sqrt(3))];
  const LBL = [['首字延迟', '更短'], ['吞吐', '更多'], ['单次成本', '更低']];
  function fit(C) { const P = makeProj(C, 1, 0, 0); const pts = []; for (const k of ['xr', 'y', 'z', 'a']) { const [lo, hi] = BOX[k]; for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) pts.push(P([x, y, z])); } const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return { cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; }
  // 三条标注射线：轮廓在「上、下、左」三个方向最外侧的端点（并列位置取中点）。
  // 标签压在这三条射线上，才真正落在三角的端点上，而不是端面中间。
  function tips(P) {
    const pts = [];
    // 小方块（BOX.a）在顶角探出一点，也是轮廓的一部分，必须一起算
    for (const k of ['xr', 'y', 'z', 'xs', 'a']) { const [lo, hi] = BOX[k]; for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) pts.push(P([x, y, z])); }
    const at = (val, dir) => {
      const target = pts.reduce((a, p) => dir < 0 ? Math.min(a, val(p)) : Math.max(a, val(p)), dir < 0 ? 1e9 : -1e9);
      const sel = pts.filter(p => Math.abs(val(p) - target) < .5);
      return [sel.reduce((s, p) => s + p[0], 0) / sel.length, sel.reduce((s, p) => s + p[1], 0) / sel.length];
    };
    return [at(p => p[1], -1), at(p => p[1], 1), at(p => p[0], -1)]; // 上、下、左
  }
  // 三项高亮跟着旁白走：先中性，讲到「等得更短、接住更多」这两项亮起，
  // 讲到「成本压到最低」三项都想要，最后一句只剩一项亮、另外两项吃亏。
  // 阈值对应当前旁白的三句字幕起点。
  function emphasis(t) {
    if (t < 4.037917) return null;
    if (t < 7.51325) return ['gold', 'gold', 'ink'];
    if (t < 9.859542) return ['gold', 'gold', 'gold'];
    return ['red', 'red', 'gold'];
  }
  // 标签压端点：上端点写正上方，下端点写正下方，左端点写左侧；三者都拉开一段留白
  function labels(g, P, S, cols) {
    const GAP = [S * 1.05, S * .92, S * .42], SP = 36;
    for (const [i, [cx, cy]] of tips(P).entries()) {
      const lead = i === 2, al = lead ? 'right' : 'center';
      const ax = lead ? cx - GAP[i] : cx;
      const ay = i === 0 ? cy - GAP[i] : i === 1 ? cy + GAP[i] : cy - SP / 2;
      const k = cols ? cols[i] : 'ink';
      T(g, LBL[i][0], ax, ay, 'label', { al, col: k === 'ink' ? c('ink') : c(k) });
      T(g, LBL[i][1], ax, ay + SP, 'body', { al, col: k === 'ink' ? c('ink', .72) : c(k, .85) });
    }
  }

  function centeredLabels(g, P, cols) {
    const [top, bottom, left] = tips(P);
    // 左侧两行的中心与三角最左边的竖棱对齐。
    const positions = [[top[0], top[1] - 80], [bottom[0], bottom[1] + 64], [left[0], left[1] - 162]];
    positions.forEach(([x, y], i) => {
      const tone = cols?.[i] ?? 'ink';
      T(g, LBL[i][0], x, y, 'label', { al: 'center', col: c(tone) });
      T(g, LBL[i][1], x, y + 33, 'body', { al: 'center', col: c(tone, tone === 'ink' ? .72 : .85) });
    });
  }

  // 光路落在可见面的中线；盒体中心的投影恰好压在内沿，会在转角擦过内孔。
  function lightPath(P, u) {
    const corners = [[1,.5,1], [N+.5,.5,1], [N+.5,N,1]].map(P);
    u=((u%3)+3)%3;const i=Math.floor(u), a=corners[i], b=corners[(i+1)%3];
    return [lerp(a[0],b[0],u-i),lerp(a[1],b[1],u-i)];
  }

  function streak(g, P, from, to, tone, width, opacity) {
    const a = lightPath(P, from), b = lightPath(P, to);
    g.beginPath(); g.moveTo(...a); g.lineTo(...b);
    glowStroke(g, tone, width, opacity);
  }

  function drawTradeoff(g, P, t, starts) {
    const pull = ez.io2(seg(t, starts, starts + 1.21));
    if (pull <= 0) return;
    // 单次成本处汇聚，另两个端点的反光向内退去。
    const a = lerp(.43, 1, pull), b = lerp(1.59, 1, pull);
    streak(g, P, a - .19, a, 'gold', 4.4, .96 * pull);
    streak(g, P, b, b + .19, 'gold', 4.4, .96 * pull);
    const [x, y] = lightPath(P, 1);
    const crest = Math.sin(Math.PI * seg(t, starts + .66, starts + 1.76));
    spark(g, x, y, 7 + 6 * crest, 'gold', pull);

    const retreat = seg(t, starts + .51, starts + 2.99);
    const lo = 2.025 + retreat * .38, hi = 2.975 - retreat * .38;
    const span = lerp(.135, .045, retreat), power = seg(t, starts + .35, starts + .81) * (1 - .76 * retreat);
    streak(g, P, lo, lo + span, 'red', 4.1, power);
    streak(g, P, hi - span, hi, 'red', 4.1, power);
  }

  // 在最终投影上生成一张连续的受光图，再由原来的可见面逐片裁切。
  // 同一个转角两侧（包括端面）采样同一张图，不再按 x/y/z 柱各自截断渐变。
  function surfaceLight(g, P, S, u, state, strength) {
    if (!state.lightField) {
      const field = document.createElement('canvas'); field.width = 1080; field.height = 1440;
      const stamp = document.createElement('canvas'); stamp.width = stamp.height = 128;
      const q = stamp.getContext('2d'), falloff = q.createRadialGradient(64,64,0,64,64,64);
      falloff.addColorStop(0,c('gold',1)); falloff.addColorStop(.20,c('gold',.85));
      falloff.addColorStop(.56,c('gold',.30)); falloff.addColorStop(1,c('gold',0));
      q.fillStyle=falloff; q.fillRect(0,0,128,128);
      state.lightField={field,stamp,ctx:field.getContext('2d'),pattern:g.createPattern(field,'no-repeat')};
    }
    const {field,stamp,ctx,pattern}=state.lightField, radius=S*.78;
    ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.fillStyle='#000';ctx.fillRect(0,0,field.width,field.height);
    // 最大值合成使折角处的相邻采样不会叠成突然变亮的光团。
    ctx.globalCompositeOperation='lighten';
    const profile=[[0,.62],[.017,.55],[.137,.18],[.388,0]];
    for(let i=0;i<=48;i++) {
      const behind=.388*i/48;let power=0;
      for(let j=1;j<profile.length;j++)if(behind<=profile[j][0]) {
        power=lerp(profile[j-1][1],profile[j][1],(behind-profile[j-1][0])/(profile[j][0]-profile[j-1][0]));break;
      }
      const [x,y]=lightPath(P,u-behind);ctx.globalAlpha=power * strength;ctx.drawImage(stamp,x-radius,y-radius,radius*2,radius*2);
    }
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';return pattern;
  }

  /* ── P11-A 光绕不可能三角 · 数学/几何 ── */
  def('p11p', 9, M('11', '目标', '数学 · 几何', '在用户能接受的等待时间里', '三条边是三个目标，看上去首尾相连', '三个都想要？【光绕一圈也停不下来】'), (g, t, state = {}, _k, lt) => {
    const C = cam(...ISO), F = fit(C), S = 792 / F.w, ox = 540 - F.cx * S, oy = 640 - F.cy * S;
    const local = lt ?? t, tradeoffAt = 9.859542;
    // 光路在最后一句之前闭合，收尾留给三项目标的取舍。
    const LAP = 7.22, p = cl(t / LAP), u = 3 * ez.io2(p);
    const residual = 1 - seg(local, tradeoffAt, tradeoffAt + .68);
    const light = residual > .005 ? surfaceLight(g, makeProj(C, S, ox, oy), S, u, state, residual) : null;
    const tintFor = () => () => light;
    halo(g, 540, 640, 520, 'ink', .05);
    const P = scene(g, C, S, ox, oy, true, tintFor);
    // 光头、拖尾与表面受光共用同一条可见面中线。
    for (let j = 0; j < 60; j++) { const uu = u - j * .008, [x, y] = lightPath(P,uu); spark(g, x, y, (j ? 5 : 11) - j * .05, 'gold', (1 - j / 60) ** 1.4 * .9 * residual); }
    drawTradeoff(g, P, local, tradeoffAt);
    centeredLabels(g, P, emphasis(local));
  });

  /* ── P11-B 换个角度看 · 数学/几何 ── 正面看是闭合的三角；转过去就露出缺口 */
  def('p11q', 10, M('11', '目标', '数学 · 几何', '在用户能接受的等待时间里', '正面看，三个目标像能同时满足；换个角度就合不上', '看着能兼得，【转过去就有缺口】'), (g, t) => {
    const r1 = ez.io(seg(t, 2.2, 4.4)), r0 = ez.io(seg(t, 6.6, 8.6)), rot = r1 * (1 - r0);
    const sway = Math.sin(t * 1.3) * .015;
    const az = ISO[0] + rot * .62 + sway, el = ISO[1] - rot * .1 + Math.sin(t * .9) * .008;
    const C = cam(az, el), F0 = fit(cam(...ISO)), S = 480 / F0.w;
    const F = fit(C), ox = 520 - F.cx * S, oy = 740 - F.cy * S;
    const iso = Math.abs(az - ISO[0]) < .03 && Math.abs(el - ISO[1]) < .03;
    const P = scene(g, C, S, ox, oy, iso, () => null);
    // 光沿边的边缘细线（等轴视角时亮，提示「看起来闭合」）
    const closed = 1 - cl(rot * 4);
    for (let j = 0; j < 60; j++) { const uu = (t * .25 + j / 60) * 3, [x, y] = P(pathPt(uu)); spark(g, x, y, 2.2, 'ink', .25 * closed); }
    // 缺口：z 柱的顶端与 x 柱的起点
    const gp = cl((rot - .4) / .6);
    if (gp > 0) { const a = P([N + .5, N + .5, N]), b = P([.5, .5, 1]); g.save(); dash(g, 6, 7); ln(g, a[0], a[1], b[0], b[1], c('red', .9 * gp), 2); g.restore(); spark(g, a[0], a[1], 6, 'red', gp); spark(g, b[0], b[1], 6, 'red', gp); T(g, '缺口', (a[0] + b[0]) / 2 + 24, (a[1] + b[1]) / 2, 'label', { col: c('red', gp) }); }
    // 未接入正片。这一镜相机在转，tips() 按屏幕方向取极值，端点会随转动换位；
    // 若要启用，需把端点固定到等轴视角那一帧再取。
    labels(g, P, S, null);
    T(g, rot > .5 ? '换个角度：三条边其实接不上' : '正面看：好像三样都能要', 540, 1190, 'body', { al: 'center', col: rot > .5 ? c('red', .9) : c('ink', .8) });
  });
})();
