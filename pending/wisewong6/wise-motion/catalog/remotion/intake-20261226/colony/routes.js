// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import * as S from './field.js';
const D = Math.PI / 180;
const TAU = Math.PI * 2;
const SENSORS7 = [-54, -36, -18, 0, 18, 36, 54].map((a) => a * D);
function ruleSandbox({ mag = 1, lead = 0, steadyWalk = false } = {}) {
  const W = 1080 * mag, H = 1200 * mag, CELL = 5 * mag;
  const decayRate = 0.0155;
  const SANDBOX_SD = 88 * mag;
  const X0 = 256 * mag, Y0 = 934 * mag, H0 = -0.78;
  const WALK = 4.68 * mag, EXIT = (steadyWalk ? 4.68 : 6.40) * mag, TAIL = 13 * mag, FORK_STEP = 2.52 * mag;
  const FORK_X = 540 * mag, FORK_Y = 900 * mag;
  const walkTurn = (f) => {
    const u = Math.min(1.3, f / 180);
    return f < 180 ? (-0.0145 * Math.cos(u * Math.PI * 2.05)) : 0.004;
  };
  const scores = new Float32Array(SENSORS7.length);
  function yLeft(u) {
    return [
      (540 - 275 * Math.pow(u, 0.92) - Math.sin(u * Math.PI) * 24) * mag,
      (655 - 295 * Math.pow(u, 1.06)) * mag,
    ];
  }
  function yRight(u) {
    return [
      (540 + 285 * Math.pow(u, 0.90) + Math.sin(u * Math.PI) * 22) * mag,
      (655 - 315 * Math.pow(u, 1.04)) * mag,
    ];
  }
  function stampOrganic(field, x, y, amount, spread, rng) {
    S.deposit(field, x, y, amount);
    for (let s = 0; s < 3; s++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * spread;
      S.deposit(field, x + Math.cos(a) * r, y + Math.sin(a) * r, amount * 0.55);
    }
  }
  // Frames -lead..0 of the walk, integrated backwards from its first frame.
  // Index (lead + f) * 3 holds x, y and heading of frame f.
  const entry = new Float32Array((lead + 1) * 3);
  for (let j = 0, x = X0, y = Y0, h = H0; j <= lead; j++) {
    const o = (lead - j) * 3;
    entry[o] = x; entry[o + 1] = y; entry[o + 2] = h;
    const earlier = wrapAngle(h - walkTurn(-j - 1));
    x -= Math.cos(h) * WALK; y -= Math.sin(h) * WALK; h = earlier;
  }
  return {
    kind: 'custom',
    worldW: W, worldH: H, cell: CELL, count: 1, seed: 303,
    decayRate,
    mag, lead, entry, tail: TAIL, X0, Y0, H0, FORK_X, FORK_Y, FORK_STEP,
    sensorAngles: SENSORS7, sensorDist: SANDBOX_SD,
    create(cfg) {
      const rng = S.mulberry32(cfg.seed);
      const ants = {
        x: new Float32Array([X0]), y: new Float32Array([Y0]), h: new Float32Array([H0]),
        alive: new Uint8Array([1]), e: new Float32Array([1]),
        lastPick: new Int8Array([3]), dist: new Float32Array([0]),
      };
      const field = S.createField(cfg.worldW, cfg.worldH, cfg.cell);
      // Whatever arrived before frame 0 is older than the trail laid on screen.
      // Its own generator keeps the run identical to the lone-ant sandbox.
      if (lead > 0) {
        const older = S.mulberry32(cfg.seed ^ 0x51ed270b);
        for (let j = lead; j >= 1; j--) {
          const o = (lead - j) * 3, h = entry[o + 2];
          stampOrganic(field, entry[o] - Math.cos(h) * TAIL, entry[o + 1] - Math.sin(h) * TAIL, 3.15, 13 * mag, older);
          S.evaporate(field, 0.0042, 0.010);
        }
      }
      return { cfg, rng, ants, field, frame: 0, N: 1, extra: { phase: 1, rho: 0, exploreCommit: 0, exploreH: 0 } };
    },
    step(col) {
      const { ants, field, rng, extra } = col;
      const f = col.frame;

      if (f < 300) {
        // ── Phase 1 & 2: Genuine Forward Locomotion (f 0..180 walk + deposit, f 180..300 exit + evaporate) ──
        extra.phase = f < 180 ? 1 : 2;
        let x = ants.x[0], y = ants.y[0], h = ants.h[0];
        if (ants.alive[0]) {
          const spd = f < 180 ? WALK : EXIT;
          const intrinsicTurn = walkTurn(f);
          h = wrapAngle(h + intrinsicTurn);
          const nx = x + Math.cos(h) * spd;
          const ny = y + Math.sin(h) * spd;
          ants.dist[0] += spd;
          ants.x[0] = nx; ants.y[0] = ny; ants.h[0] = h;
          x = nx; y = ny;
          if (f >= 180 && (nx > W + 80 * mag || ny < -80 * mag)) ants.alive[0] = 0;
        }

        if (f >= 10 && f < 180 && ants.alive[0]) {
          const tailX = x - Math.cos(h) * TAIL;
          const tailY = y - Math.sin(h) * TAIL;
          stampOrganic(field, tailX, tailY, 3.15, 13 * mag, rng);
        }
        // With a trail already behind the ant there is no reason to start
        // laying scent late. A generator of its own per frame keeps the run
        // identical under any seek order.
        if (lead > 0 && f < 10 && ants.alive[0]) {
          const fill = S.mulberry32((col.cfg.seed ^ 0x51ed270b) + f * 7919);
          stampOrganic(field, x - Math.cos(h) * TAIL, y - Math.sin(h) * TAIL, 3.15, 13 * mag, fill);
        }

        const rho = f < 180 ? 0.0042 : decayRate;
        extra.rho = rho;
        S.evaporate(field, rho, f < 180 ? 0.010 : 0.018);
        col.frame++;
        return;
      }

      // ── Phase 3 (f 300..540 · R04 选择): Seven probes at a prepared fork ──
      extra.phase = 3;
      if (f === 300) {
        field.a.fill(0);
        for (let i = 0; i <= 105; i++) {
          const u = i / 105;
          const sy = (955 - u * 305) * mag;
          const sx = (540 + Math.sin(u * Math.PI) * 2) * mag;
          stampOrganic(field, sx, sy, 1.95 + u * 0.55, 11 * mag, rng);
        }
        // The trunk continues past the bottom of the view so a column can
        // arrive on it. Same reason and same generator as the arriving trail.
        {
          const arriving = S.mulberry32(col.cfg.seed ^ 0x51ed270b);
          for (let i = 0; i <= 145; i++) {
            const u = i / 145;
            const sy = (1370 - u * 415) * mag;
            const sx = (540 + Math.sin(u * Math.PI) * 2) * mag;
            stampOrganic(field, sx, sy, 1.95, 11 * mag, arriving);
          }
        }
        for (let i = 0; i <= 170; i++) {
          const u = i / 170;
          const [lx, ly] = yLeft(u);
          stampOrganic(field, lx, ly, 0.88 * (1 - 0.35 * u), (10 + u * 3) * mag, rng);
        }
        for (let i = 0; i <= 220; i++) {
          const u = i / 220;
          const [rx, ry] = yRight(u);
          stampOrganic(field, rx, ry, 3.65 + 0.40 * Math.sin(u * Math.PI), (15 + u * 2) * mag, rng);
        }
        const [ox0, oy0] = yRight(0.44);
        for (let i = 0; i <= 95; i++) {
          const u = i / 95;
          const ox = ox0 - 85 * Math.pow(u, 1.05) * mag;
          const oy = oy0 - 185 * u * mag;
          stampOrganic(field, ox, oy, 1.52 * (1 - 0.15 * u), 11 * mag, rng);
        }
        S.evaporate(field, 0.0, 0.25);
        ants.alive[0] = 1;
        ants.x[0] = FORK_X; ants.y[0] = FORK_Y; ants.h[0] = -Math.PI * 0.5;
        ants.lastPick[0] = 3;
        extra.exploreCommit = 0;
        extra.exploreH = -Math.PI * 0.5;
      }

      const lf = f - 300;
      let x = ants.x[0], y = ants.y[0], h = ants.h[0];

      let best = 3;
      for (let i = 0; i < SENSORS7.length; i++) {
        const ang = h + SENSORS7[i];
        const px = x + Math.cos(ang) * SANDBOX_SD;
        const py = y + Math.sin(ang) * SANDBOX_SD;
        scores[i] = S.fieldAt(field, px, py) + 0.045 * Math.cos(SENSORS7[i]);
      }
      for (let i = 0; i < SENSORS7.length; i++) {
        if (scores[i] > scores[best]) best = i;
      }

      // A scheduled change of policy for the teaching example. Neither
      // the sign nor the desired branch is part of the sampling rule.
      let pick = best;
      if (lf >= 158 && (lf - 158) % 28 === 0) {
        pick = sampleIndexLocal(scores, SENSORS7.length, 1.85, 0.92, rng);
        if (pick !== best) {
          extra.exploreCommit = 18;
          extra.exploreH = wrapAngle(h + SENSORS7[pick]);
        }
      }

      let dAng;
      if (extra.exploreCommit > 0) {
        extra.exploreCommit--;
        const error = wrapAngle(extra.exploreH - h);
        for (let i = 0; i < SENSORS7.length; i++) {
          if (Math.abs(SENSORS7[i] - error) < Math.abs(SENSORS7[pick] - error)) pick = i;
        }
        dAng = error * 0.20;
      } else {
        let steerAng = SENSORS7[pick];
        if (pick > 0 && pick < SENSORS7.length - 1) {
          const l = scores[pick] - scores[pick - 1];
          const r = scores[pick] - scores[pick + 1];
          steerAng += 0.22 * (SENSORS7[pick + 1] - SENSORS7[pick - 1]) * (l - r) / (l + r + 1e-6);
        }
        dAng = steerAng * 0.15;
      }

      if (dAng > 0.14) dAng = 0.14;
      else if (dAng < -0.14) dAng = -0.14;

      h = wrapAngle(h + dAng);
      const stepSpd = lf < 162 ? FORK_STEP : 2.15 * mag;
      const nx = Math.max(90 * mag, Math.min(W - 90 * mag, x + Math.cos(h) * stepSpd));
      const ny = Math.max(170 * mag, Math.min(H - 90 * mag, y + Math.sin(h) * stepSpd));

      ants.dist[0] += Math.hypot(nx - x, ny - y);
      ants.x[0] = nx; ants.y[0] = ny; ants.h[0] = h;
      ants.lastPick[0] = pick;

      if (lf > 12) {
        stampOrganic(field, nx - Math.cos(h) * 48 * mag, ny - Math.sin(h) * 48 * mag, lf < 162 ? 1.15 : 0.85, 9 * mag, rng);
      }

      extra.rho = 0.0018;
      S.evaporate(field, 0.0018, 0.005);
      col.frame++;
    },
  };
}
function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

