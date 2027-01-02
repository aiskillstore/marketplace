/* 换种画面 v2 · 画布工具。逻辑坐标 = 成片 1080×1440，字号直接对应 pages/page.css。 */
(function () {
  const W = 1080, H = 1440;
  // 色板：每色一个身份（见 质感规范.md）
  const P = { bg: '#050505', ink: '242,242,240', gold: '243,195,101', hi: '255,231,173', cyan: '103,225,209', red: '228,84,84' };
  const c = (k, a = 1) => `rgba(${P[k]},${a})`;
  // 以恢复反光的机柜和显卡为参照：暖金、青绿、银白反射与近白亮芯。
  // 中性色沿用 7 秒银白球；文字只同步 P 的色相，不加发光。
  const LIGHT = {
    ink: { body: '#f2f2f0', edge: '#bec8c5', core: '#fffdf5' },
    gold: { body: '#f3c365', edge: '#ffe7ad', core: '#fff8df' },
    hi: { body: '#ffe7ad', edge: '#fff3cc', core: '#fffbed' },
    cyan: { body: '#67e1d1', edge: '#b2f8e8', core: '#effff8' },
    red: { body: '#e45454', edge: '#ff9690', core: '#ffe4dc' }
  };
  function lightColor(k, a = 1, part = 'core') {
    const hex = (LIGHT[k] || LIGHT.ink)[part];
    return `rgba(${[1,3,5].map(i => parseInt(hex.slice(i,i+2),16)).join(',')},${cl(a)})`;
  }
  function materialGradient(g, k, x0, y0, x1, y1, a = 1) {
    const gr = g.createLinearGradient(x0,y0,x1,y1);
    const colored = k === 'cyan' || k === 'gold' || k === 'hi';
    // 深色面承接窄亮反射；保留颜色本身，不把整块材料填成同一亮度。
    const stops = colored
      ? [[0,.92,'edge'],[.12,.88,'body'],[.37,.48,'body'],[.46,.94,'edge'],[.50,1,'core'],[.55,.84,'body'],[.82,.56,'body'],[1,.90,'edge']]
      : [[0,.70,'edge'],[.16,.35,'body'],[.38,.18,'body'],[.47,.64,'edge'],[.50,.86,'core'],[.55,.38,'body'],[.82,.18,'body'],[1,.48,'edge']];
    for (const [at,opacity,part] of stops) gr.addColorStop(at,lightColor(k,opacity*a,part));
    return gr;
  }
  // 填充调用方已有的路径，保持轮廓、透视与状态透明度；中性色不添加光晕。
  function fillLight(g,k,x0,y0,x1,y1,a=1) {
    g.save(); g.fillStyle=materialGradient(g,k,x0,y0,x1,y1,a);
    if(k==='gold'||k==='cyan'||k==='hi') {
      g.shadowColor=lightColor(k,.55*cl(a),'body');
      g.shadowBlur=Math.min(12,Math.max(4,Math.min(Math.abs(x1-x0),Math.abs(y1-y0))*.28));
    }
    g.fill(); g.restore();
  }
  const lightTextures=new WeakMap();
  function lightTexture(source,k,sourceTone=k) {
    const cacheKey=k+'-'+sourceTone;
    let cached=lightTextures.get(source);if(!cached){cached={};lightTextures.set(source,cached);}
    if(cached[cacheKey])return cached[cacheKey];
    // 从原贴图的青/金色差提取发光层；灰色机壳、黑字和透明边缘不被涂亮。
    // SVG 颜色矩阵不读取像素，file:// 下也可使用，且只在贴图加载时执行。
    const ns='http://www.w3.org/2000/svg',prefix=`inference-light-${cacheKey}`;
    if(!document.getElementById(prefix+'-body')) {
      const svg=document.createElementNS(ns,'svg');svg.setAttribute('width','0');svg.setAttribute('height','0');
      svg.style.position='absolute';svg.setAttribute('aria-hidden','true');
      for(const part of ['body','core']) {
        const f=document.createElementNS(ns,'filter');f.id=prefix+'-'+part;
        f.setAttribute('color-interpolation-filters','sRGB');
        const matrix=document.createElementNS(ns,'feColorMatrix'),rgb=[1,3,5].map(i=>parseInt(LIGHT[k][part].slice(i,i+2),16)/255);
        const alpha=sourceTone==='cyan'?(part==='body'?[-2.4,1.2,1.2,0,0]:[-4.2,2.1,2.1,-.9,0]):(part==='body'?[1.75,0,-1.75,0,0]:[3.3,0,-3.3,-.9,0]);
        matrix.setAttribute('type','matrix');matrix.setAttribute('values',rgb.flatMap(v=>[0,0,0,0,v]).concat(alpha).join(' '));
        f.append(matrix);svg.append(f);
      }
      document.body.append(svg);
    }
    const layer=document.createElement('canvas'),cv=document.createElement('canvas');
    layer.width=cv.width=source.naturalWidth||source.width;layer.height=cv.height=source.naturalHeight||source.height;
    const m=layer.getContext('2d'),g=cv.getContext('2d');
    m.filter=`url(#${prefix}-body)`;m.drawImage(source,0,0);
    g.filter='blur(8px)';g.globalAlpha=.48;g.drawImage(layer,0,0);
    g.filter='none';g.globalAlpha=.82;g.drawImage(layer,0,0);
    m.clearRect(0,0,layer.width,layer.height);m.filter=`url(#${prefix}-core)`;m.drawImage(source,0,0);
    g.globalCompositeOperation='screen';g.globalAlpha=.92;g.drawImage(layer,0,0);
    return cached[cacheKey]=cv;
  }
  // 保留原图的金属反射和暗部，仅用低强度色光将不同贴图归入同一色板。
  // source-atop 保持原始透明边缘；加载时缓存，不在播放时重新处理。
  function reflectiveTexture(source) {
    const cv=document.createElement('canvas');cv.width=source.naturalWidth||source.width;cv.height=source.naturalHeight||source.height;
    const g=cv.getContext('2d');g.drawImage(source,0,0);
    g.globalCompositeOperation='source-atop';g.globalAlpha=.12;
    for(const tone of ['cyan','gold'])g.drawImage(lightTexture(source,tone),0,0);
    g.globalCompositeOperation='source-over';g.globalAlpha=1;return cv;
  }
  // 字号层级：只允许这几档（page.css）
  const TY = {
    title: { s: 56, ls: .02 }, cap: { s: 42, ls: .02 }, num: { s: 40, ls: .02 }, label: { s: 30, ls: .04 },
    sub: { s: 24, ls: .06 }, body: { s: 22, ls: .05 }, kick: { s: 21, ls: .26 }, tag: { s: 19, ls: .20 },
    small: { s: 18, ls: .14 }, note: { s: 16, ls: .10 }, foot: { s: 14, ls: .20 }
  };
  const F = '"Smiley Sans"';
  const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, seg = (t, a, b) => cl((t - a) / (b - a));
  const ez = {
    o2: t => 1 - (1 - t) ** 2, o3: t => 1 - (1 - t) ** 3, o5: t => 1 - (1 - t) ** 5, i2: t => t * t, i3: t => t * t * t,
    io: t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, io2: t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2,
    back: t => { const k = 1.5; return 1 + (k + 1) * (t - 1) ** 3 + k * (t - 1) ** 2; }
  };
  function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function setFont(g, role) { const r = TY[role]; g.font = `${r.s}px ${F}`; g.letterSpacing = (r.s * r.ls).toFixed(1) + 'px'; }
  function T(g, s, x, y, role = 'body', o = {}) {
    g.save(); setFont(g, role); g.fillStyle = o.col || c('ink', o.a ?? (role === 'cap' || role === 'title' || role === 'label' || role === 'num' ? 1 : .8));
    if (o.alpha != null) g.globalAlpha *= o.alpha;
    g.textAlign = o.al || 'left'; g.textBaseline = o.bl || 'alphabetic'; g.fillText(s, x, y); g.restore();
  }
  function TW(g, s, role) { g.save(); setFont(g, role); const w = g.measureText(s).width; g.restore(); return w; }
  const TAU = Math.PI * 2;
  function circ(g, x, y, r) { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
  function ln(g, x1, y1, x2, y2, col, w = 1.5) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
  // 薄亮边与有色中层分开，光晕不盖住相邻线条。
  function glowStroke(g, k, w = 3, a = 1) {
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = c(k, .045 * a); g.lineWidth = w * 5; g.stroke();
    g.strokeStyle = c(k, .14 * a); g.lineWidth = w * 2.2; g.stroke();
    g.strokeStyle = c(k, .9 * a); g.lineWidth = w; g.stroke();
    g.strokeStyle = lightColor(k, .52 * a); g.lineWidth = w * .36; g.stroke();
    g.restore();
  }
  // 沿已有几何描出细丝：窄亮芯、染色边和轻微溢光，保持相邻丝线可分辨。
  function filamentStroke(g, k, w = 1, a = 1) {
    if (a <= .003) return;
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = lightColor(k, .035 * a, 'body'); g.lineWidth = w * 4; g.stroke();
    g.strokeStyle = lightColor(k, .10 * a, 'body'); g.lineWidth = w * 1.8; g.stroke();
    g.strokeStyle = lightColor(k, .76 * a, 'edge'); g.lineWidth = w * .72; g.stroke();
    g.strokeStyle = lightColor(k, .58 * a, 'core'); g.lineWidth = w * .26; g.stroke();
    g.restore();
  }
  // 取 Decode 微距中清晰的珠光点作为材质：实体亮芯与青绿边分开，外晕柔和。
  // r 是可见珠体的半径；仅用于可辨识节点，不替换模型球里的微粒。
  const JEWELS = {};
  function jewelSpark(g, x, y, r, k = 'cyan', a = 1) {
    if (a <= .003 || r <= 0) return;
    if (!JEWELS[k]) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 160;
      const b = cv.getContext('2d'), center = 80, radius = 18;
      const haze = b.createRadialGradient(center, center, 0, center, center, 78);
      haze.addColorStop(0, lightColor(k, .42, 'edge'));
      haze.addColorStop(.23, lightColor(k, .28, 'body'));
      haze.addColorStop(.48, lightColor(k, .065, 'body'));
      haze.addColorStop(1, lightColor(k, 0, 'body'));
      b.fillStyle = haze; b.fillRect(0, 0, 160, 160);
      const body = b.createRadialGradient(75, 74, 0, 80, 80, 19);
      body.addColorStop(0, lightColor(k, 1, 'core'));
      body.addColorStop(.44, lightColor(k, 1, 'core'));
      body.addColorStop(.78, lightColor(k, .98, 'edge'));
      body.addColorStop(1, lightColor(k, .92, 'body'));
      b.beginPath(); b.arc(center, center, radius, 0, TAU); b.fillStyle = body; b.fill();
      b.strokeStyle = lightColor(k, .76, 'core'); b.lineWidth = .8; b.stroke();
      JEWELS[k] = cv;
    }
    const size = r * 160 / 18;
    g.save(); g.globalAlpha *= cl(a); g.globalCompositeOperation = 'lighter';
    g.drawImage(JEWELS[k], x - size / 2, y - size / 2, size, size); g.restore();
  }
  // Follow the glass face with a single bundle of curved, converging filaments.
  function slabFilaments(g, cx, y, hw, hd, layer, k, a, glow, t) {
    const count = 8;
    const bend = Math.sin(layer * 1.47 + t * .72) * .105;
    const pulse = (t * (.49 + (layer % 3) * .07) + layer * .236) % 1;
    const carrier = (layer + 3) % count;
    for (let j = 0; j < count; j++) {
      const spread = j / (count - 1) * 2 - 1;
      const startX = cx + hw * (-.82 + .11 * Math.abs(spread));
      const endX = cx + hw * (.82 - .04 * Math.abs(spread));
      const startY = y + hd * .075 * spread;
      const endY = y + hd * .022 * spread;
      const controlY = y + hd * (bend + .50 * spread);
      const pointY = p => lerp(lerp(startY, controlY, p), lerp(controlY, endY, p), p);
      g.beginPath();
      g.moveTo(startX, startY);
      g.quadraticCurveTo((startX + endX) / 2, controlY, endX, endY);
      const middle = 1 - Math.abs(spread);
      filamentStroke(g, k, .48 + middle * .30, a * (.115 + middle * .09 + .17 * glow));
      if (j !== carrier) continue;

      const strength = a * (glow * .71 + (layer % 3 === 1 ? .35 : 0)) * Math.sin(pulse * Math.PI);
      if (strength < .055) continue;
      const start = Math.max(0, pulse - .16), mid = (start + pulse) / 2;
      const x = lerp(startX, endX, pulse), y1 = pointY(pulse), y0 = pointY(start);
      g.beginPath();
      g.moveTo(lerp(startX, endX, start), y0);
      g.quadraticCurveTo(lerp(startX, endX, mid), 2 * pointY(mid) - (y0 + y1) / 2, x, y1);
      filamentStroke(g, k, .9, strength);
      jewelSpark(g, x, y1, Math.min(2.6, hw * .018), k, strength);
    }
  }
  function halo(g, x, y, r, k, a) { if (a <= 0) return; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c(k, a)); gr.addColorStop(.35, c(k, a * .3)); gr.addColorStop(1, c(k, 0)); g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore(); }
  // 关键点与流动微粒共用受光，细环仍表示节点边界。
  function node(g, x, y, k = 'ink', r = 8, ring = true) { particle(g, x, y, r * 1.25, k); if (ring) { circ(g, x, y, r + 7); g.strokeStyle = c(k, .35); g.lineWidth = 1.5; g.stroke(); } }
  function dash(g, on = 6, off = 8) { g.setLineDash([on, off]); }
  // 页面骨架：顶部信息条 / 标题 / 主面板（无框）/ 字幕 / 页脚
  function chrome(g, o) {
    T(g, o.kick, 90, 96, 'kick', { col: c('gold') });
    T(g, o.kind, 990, 96, 'tag', { al: 'right', a: .58 });
    T(g, o.title, 90, 196, 'title');
    if (o.sub) T(g, o.sub, 90, 246, 'sub');
    if (o.cap) {
      const parts = o.cap.split(/(【[^】]*】)/).filter(Boolean).map(p => p[0] === '【' ? [p.slice(1, -1), c('gold')] : [p, c('ink')]);
      const tot = parts.reduce((s, p) => s + TW(g, p[0], 'cap'), 0); let x = 540 - tot / 2;
      for (const [s, col] of parts) { T(g, s, x, 1300, 'cap', { col }); x += TW(g, s, 'cap'); }
    }
    T(g, o.foot || '', 90, 1392, 'foot', { a: .58 });
    T(g, o.page, 990, 1392, 'foot', { al: 'right', a: .58 });
  }
  // 发光粒子：预渲染径向贴图（亮芯 + 柔光），加色叠加
  const SPR = {};
  function sprite(k) { if (k === 'cyan' || k === 'gold' || k === 'hi') return grainSprite(k); if (SPR[k]) return SPR[k]; const cv = document.createElement('canvas'); cv.width = cv.height = 96; const x = cv.getContext('2d'); const gr = x.createRadialGradient(48, 48, 0, 48, 48, 48); gr.addColorStop(0, c(k, 1)); gr.addColorStop(.09, c(k, .95)); gr.addColorStop(.22, c(k, .34)); gr.addColorStop(.5, c(k, .07)); gr.addColorStop(1, c(k, 0)); x.fillStyle = gr; x.fillRect(0, 0, 96, 96); return SPR[k] = cv; }
  function spark(g, x, y, r, k = 'ink', a = 1) { if (a <= 0.003 || r <= 0) return; const s = sprite(k), ga = g.globalAlpha, op = g.globalCompositeOperation; g.globalAlpha = ga * Math.min(1, a); g.globalCompositeOperation = 'lighter'; g.drawImage(s, x - r * 4.5, y - r * 4.5, r * 9, r * 9); g.globalAlpha = ga; g.globalCompositeOperation = op; }
  // 小贴图只按五种颜色缓存；不在每帧、每粒创建渐变或阴影。
  const GRAINS = {};
  function grainSprite(k) {
    if (GRAINS[k]) return GRAINS[k];
    const cv = document.createElement('canvas'); cv.width = cv.height = 96;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(48,48,0,48,48,48);
    const emissive = k === 'cyan' || k === 'gold' || k === 'hi';
    gr.addColorStop(0, lightColor(k,1));
    gr.addColorStop(.075, lightColor(k,1));
    gr.addColorStop(.14, lightColor(k,.96,'edge'));
    gr.addColorStop(.185, lightColor(k,.72,emissive?'edge':'body'));
    gr.addColorStop(.25, lightColor(k,emissive?.30:.20,'body'));
    gr.addColorStop(.5, lightColor(k,emissive?.065:.035,'body'));
    gr.addColorStop(1, lightColor(k,0,'body'));
    g.fillStyle = gr; g.fillRect(0,0,96,96);
    return GRAINS[k] = cv;
  }
  function particle(g, x, y, r, k = 'ink', a = 1) {
    if (a <= .003 || r <= 0) return;
    const ga = g.globalAlpha, op = g.globalCompositeOperation;
    g.globalAlpha = ga * Math.min(1,a); g.globalCompositeOperation = 'lighter';
    g.drawImage(grainSprite(k), x-r*4.5, y-r*4.5, r*9, r*9);
    g.globalAlpha = ga; g.globalCompositeOperation = op;
  }
  const SC = {};
  function def(id, period, meta, draw, setup) { SC[id] = { id, period, meta, draw, setup }; }
  const live = new Set();
  function mount(cv, id, opts = {}) {
    const sc = SC[id]; if (!sc) return;
    const st = { cv, sc, g: cv.getContext('2d'), S: {}, visible: true, t0: performance.now(), off: opts.offset || 0 };
    st.size = () => { const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); const w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; st.S = {}; } st.k = w / W; };
    st.render = time => {
      st.size(); const g = st.g; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setLineDash([]);
      g.fillStyle = P.bg; g.fillRect(0, 0, cv.width, cv.height);
      g.setTransform(st.k, 0, 0, st.k, 0, 0);
      const bgG = g.createRadialGradient(540, 700, 0, 540, 700, 900); bgG.addColorStop(0, 'rgba(12,13,15,1)'); bgG.addColorStop(.7, 'rgba(5,5,5,1)'); bgG.addColorStop(1, 'rgba(3,3,3,1)');
      g.fillStyle = bgG; g.fillRect(0, 0, W, H);
      const t = ((time % sc.period) + sc.period) % sc.period;
      g.save(); sc.draw(g, t, st.S, st.k); g.restore();
      g.save(); g.setLineDash([]); chrome(g, sc.meta); g.restore();
    };
    if (opts.freeze != null) { st.render(opts.freeze); return st; }
    live.add(st); return st;
  }
  function unmount(st) { live.delete(st); }
  (function loop(now) { for (const st of live) if (st.visible) st.render((now - st.t0) / 1000 + st.off); requestAnimationFrame(loop); })(performance.now());
  window.K = { spark: particle, referenceSpark: spark, sprite, LIGHT, lightColor, materialGradient, fillLight, lightTexture, reflectiveTexture, filamentStroke, jewelSpark, slabFilaments, W, H, P, c, TY, cl, lerp, seg, ez, rng, T, TW, TAU, circ, rr, ln, glowStroke, halo, node, dash, def, SC, mount, unmount, live, setFont };
})();