function barkSDF(x, y, b) {
  const dx = x - b.cx, dy = y - b.cy;
  const c = Math.cos(-b.rot), s = Math.sin(-b.rot);
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const ex = lx / b.rx, ey = ly / b.ry;
  const r = Math.hypot(ex, ey);
  if (r < 1e-6) return { d: -Math.min(b.rx, b.ry), nx: 1, ny: 0 };
  const gx = ex / b.rx, gy = ey / b.ry;
  const gm = Math.hypot(gx, gy) || 1;
  const dist = (r - 1) / (gm / r);
  const lnx = gx / gm, lny = gy / gm;
  const cw = Math.cos(b.rot), sw = Math.sin(b.rot);
  return { d: dist, nx: lnx * cw - lny * sw, ny: lnx * sw + lny * cw };
}

function insideAnyBark(x, y, barks, pad = 0) {
  for (let i = 0; i < barks.length; i++) {
    if (barks[i].active === false) continue;
    if (barkSDF(x, y, barks[i]).d < pad) return true;
  }
  return false;
}

function deposit3x3(f, x, y, amt) {
  const cx = Math.floor(x / f.cell), cy = Math.floor(y / f.cell);
  for (let oy = -1; oy <= 1; oy++) {
    const yy = cy + oy;
    if (yy < 0 || yy >= f.gh) continue;
    for (let ox = -1; ox <= 1; ox++) {
      const xx = cx + ox;
      if (xx < 0 || xx >= f.gw) continue;
      const w = (ox === 0 && oy === 0) ? 0.44 : (ox === 0 || oy === 0) ? 0.11 : 0.03;
      const idx = yy * f.gw + xx;
      const nv = f.a[idx] + amt * w;
      f.a[idx] = nv > 30 ? 30 : nv;
    }
  }
}

function evapSmooth(f, rho, diffuse, residue, evaporation = rho) {
  const { gw, gh, a, b } = f;
  const keep = 1 - rho, d4 = diffuse * 0.25, self = 1 - diffuse;
  for (let j = 0; j < gh; j++) {
    const row = j * gw, up = j > 0 ? row - gw : row, dn = j < gh - 1 ? row + gw : row;
    for (let i = 0; i < gw; i++) {
      const idx = row + i;
      const l = i > 0 ? a[idx - 1] : a[idx], r = i < gw - 1 ? a[idx + 1] : a[idx];
      const mobile = a[idx] * self + (l + r + a[up + i] + a[dn + i]) * d4;
      const nv = mobile * keep;
      b[idx] = nv < 1e-4 ? 0 : nv;
      // Only mobile scent diffuses. Keep any sub-threshold remainder on
      // the surface so the sensing cutoff cannot erase a faint deposit.
      if (residue) residue[idx] = (residue[idx] + mobile) * (1 - evaporation) - b[idx];
    }
  }
  a.set(b);
}

function sampleIndexLocal(scores, n, T, topP, rng) {
  let bi = 0;
  for (let i = 1; i < n; i++) if (scores[i] > scores[bi]) bi = i;
  if (T <= 1e-6) return bi;
  const mx = scores[bi];
  if (mx <= -1e8) return bi;
  const w = new Float32Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    if (scores[i] <= -1e8) { w[i] = 0; continue; }
    w[i] = Math.exp((scores[i] - mx) / T);
    sum += w[i];
  }
  if (sum <= 0) return bi;
  const ord = [];
  for (let i = 0; i < n; i++) if (w[i] > 0) ord.push(i);
  ord.sort((a, b) => w[b] - w[a]);
  let acc = 0, cut = ord.length;
  for (let k = 0; k < ord.length; k++) {
    acc += w[ord[k]] / sum;
    if (acc >= topP) { cut = k + 1; break; }
  }
  let kept = 0;
  for (let k = 0; k < cut; k++) kept += w[ord[k]];
  let r = rng() * kept;
  for (let k = 0; k < cut; k++) {
    r -= w[ord[k]];
    if (r <= 0) return ord[k];
  }
  return ord[cut - 1];
}

function buildSpatialGrid(ax, ay, N, W, H, cell, maxY = 1e9) {
  const c = Math.max(12, cell), inv = 1 / c;
  const gw = Math.ceil(W * inv) + 1, gh = Math.ceil(H * inv) + 1;
  const head = new Int32Array(gw * gh).fill(-1);
  const next = new Int32Array(N).fill(-1);
  for (let i = 0; i < N; i++) {
    if (ay[i] > maxY) continue;
    const gx = Math.max(0, Math.min(gw - 1, Math.floor(ax[i] * inv)));
    const gy = Math.max(0, Math.min(gh - 1, Math.floor(ay[i] * inv)));
    const ci = gy * gw + gx;
    next[i] = head[ci];
    head[ci] = i;
  }
  return { gw, gh, inv, head, next };
}

const HW_PROBES = [-1.15, -0.82, -0.52, -0.26, 0, 0.26, 0.52, 0.82, 1.15];
const TRIBARK_PROBES = [-1.12, -0.86, -0.64, -0.44, -0.28, -0.14, 0, 0.14, 0.28, 0.44, 0.64, 0.86, 1.12];


// A diffuse initial column; no path geometry is read while walking.
function initialTrail(f, x, y, length) {
  const sigma = 21, range = Math.ceil(3*sigma/f.cell);
  const cx = Math.floor(x/f.cell), cy = Math.floor(y/f.cell);
  for (let j=cy-range; j<=cy+range; j++) {
    for (let i=cx-range; i<=cx+range; i++) {
      if (i<0 || i>=f.gw || j<0 || j>=f.gh) continue;
      const r2 = ((i+.5)*f.cell-x)**2 + ((j+.5)*f.cell-y)**2;
      f.a[j*f.gw+i] += length * .05 * Math.exp(-r2/(2*sigma*sigma));
    }
  }
}

// ── 2B. EMERGENT 3-LANE HIGHWAY (S3-rules R05 · Couzin & Franks 2003) ─────────
// A busy, already established trail. Prepare a loose staggered procession
// and a single scent ridge. Workers have no assigned lanes,
// waypoints or remote target vector. Food and nest have local catchments.
function emergentHighway({ seed = 30706, count = 34 } = {}) {
  const W = 1080, H = 1440, CELL = 6;
  const prey = { x: 540, y: 222, r: 52 };
  const nest = { x: 540, y: 1170, r: 52 };
  const foodTurnRadius = 27, nestTurnRadius = 35;
  return {
    kind: 'custom', worldW: W, worldH: H, cell: CELL, count, seed,
    prey, nest, barks: [],
    create(cfg) {
      const rng = S.mulberry32(cfg.seed), N = cfg.count;
      const ants = {
        x: new Float32Array(N), y: new Float32Array(N), h: new Float32Array(N),
        alive: new Uint8Array(N).fill(1), e: new Float32Array(N).fill(1),
        carry: new Uint8Array(N), stack: new Uint8Array(N),
      };
      const spd = new Float32Array(N), sizeMul = new Float32Array(N);
      const turning = new Int8Array(N), departure = new Float32Array(N);
      const field = S.createField(W, H, CELL);
      for (let y = prey.y; y <= nest.y; y += CELL) initialTrail(field, prey.x, y, CELL);

      const span = nest.y - prey.y;
      const loaded = Math.floor(N / 2);
      for (let i = 0; i < N; i++) {
        const laden = i < loaded;
        ants.carry[i] = +laden;
        const rank = laden ? i : i - loaded;
        const pitch = (span - 16) / Math.max(1, (laden ? loaded : N-loaded)-1);
        const flank = rank % 2 ? 1 : -1;
        ants.y[i] = prey.y + 8 + rank*pitch + (rng()-.5)*10;
        // Begin with close oncoming pairs in the middle of the shot.
        // They clear one another by steering before the camera pulls out.
        const jitter=(rng()-.5)*28;
        const encounter = ants.y[i]>460 && ants.y[i]<944;
        ants.x[i] = prey.x + (encounter ? flank*(laden ? -10 : 39)
          : jitter + (laden ? 0 : flank*58));
        ants.h[i] = (laden ? 1 : -1)*Math.PI/2 + (rng()-.5)*.24;
        spd[i] = 2.70 + rng()*.08;
        sizeMul[i] = .93 + rng()*.14;
      }
      resolveContacts(ants, 46, W, H, []);
      addHistory(ants);
      return { cfg, rng, ants, field, frame:0, N, extra:{
        spd, sizeMul, turning, departure, deliveries:0
      }};
    },
    step(col) {
      const { ants:a, field, rng, extra:e, N } = col;
      const { x, y, h, carry } = a;
      const scores = new Float32Array(HW_PROBES.length);
      const next = new Float32Array(N);
      const pace = e.spd.slice();
      for (let i=0; i<N; i++) {
        const laden = carry[i], axis = (laden ? 1 : -1)*Math.PI/2;
        const end = laden ? nest : prey;
        const dx = end.x-x[i], dy = end.y-y[i];
        const near = dx*dx+dy*dy < 165*165;
        const neighbours = [];
        let openings = 0;
        for (let j=0; j<N; j++) {
          if (j===i) continue;
          const u=x[j]-x[i], v=y[j]-y[i];
          if (u*u+v*v > 130*130) continue;
          // As a carrier slows to turn at the nest, the next arrival
          // leaves two strides of braking room instead of overtaking it.
          if (laden && !e.turning[i] && dy<280 && v>0 && Math.abs(u)<40 && (carry[j] || e.turning[j])) {
            const room = Math.hypot(u,v)-44;
            pace[i] = Math.min(pace[i],Math.max(.55,room/2));
          }
          if (!carry[j]) openings += Math.sign(u)*(130-Math.hypot(u,v));
          if (carry[j] && !laden) neighbours.push(j);
        }
        // At the contact zone, turn toward food or toward the freer flank
        // at the nest. The turning radius limits curvature; the cargo is
        // handed over only upon actual contact with the patch.
        if (!e.turning[i] && near && (laden ? dy : -dy) < 4) {
          e.turning[i] = laden ? Math.sign(openings) || (rng()<.5 ? -1 : 1) : dx>0 ? 1 : -1;
          e.departure[i] = -axis;
        }
        if (e.turning[i]) {
          const error = wrapAngle(e.departure[i]-h[i]);
          const maxTurn = e.spd[i] / (e.departure[i] < 0 ? nestTurnRadius : foodTurnRadius);
          next[i] = wrapAngle(h[i]+e.turning[i]*maxTurn);
          if (Math.abs(error) <= maxTurn) {
            next[i] = e.departure[i];
            e.turning[i]=0;
          }
          continue;
        }
        for (let k=0; k<HW_PROBES.length; k++) {
          const d = HW_PROBES[k], angle = h[i]+d;
          const px = x[i]+Math.cos(angle)*47, py=y[i]+Math.sin(angle)*47;
          const raw = S.fieldAt(field,px,py);
          // A worker heading out senses oncoming carriers as well as the
          // same trail they follow. Pick a clear side of the local stream.
          let crowd = 0;
          for (const j of neighbours) {
            crowd += Math.exp(-((x[j]-px)**2 + (y[j]-py)**2)/(2*30**2));
          }
          scores[k] = (laden ? 1.5 : .8) * raw/(raw+1.7)
            + 1.4*Math.cos(angle-axis) + .5*Math.cos(d) - .80*crowd;
        }
        const pick=sampleIndexLocal(scores,HW_PROBES.length,.012,.90,rng);
        let turn = HW_PROBES[pick] * .35;
        if (near) {
          // Approach the local landing area, leaving room to turn.
          const correction = Math.max(0, Math.abs(dx) - (laden ? 0 : end.r+20));
          const approach = axis + (laden ? -1 : 1)*Math.sign(dx)*correction*.012;
          turn = wrapAngle(approach-h[i])*.37;
        }
        const cap = laden ? .10 : .18;
        next[i] = wrapAngle(h[i]+Math.max(-cap,Math.min(cap,turn))+(rng()-.5)*.014);
      }
      for (let i=0; i<N; i++) {
        h[i] = next[i];
        x[i] += Math.cos(h[i])*pace[i];
        y[i] += Math.sin(h[i])*pace[i];
      }
      const walked = yieldSteps(col, 46, W, H, [], [65,W-65,100,H-130]);
      for (let i=0; i<N; i++) {
        const end = carry[i] ? nest : prey;
        if (e.turning[i] && Math.hypot(x[i]-end.x,y[i]-end.y) <= end.r) {
          if (carry[i]) e.deliveries++;
          carry[i] = 1-carry[i];
        }
        deposit3x3(field,x[i],y[i],(carry[i] ? .52 : .25)*walked[i]);
      }
      recordHistory(col);
      evapSmooth(field,.0032,.035);
      col.frame++;
    }
  };
}

// Negative = left, positive = right, zero = no completed passage.
// Record the branch at the midline, but count only on reaching the far side.
function observePassage(state, i, bark, prevY, x, y) {
  const dy = y - bark.cy;
  if ((prevY < bark.cy) !== (dy < 0)) state.crossing[i] = x < bark.cx ? -1 : 1;
  if (Math.abs(dy) < bark.ry + 30) return 0;
  const side = Math.sign(dy);
  const branch = state.entry[i] === -side ? state.crossing[i] : 0;
  state.entry[i] = side;
  state.crossing[i] = 0;
  return branch;
}
function forageAroundBark({seed=41,mirror=false,gain=1,count=25}={}){
  const W=1080,H=1440,flip=mirror?-1:1;
  const nest={x:540-flip*239,y:1170,r:48},prey={x:nest.x,y:222,r:48};
  const bark={cx:540+flip*40,cy:696,rx:251,ry:99,rot:-.11*flip},barks=[bark];
  const stride=4.25,gap=40;
  // Leave passing room for laden traffic. The two clearances apply on
  // either side of the bark. They never depend on which way is shorter.
  const clearance=laden=>laden?45:115;
  const rimOffset=laden=>laden?-24:30;
  const parkedX=i=>-200-i*60; // Keep resting workers out of contact tests.
  function steerClear(x,y,h,dir,margin,target){
    // Bearings of the visible edges of the expanded chip, in the worker's frame.
    const c=Math.cos(bark.rot),s=Math.sin(bark.rot);
    const rx=bark.rx+margin,ry=bark.ry+margin;
    const u=((x-bark.cx)*c+(y-bark.cy)*s)/rx;
    const v=((y-bark.cy)*c-(x-bark.cx)*s)/ry;
    const z=u*u+v*v;
    const a=Math.atan2(v,u),span=Math.acos(Math.min(1,1/Math.sqrt(z)));
    const tangent=sign=>{
      const angle=a+span*sign;
      const tx=-rx*Math.sin(angle)*sign,ty=ry*Math.cos(angle)*sign;
      return Math.atan2(ty,tx)+bark.rot;
    };
    const lo=tangent(-1),hi=tangent(1);
    const score=angle=>Math.cos(angle-h)+.08*Math.cos(angle-target);
    const edge=score(lo)>score(hi)?lo:hi;
    if(z<1){
      const normal=Math.atan2(v/ry,u/rx)+bark.rot;
      return edge+wrapAngle(normal-edge)*Math.min(.8,2*(1-z));
    }
    const off=Math.atan2(-v*ry,-u*rx)+bark.rot;
    if((y-bark.cy)*dir>0 &&
      (wrapAngle(target-off)<Math.min(wrapAngle(lo-off),wrapAngle(hi-off))||
       wrapAngle(target-off)>Math.max(wrapAngle(lo-off),wrapAngle(hi-off))))return target;
    return edge;
  }
  // At the nest sample returning workers' deposits, including the option
  // to explore on a faint trail. There is no branch flag for a journey.
  function scout(field,rng){
    const fan=TRIBARK_PROBES;
    const axis=Math.atan2(bark.cy-nest.y,bark.cx-nest.x);
    const scores=new Float32Array(fan.length);
    for(let k=0;k<fan.length;k++){
      const angle=axis+fan[k];
      let scent=0;
      for(let r=70;r<=134;r+=8){
        const x=nest.x+r*Math.cos(angle),y=nest.y+r*Math.sin(angle);
        scent+=S.fieldAt(field,x,y);
      }
      scores[k]=Math.log(1.2+gain*scent);
    }
    return axis+fan[sampleIndexLocal(scores,fan.length,.65,1,rng)];
  }
  return {
    kind:'custom',worldW:W,worldH:H,count,seed,nest,prey,barks,fps:90,
    create(cfg){
      const n=cfg.count,vec=()=>new Float32Array(n),ints=()=>new Int8Array(n);
      const a={x:vec(),y:vec(),h:vec(),alive:new Uint8Array(n),carry:new Uint8Array(n),
        ready:vec(),bearing:vec(),age:vec(),entry:ints(),crossing:ints(),trips:vec()};
      const rng=S.mulberry32(cfg.seed);
      // Stagger the first outing. Thereafter each worker has its own clock.
      for(let i=0;i<n;i++){
        a.x[i]=parkedX(i);a.y[i]=nest.y;
        a.ready[i]=i? a.ready[i-1]+27+Math.floor(12*rng()):0;
      }
      addHistory(a);
      const field=S.createField(W,H,6);
      const extra={trail:new Float32Array(field.a.length),out:new Uint32Array(2),
        back:new Uint32Array(2),pickups:0,deliveries:0};
      return {cfg,N:n,ants:a,rng,extra,frame:0,field};
    },
    step(col){
      const {ants:a,extra:e,frame:f,field,N,rng}=col;
      const base=f%HISTORY*N;
      const reward={...field,a:e.trail};
      // Only the same worker can leave again after its own handoff.
      for(let i=0;i<N;i++){
        if(a.alive[i]||f<a.ready[i])continue;
        const start=a.carry[i]?prey:nest;
        const opening=Math.atan2(bark.cy-start.y,bark.cx-start.x);
        const dir=a.carry[i]?1:-1;
        const bearing=a.carry[i]?a.bearing[i]:scout(reward,rng);
        const heading=steerClear(start.x,start.y,bearing,dir,clearance(a.carry[i]),bearing);
        const margin=Math.sign(Math.sin(heading-opening))*rimOffset(a.carry[i]);
        const ahead=Math.sqrt(start.r**2-margin**2);
        const x=start.x+Math.cos(heading)*ahead-Math.sin(heading)*margin;
        const y=start.y+Math.sin(heading)*ahead+Math.cos(heading)*margin;
        let clear=true;
        for(let j=0;j<N;j++)if(a.alive[j]&&Math.hypot(a.x[j]-x,a.y[j]-y)<gap+9)clear=false;
        if(!clear)continue;
        a.alive[i]=1;a.dist[i]=0;a.age[i]=0;
        a.x[i]=a.trailX[base+i]=x;a.y[i]=a.trailY[base+i]=y;
        a.entry[i]=Math.sign(start.y-bark.cy);
        a.h[i]=a.prevHeading[i]=heading;
        a.braked[i]=a.pivot[i]=a.yieldAge[i]=0;
      }
      // All workers sense the same field before anybody deposits. The
      // bark constrains the turn and the probes steer at every step.
      const scores=new Float32Array(HW_PROBES.length);
      for(let i=0;i<N;i++){
        if(!a.alive[i])continue;
        const x=a.x[i],y=a.y[i],h=a.h[i],dir=a.carry[i]?1:-1;
        const end=a.carry[i]?nest:prey;
        const past=(y-bark.cy)*dir;
        const range=Math.hypot(x-end.x,y-end.y);
        const toward=Math.atan2(end.y-y,end.x-x);
        const axis=Math.atan2(bark.cy-y,bark.cx-x);
        const side=Math.sign(Math.sin(toward-axis));
        const target=toward+side*Math.asin(rimOffset(a.carry[i])/range);
        for(let k=0;k<HW_PROBES.length;k++){
          const v=HW_PROBES[k],angle=h+v;
          const scent=S.fieldAt(field,x+55*Math.cos(angle),y+55*Math.sin(angle))
            +.6*S.fieldAt(field,x+75*Math.cos(angle),y+75*Math.sin(angle));
          const strength=gain*scent/(scent+.26);
          scores[k]=(a.carry[i] ? .9 : 1.55)*strength+.48*Math.cos(v);
        }
        const k=sampleIndexLocal(scores,scores.length,.008,.95,rng);
        const guide=wrapAngle(h+.20*HW_PROBES[k]);
        const edge=steerClear(x,y,guide,dir,clearance(a.carry[i]),past>0?target:h);
        const aim=range<200?target:edge;
        const steer=wrapAngle(aim-h);
        const turn=Math.max(-.15,Math.min(.15,(range>135 ? .10 : 0)*HW_PROBES[k]+.36*steer));
        const head=wrapAngle(h+turn+flip*(rng()-.5)*.018);
        a.h[i]=head;
        let speed=stride;
        for(let j=0;j<N;j++)if(i!==j&&a.alive[j]){
          const dx=a.trailX[base+j]-x,dy=a.trailY[base+j]-y;
          if(dx*dx+dy*dy>72*72)continue;
          const v=dx*Math.cos(head)+dy*Math.sin(head);
          if(v>Math.hypot(dx,dy)*.55&&Math.cos(head-a.prevHeading[j])>.55)
            speed=Math.min(speed,Math.max(1.8,(Math.hypot(dx,dy)-gap)*.48));
        }
        a.x[i]+=Math.cos(head)*speed;a.y[i]+=Math.sin(head)*speed;
      }
      const walked=yieldSteps(col,gap,W,H,barks,null,.70);
      recordHistory(col);
      for(let i=0;i<N;i++){
        if(!a.alive[i])continue;
        const x=a.x[i],y=a.y[i],end=a.carry[i]?nest:prey;
        // Only finished crossings can update the two readouts.
        const side=observePassage(a,i,bark,a.trailY[base+i],x,y);
        if(side)(a.carry[i]?e.back:e.out)[side<0?0:1]++;
        // A food find is strongest just after pickup. Both sides use
        // the same decay clock, independent of heading and branch.
        a.age[i]++;
        const load=a.carry[i]?2.7*Math.exp(-a.age[i]/212):.77;
        if(a.carry[i])deposit3x3(reward,x,y,walked[i]*load);
        stampTrail(field,x,y,walked[i]*load);
        if(Math.hypot(end.x-x,end.y-y)<end.r){
          if(a.carry[i]){
            e.deliveries++;a.trips[i]++;
          }else{
            e.pickups++;
            // Leave the food facing back along the recent approach.
            const pastStep=(col.frame+1-28)%HISTORY*N+i;
            a.bearing[i]=Math.atan2(a.trailY[pastStep]-end.y,a.trailX[pastStep]-end.x);
          }
          a.alive[i]=0;a.carry[i]^=1;
          a.ready[i]=f+8+Math.floor(rng()*8);
          a.x[i]=a.trailX[(col.frame+1)%HISTORY*N+i]=parkedX(i);
          a.y[i]=a.trailY[(col.frame+1)%HISTORY*N+i]=nest.y;
        }
      }
      S.evaporate(field,.005,.025);
      for(let j=0;j<e.trail.length;j++)e.trail[j]*=.995;
      col.frame++;
    }
  };
}
const HISTORY = 64;
function addHistory(ants) {
  const n = ants.x.length;
  if (!ants.dist) ants.dist = new Float32Array(n);
  // These are part of the checkpoint, so scrubbing cannot change the side
  // an ant chose while passing a neighbour.
  ants.yieldTo = new Int32Array(n).fill(-1);
  ants.yieldSide = new Int8Array(n);
  ants.yieldAge = new Uint8Array(n);
  ants.braked = new Uint8Array(n);
  ants.pivot = new Int8Array(n);
  ants.prevHeading = ants.h.slice();
  ants.trailX = new Float32Array(n * HISTORY);
  ants.trailY = new Float32Array(n * HISTORY);
  for (let k = 0; k < HISTORY; k++) {
    ants.trailX.set(ants.x, n * k);
    ants.trailY.set(ants.y, n * k);
  }
}
function recordHistory(col) {
  const a = col.ants, offset = ((col.frame + 1) % HISTORY) * col.N;
  const prev = (col.frame % HISTORY) * col.N;
  for (let i = 0; i < col.N; i++) {
    // Use the displacement after contact resolution, including braking.
    a.dist[i] += Math.hypot(a.x[i] - a.trailX[prev + i], a.y[i] - a.trailY[prev + i]);
  }
  a.prevHeading.set(a.h);
  a.trailX.set(a.x, offset);
  a.trailY.set(a.y, offset);
}

// Smooth sub-cell deposition: an ant crossing a cell boundary leaves no jump in scent.
function stampTrail(f, x, y, amount) {
  const fx = x * f.invCell - 0.5, fy = y * f.invCell - 0.5;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  if (ix < 1 || iy < 1 || ix + 2 >= f.gw || iy + 2 >= f.gh) return;
  for (let j = iy - 1; j <= iy + 2; j++) {
    for (let i = ix - 1; i <= ix + 2; i++) {
      const r2 = (fx - i) ** 2 + (fy - j) ** 2;
      f.a[j * f.gw + i] += amount * 0.30 * Math.exp(-r2 * 0.94);
    }
  }
}

// Reserve the forward step, never move a neighbour. The last recorded
// positions stay immutable while all ants sense, steer, and yield together.
function yieldSteps(col, gap, W, H, barks, bounds, following = .99, brakeInLine = false) {
  const { ants: a } = col, n = col.extra?.activeCount ?? col.N;
  const offset = col.frame % HISTORY * col.N;
  const x = a.trailX.subarray(offset, offset + n), y = a.trailY.subarray(offset, offset + n);
  const vx = new Float64Array(n), vy = new Float64Array(n);
  const steer = new Float64Array(n), fraction = new Float64Array(n).fill(1);
  const pairs = [], clearance = gap * 0.96;
  const queued = brakeInLine ? new Uint8Array(n) : null;
  let maxStep = 0;
  for (let i = 0; i < n; i++) {
    vx[i] = a.x[i] - x[i]; vy[i] = a.y[i] - y[i];
    maxStep = Math.max(maxStep, Math.hypot(vx[i], vy[i]));
  }
  const reach = Math.max(clearance + maxStep * 4, 1.78 * gap);
  // Opposing traffic: compare neighbours at left and right feeler tips.
  // Each worker only turns itself. Carriers are less agile; an outbound
  // worker begins yielding earlier. The first contact fixes the passing
  // side for a few steps, including in the symmetric head-on case.
  const risk = new Float64Array(n);
  function feel(i,j,dx,dy,d) {
    const c = Math.cos(a.h[i]), s = Math.sin(a.h[i]);
    const ahead = c*dx + s*dy, lateral = c*dy - s*dx;
    if (ahead <= 0 || Math.abs(lateral) > clearance) return;
    const left = Math.hypot(ahead - .68*gap, lateral + .24*gap);
    const right = Math.hypot(ahead - .68*gap, lateral - .24*gap);
    const urgency = 1 - Math.min(left,right) / gap;
    if (urgency <= risk[i]) return;
    const persist = a.yieldAge[i] && a.yieldTo[i] === j;
    const direction = persist ? a.yieldSide[i] : left <= right ? 1 : -1;
    const weight = a.carry?.[i] && !a.carry[j] ? .12 : .39;
    risk[i] = urgency;
    a.yieldTo[i] = j;
    a.yieldSide[i] = direction;
    a.yieldAge[i] = 7;
    steer[i] = direction * Math.min(.24,urgency * weight);
  }
  for (let i=0; i<n; i++) if (a.yieldAge[i]) a.yieldAge[i]--;
  function anticipate(i, nx, ny, closing, room) {
    const approach = vx[i]*nx + vy[i]*ny;
    if (room < .05) closing = Math.max(closing,approach);
    if (approach <= 0 || closing <= 0 || room >= 2 * closing) return;
    const side = vx[i]*ny - vy[i]*nx;
    const urgency = 1 - room / (2 * closing);
    const turn = (side > 0 ? -1 : 1) * urgency * 0.27;
    if (Math.abs(turn) > Math.abs(steer[i])) steer[i] = turn;
  }
  for (let i = 0; i < n; i++) {
    for (let j = i+1; j < n; j++) {
      const dx = x[j]-x[i], dy = y[j]-y[i];
      if (dx*dx+dy*dy > reach*reach) continue;
      const d = Math.hypot(dx,dy);
      if (!d) continue;
      const nx = dx/d, ny = dy/d, room = Math.max(0, d - clearance);
      const closing = (vx[i]-vx[j])*nx + (vy[i]-vy[j])*ny;
      // In a column a follower can match the ant ahead by shortening
      // its own step. Deflect only crossing traffic or near contact.
      const alignment = Math.cos(a.h[i] - a.h[j]);
      if (alignment < -.5 && closing > 0 && col.extra) {
        feel(i, j, dx, dy, d, alignment < -.3);
        feel(j, i, -dx, -dy, d, alignment < -.3);
      }
      // For a close, nose-to-tail pair, keep the speed constraint below
      // but skip the contact turn. Other neighbours can still steer either ant.
      let follower = -1;
      if (queued && alignment > following && room < 2*maxStep) {
        const alongI = Math.cos(a.h[i])*nx + Math.sin(a.h[i])*ny;
        const alongJ = Math.cos(a.h[j])*nx + Math.sin(a.h[j])*ny;
        if (alongI > .80 && alongJ > .70) follower = i;
        else if (alongJ < -.80 && alongI < -.70) follower = j;
      }
      if (follower >= 0) queued[follower] = 1;
      else if (room < .025 || alignment <= following) {
        anticipate(i, nx, ny, closing, room);
        anticipate(j, -nx, -ny, closing, room);
      }
      if (room < 2*maxStep) pairs.push({i,j,nx,ny,room});
    }
    // All obstacle normals point out of the solid. When a bark is moved
    // onto an ant it can still walk out, without snapping to the perimeter.
    const wall = (nx, ny, dist) => {
      const room = Math.max(0,dist);
      anticipate(i, nx, ny, vx[i]*nx + vy[i]*ny, room);
      if (room < maxStep) pairs.push({i,j:-1,nx,ny,room});
    };
    for (const bark of barks) {
      if (bark.active === false) continue;
      const q = barkSDF(x[i],y[i],bark);
      wall(-q.nx,-q.ny,q.d - gap * .43);
    }
    if (bounds) {
      wall(-1,0,x[i]-bounds[0]); wall(1,0,bounds[1]-x[i]);
      wall(0,-1,y[i]-bounds[2]); wall(0,1,bounds[3]-y[i]);
    }
  }
  // A blocked worker checks for a free tangent. Probe a short stride
  // against the same immutable contacts, then turn toward the nearest
  // clearance. No agent may move another ant, even in a stationary queue.
  for (let i=0; i<n; i++) {
    // A short step behind another worker is no reason to pivot out of line.
    const blocked = a.braked[i] && !queued?.[i];
    if (!blocked && !steer[i]) continue;
    const current = wrapAngle(a.h[i]-a.prevHeading[i]);
    if (blocked) {
      const side = a.pivot[i] || (a.yieldAge[i] ? a.yieldSide[i] : steer[i] < 0 ? -1 : 1);
      const stride = Math.hypot(vx[i],vy[i]);
      const heading = Math.atan2(vy[i],vx[i]);
      search: for (let k=0; k<=36; k++) {
        const angle = side * (k%2 ? 1 : -1) * Math.ceil(k/2)*Math.PI/18;
        if (a.pivot[i] && k>0 && !(k%2)) continue;
        const u = stride*Math.cos(heading+angle), v = stride*Math.sin(heading+angle);
        for(const pair of pairs) {
          const sign = pair.i===i ? 1 : pair.j===i ? -1 : 0;
          if (sign && sign*(pair.nx*u+pair.ny*v) > pair.room-.05) continue search;
        }
        steer[i] = angle;
        a.pivot[i] = Math.sign(angle);

        break;
      }
    }
    steer[i] = Math.min(.39, Math.max(-.39,current+steer[i])) - current;
    const c = Math.cos(steer[i]), s = Math.sin(steer[i]), u = vx[i];
    vx[i] = u*c - vy[i]*s; vy[i] = u*s + vy[i]*c;
    a.h[i] = wrapAngle(a.h[i]+steer[i]);
  }
  // Project velocities onto the old separating axis. Only an ant walking
  // into occupied space can lose speed. Iterate for a braking queue.
  for (let pass = 0; pass < n; pass++) {
    let changed = false;
    for (const {i,j,nx,ny,room} of pairs) {
      const u = fraction[i]*(vx[i]*nx + vy[i]*ny);
      const v = j<0 ? 0 : -fraction[j]*(vx[j]*nx + vy[j]*ny);
      if (u+v <= room+1e-7) continue;
      const k = (room - Math.min(0,u) - Math.min(0,v)) / (Math.max(0,u) + Math.max(0,v));
      if (u>0) fraction[i] *= k;
      if (v>0) fraction[j] *= k;
      changed = true;
    }
    if (!changed) break;
  }
  for (let i = 0; i < n; i++) {
    if (a.braked) a.braked[i] = fraction[i] < .15 ? Math.min(255,a.braked[i]+1) : 0;
    if (!a.braked[i]) a.pivot[i] = 0;
    a.x[i] = x[i]+vx[i]*fraction[i]; a.y[i] = y[i]+vy[i]*fraction[i];
  }
  return fraction;
}

// Initial placement only, before any history or visible motion.
function resolveContacts(a, gap, W, H, barks, bounds, n = a.x.length) {
  const { x, y } = a;
  for (let pass = 0; pass < 10; pass++) {
    let worst = 0;
    const g = buildSpatialGrid(x, y, n, W, H, gap, H + 2 * gap);
    for (let i = 0; i < n; i++) {
      if (y[i] > H + 2 * gap) continue;
      const gx = Math.floor(x[i] * g.inv), gy = Math.min(g.gh - 1, Math.floor(y[i] * g.inv));
      for (let yy = Math.max(0, gy - 1); yy <= Math.min(g.gh - 1, gy + 1); yy++)
        for (let xx = Math.max(0, gx - 1); xx <= Math.min(g.gw - 1, gx + 1); xx++)
          for (let j = g.head[yy * g.gw + xx]; j > i; j = g.next[j]) {
            let dx = x[j] - x[i], dy = y[j] - y[i];
            if (dx * dx + dy * dy >= gap * gap) continue;
            if (!dx && !dy) dx = 0.001;
            const d = Math.hypot(dx, dy), push = 0.5 * (gap - d);
            worst = Math.max(worst, gap - d);
            dx *= push / d; dy *= push / d;
            x[i] -= dx; y[i] -= dy; x[j] += dx; y[j] += dy;
          }
      for (const bark of barks) {
        if (bark.active === false) continue;
        const q = barkSDF(x[i], y[i], bark), push = 0.45 * gap - q.d;
        if (push > 0) {
          x[i] += q.nx * push; y[i] += q.ny * push; worst = Math.max(worst, push);
        }
      }
      if (bounds) {
        const bx = Math.max(bounds[0], Math.min(bounds[1], x[i]));
        const by = Math.max(bounds[2], Math.min(bounds[3], y[i]));
        worst = Math.max(worst, Math.abs(x[i] - bx), Math.abs(y[i] - by));
        x[i] = bx; y[i] = by;
      }
    }
    if (worst < 0.05) break;
  }
}

// The initial scent in this scene is straight. Bark deflection, local
// alignment and trail reinforcement determine whether a loop persists.
function twigSpiralCapture({ seed = 41, count = 44, twigFrame = 85, closeFrame = 476, fadeBarksFrame = 540, gap = 46, followers = 0, trackSurface = false } = {}) {
  const W = 1080, H = 1440, CELL = 6;
  const CX = 540, CY = 704, R = 210;
  const entryX = 376;
  // Keep the original mobile signal for steering. Of the 0.9% leaving it
  // per step, 0.2% evaporates and 0.7% stays on the ground. The total
  // trail's half-life is about 346 steps, comparable to a lap in this shot.
  const mobileLoss = .009, evaporation = .002;
  const BARK_NATIVE_TILT = -0.298; // bark-chip.png native principal axis (-17.1°)
  const barkSpecs = [
    { cx: 510, cy: 406, rx: 178, ry: 66, rot: -0.34, drops: true },
    { cx: 832, cy: 602, rx: 178, ry: 66, rot:  1.20, drops: false },
    { cx: 720, cy: 934, rx: 182, ry: 66, rot: -0.60, drops: false },
  ];
  // Visual render descriptors aligned 1:1 with the physics ellipse SDF
  const obstacles = barkSpecs.map((b) => ({
    x: b.cx, y: b.cy,
    width: Math.round(b.rx * 2.24),
    angle: b.rot - BARK_NATIVE_TILT,
    drops: !!b.drops,
  }));
  const scores = new Float32Array(TRIBARK_PROBES.length);

  return {
    kind: 'custom',
    worldW: W, worldH: H, cell: CELL, count, seed,
    center: [CX, CY], radius: R, twigFrame, closeFrame, fadeBarksFrame,
    surfaceGain: evaporation / mobileLoss, // same exposure at steady deposition
    obstacles, barkSpecs, gap, followers, mode: 'steady', lift: null, sensorAngles: TRIBARK_PROBES, sensorDist: 54,
    create(cfg) {
      const rng = S.mulberry32(cfg.seed);
      const N = cfg.count;
      const ants = {
        x: new Float32Array(N), y: new Float32Array(N), h: new Float32Array(N),
        alive: new Uint8Array(N).fill(1), e: new Float32Array(N).fill(1),
        dist: new Float32Array(N),
      };
      const spd = new Float32Array(N);
      const field = S.createField(W, H, CELL);
      for (let y = 1380; y >= 120; y -= 6) deposit3x3(field, entryX, y, 1.45);

      // Stagger the two incoming files with clearance even before they enter the frame.
      const laneGap = gap * 0.91, rowGap = gap * 1.36;
      for (let i = 0; i < N; i++) {
        const lane = i % 2, row = Math.floor(i / 2);
        ants.y[i] = 772 + row * rowGap + lane * (rowGap * 0.5);
        ants.x[i] = entryX + (lane === 0 ? -0.5 : 0.5) * laneGap + (rng() - 0.5) * 4;
        ants.h[i] = -Math.PI * 0.5 + (rng() - 0.5) * 0.04;
        spd[i] = 2.85 + (rng() - 0.5) * 0.06;
      }

      // The film has a trailing file farther back on the same approach.
      // These ants start outside the crop and use the same navigation rules.
      const tail = Math.max(0, Math.min(N - 1, Math.floor(cfg.followers)));
      for (let i = N - tail; i < N; i++) {
        ants.y[i] = 3060 + 750 * (i - N + tail) / tail;
        ants.x[i] = entryX + 20 + (i % 2 - 0.5) * 28;
      }

      addHistory(ants);
      const extra = { spd, turn: new Float32Array(N), inLoop: 0 };
      if (trackSurface) extra.residue = new Float32Array(field.a.length);
      return { cfg, rng, ants, field, frame: 0, N, extra };
    },
    step(col) {
      const { ants, field, cfg, extra, N } = col;
      const { x: ax, y: ay, h: ah } = ants;
      const { spd } = extra;
      const f = col.frame;

      if (cfg.scentOff) field.a.fill(0);
      const barksActive = f < cfg.fadeBarksFrame;
      const barks = [
        { ...barkSpecs[0], active: cfg.lift === null ? barksActive && f >= twigFrame : !cfg.lift },
        { ...barkSpecs[1], active: barksActive },
        { ...barkSpecs[2], active: barksActive },
      ];

      const diffuse = cfg.mode === 'spiral';
      const effSep = cfg.gap * 1.30, alignR = effSep * 1.8;
      const SD = diffuse ? 60 : 54, K_sat = diffuse ? 16 : 2.2, pheroGain = diffuse ? 0.54 : 0.52;
      const qScale = 48 / Math.max(8, N);
      const sepX = new Float32Array(N), sepY = new Float32Array(N);
      const aliX = new Float32Array(N), aliY = new Float32Array(N);
      const g = buildSpatialGrid(ax, ay, N, W, H, alignR, H - 20);
      const alignR2 = alignR * alignR;
      for (let i = 0; i < N; i++) {
        if (ay[i] > H - 20) continue;
        const ca = Math.cos(ah[i]), sa = Math.sin(ah[i]);
        const gx = Math.max(0, Math.min(g.gw - 1, Math.floor(ax[i] * g.inv)));
        const gy = Math.max(0, Math.min(g.gh - 1, Math.floor(ay[i] * g.inv)));
        let sx = 0, sy = 0, axS = 0, ayS = 0, ac = 0, cr = 0;
        for (let ny = Math.max(0, gy - 1); ny <= Math.min(g.gh - 1, gy + 1); ny++) {
          for (let nx = Math.max(0, gx - 1); nx <= Math.min(g.gw - 1, gx + 1); nx++) {
            for (let j = g.head[ny * g.gw + nx]; j !== -1; j = g.next[j]) {
              if (j === i) continue;
              const dx = ax[j] - ax[i], dy = ay[j] - ay[i], d2 = dx * dx + dy * dy;
              if (d2 > alignR2 || d2 < 1e-6) continue;
              const d = Math.sqrt(d2);
              if (d < effSep) {
                const wt = Math.pow(1 - d / effSep, 1.3);
                sx -= (dx / d) * wt; sy -= (dy / d) * wt; cr++;
              }
              const cb = Math.cos(ah[j]), sb = Math.sin(ah[j]);
              if (ca * cb + sa * sb > -0.35) {
                const wt = 1 - d / alignR;
                axS += cb * wt; ayS += sb * wt; ac += wt;
              }
            }
          }
        }
        const sn = cr > 4 ? 4 / cr : 1;
        sepX[i] = sx * sn; sepY[i] = sy * sn;
        if (ac > 0) { aliX[i] = axS / ac; aliY[i] = ayS / ac; }
      }

      for (let i = 0; i < N; i++) {
        if (ay[i] > H - 20) {
          // Keep the off-screen entry turn gradual even if a scout exits
          // through this edge after the scent is switched off.
          const bend = wrapAngle(-Math.PI * 0.5 - ah[i]) * 0.25;
          ah[i] = wrapAngle(ah[i] + Math.max(-.18, Math.min(.18, bend)));
          ax[i] += Math.cos(ah[i]) * spd[i];
          ay[i] += Math.sin(ah[i]) * spd[i];
          continue;
        }

        let dAng = 0, maxRaw = 0, maxSc = -1e9;
        for (let k = 0; k < TRIBARK_PROBES.length; k++) {
          const ang = ah[i] + TRIBARK_PROBES[k];
          const px = ax[i] + Math.cos(ang) * SD, py = ay[i] + Math.sin(ang) * SD;
          if (px < 36 || px > W - 36 || py < 36 || py > H - 20 || insideAnyBark(px, py, barks, 12)) {
            scores[k] = -1e9; continue;
          }
          const raw = S.fieldAt(field, px, py);
          if (raw > maxRaw) maxRaw = raw;
          const sc = raw / (raw + K_sat) + 0.04 * Math.cos(TRIBARK_PROBES[k]);
          scores[k] = sc;
          if (sc > maxSc) maxSc = sc;
        }
        if (maxRaw > 0.03 && maxSc > -1e8) {
          let ws = 0, as = 0;
          for (let k = 0; k < TRIBARK_PROBES.length; k++) {
            if (scores[k] <= -1e8) continue;
            const wt = Math.exp((scores[k] - maxSc) * 22);
            ws += wt; as += wt * TRIBARK_PROBES[k];
          }
          if (ws > 0) dAng += (as / ws) * pheroGain;
        }
        if (aliX[i] || aliY[i]) dAng += wrapAngle(Math.atan2(aliY[i], aliX[i]) - ah[i]) * 0.20;
        const sepM = Math.hypot(sepX[i], sepY[i]);
        if (sepM > 0.01) dAng += wrapAngle(Math.atan2(sepY[i], sepX[i]) - ah[i]) * Math.min(0.55, sepM * 0.36);

        for (let bi = 0; bi < barks.length; bi++) {
          const b = barks[bi];
          if (!b.active) continue;
          const res = barkSDF(ax[i], ay[i], b);
          if (res.d < 60) {
            const prox = Math.max(0, 1 - Math.max(0, res.d) / 60);
            const ca = Math.cos(ah[i]), sa = Math.sin(ah[i]);
            const vDotN = ca * res.nx + sa * res.ny;
            const ux = Math.cos(b.rot), uy = Math.sin(b.rot);
            const sign = (ux * ca + uy * sa) >= 0 ? 1 : -1;
            const tx = ux * sign, ty = uy * sign;
            const pushN = 0.38 + Math.max(0, (28 - res.d) / 28) * 0.72 + Math.max(0, -vDotN) * 0.30;
            const obsH = Math.atan2(ty + res.ny * pushN, tx + res.nx * pushN);
            dAng += wrapAngle(obsH - ah[i]) * (0.52 + 0.55 * prox);
          }
        }

        if (ax[i] < 65) dAng += wrapAngle(0 - ah[i]) * 0.30;
        else if (ax[i] > W - 65) dAng += wrapAngle(Math.PI - ah[i]) * 0.30;
        if (ay[i] < 65) dAng += wrapAngle(Math.PI * 0.5 - ah[i]) * 0.30;
        else if (ay[i] > H - 65) dAng += wrapAngle(-Math.PI * 0.5 - ah[i]) * 0.30;

        if (dAng > 0.24) dAng = 0.24; else if (dAng < -0.24) dAng = -0.24;
        // Limit angular acceleration instead of snapping between sensor rays.
        extra.turn[i] += 0.56 * (dAng * 0.74 - extra.turn[i]);
        ah[i] = wrapAngle(ah[i] + extra.turn[i]);
        ax[i] += Math.cos(ah[i]) * spd[i];
        ay[i] += Math.sin(ah[i]) * spd[i];
      }
      const walked = yieldSteps(col, cfg.gap, W, H, barks, null, .65, true);
      extra.inLoop = 0;
      for (let i = 0; i < N; i++) {
        if (ay[i] > H - 20) continue;
        if (!cfg.scentOff) stampTrail(field, ax[i], ay[i], 1.45 * qScale * walked[i]);
        // Only count near-tangential motion in the observation region, not the entry queue.
        const dx = ax[i] - CX, dy = ay[i] - CY, r = Math.hypot(dx, dy);
        if (r > 50 && r < 295 && (dx * Math.sin(ah[i]) - dy * Math.cos(ah[i])) > 0.78 * r)
          extra.inLoop++;
      }
      recordHistory(col);
      if (cfg.scentOff) extra.residue?.fill(0);
      else evapSmooth(field, mobileLoss, diffuse ? 0.12 : 0.065, extra.residue, evaporation);
      col.frame++;
    },
  };
}
const VOCAB = ['我不知道', '，', '前方', '也许', '有', '光', '雨林', '里', '新的', '路', '。', '蚂蚁', '散开', '去', '觅食', '火星', '拖鞋'];
const NEXT = {
  START: { 我不知道: 0.42, 前方: 0.2, 也许: 0.18, 蚂蚁: 0.12, 火星: 0.04, 拖鞋: 0.04 },
  我不知道: { 我不知道: 0.26, '，': 0.4, '。': 0.22, 也许: 0.08, 拖鞋: 0.04 },
  '，': { 我不知道: 0.12, 也许: 0.26, 前方: 0.26, 蚂蚁: 0.26, 火星: 0.1 },
  前方: { 有: 0.7, 我不知道: 0.12, 路: 0.18 },
  也许: { 前方: 0.42, 雨林: 0.34, 我不知道: 0.14, 火星: 0.1 },
  有: { 光: 0.4, 新的: 0.35, 路: 0.15, 拖鞋: 0.1 },
  光: { '。': 0.5, '，': 0.35, 我不知道: 0.15 },
  雨林: { 里: 0.75, 我不知道: 0.12, '，': 0.13 },
  里: { 有: 0.78, 我不知道: 0.1, '，': 0.12 },
  新的: { 路: 0.75, 光: 0.15, 我不知道: 0.1 },
  路: { '。': 0.5, '，': 0.38, 我不知道: 0.12 },
  '。': { 我不知道: 0.14, 蚂蚁: 0.34, 也许: 0.26, 前方: 0.26 },
  蚂蚁: { 散开: 0.5, 去: 0.38, 我不知道: 0.12 },
  散开: { '，': 0.46, 去: 0.42, 我不知道: 0.12 },
  去: { 觅食: 0.6, 雨林: 0.2, 火星: 0.2 },
  觅食: { '。': 0.6, '，': 0.3, 我不知道: 0.1 },
  火星: { 我不知道: 0.5, '。': 0.5 },
  拖鞋: { 我不知道: 0.5, '。': 0.5 },
};
function bigram(prev) {
  const row = NEXT[prev < 0 ? 'START' : VOCAB[prev]];
  return VOCAB.map((w) => row[w] ?? 1e-4);
}

export { ruleSandbox, emergentHighway, forageAroundBark, twigSpiralCapture, VOCAB, bigram };
