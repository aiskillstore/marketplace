// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 烘焙轨迹的还原与取样，插值公式与原工程 src/field-tracks.js、src/film-research.js 一致。
// 数据由构建期脚本从只读源工程烘焙（catalog/effects/intake-20261203-boids-*-data.js），
// 30Hz Int16 帧、差分存储；这里累加还原后按原 1/30 秒线性插值取样。
const CHANNELS = [['x', 0.25], ['y', 0.25], ['vx', 1 / 64], ['vy', 1 / 64], ['wave', 1 / 255]];
function gzipDecode(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

let fieldState = null;
function decodeField() {
  const pack = globalThis.WiseBoidsFieldData;
  if (!pack) throw Error('缺少烘焙轨迹数据 intake-20261203-boids-field-data.js');
  if (fieldState) return fieldState;
  fieldState = {tracks: [], pending: 0};
  for (const track of pack.tracks) {
    const data = new Int16Array(track.frames.length * track.stride);
    let out = 0;
    const runs = track.runs.map(run => {
      const slot = {out, run, done: false};
      gzipDecode(run.b64).then(buffer => {
        const deltas = new Int16Array(buffer);
        data.set(deltas.subarray(0, track.stride), slot.out);
        for (let k = 1; k < run.count; k++) {
          const dst = slot.out + k * track.stride;
          for (let i = 0; i < track.stride; i++) data[dst + i] = data[dst - track.stride + i] + deltas[k * track.stride + i];
        }
        slot.done = true;
      });
      fieldState.pending++;
      out += run.count * track.stride;
      return slot;
    });
    fieldState.tracks.push({...track, data, runs});
  }
  return fieldState;
}
export function fieldDataReady() {
  const state = decodeField();
  return new Promise(done => {
    const check = () => {
      for (const track of state.tracks) for (const slot of track.runs) if (!slot.done) return setTimeout(check, 16);
      done();
    };
    check();
  });
}
export function sampleField(t) {
  const state = decodeField();
  let track = state.tracks[0];
  for (const candidate of state.tracks) if (t >= candidate.start) track = candidate;
  const {data, n, stride} = track;
  // frames 是本批烘焙的绝对帧号（升序、按连续段存放）；插值伙伴须取下一个实际存在的帧。
  const first = track.frames[0], last = track.frames[track.frames.length - 1];
  const want = Math.min(last, Math.max(first, (t - track.start) * 30));
  let lo = 0, hi = track.frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.frames[mid] <= want) lo = mid; else hi = mid - 1;
  }
  const slot = track.frames[lo];
  const hasPartner = lo + 1 < track.frames.length && track.frames[lo + 1] === slot + 1;
  const f = hasPartner ? want - slot : 0;
  const a = lo * stride, b = (hasPartner ? lo + 1 : lo) * stride;
  const result = {n, leader: data[a], src: data[a + 1], focus: data[a + 2], edge: data[a + 3]};
  for (let ch = 0; ch < 5; ch++) {
    const inv = CHANNELS[ch][1];
    const baseA = a + 4 + n * ch, baseB = b + 4 + n * ch;
    const out = new Float32Array(n);
    if (f <= 1e-6 || b === a) {
      for (let i = 0; i < n; i++) out[i] = data[baseA + i] * inv;
    } else {
      for (let i = 0; i < n; i++) {
        const v = data[baseA + i];
        out[i] = (v + f * (data[baseB + i] - v)) * inv;
      }
    }
    result[CHANNELS[ch][0]] = out;
  }
  return result;
}

// 半径研究帧（v2 录制）：紧凑布局 [z,focus,hawk,hx,hy,ha] + 每鸟 [x,y,angle,rank]。
let researchState = null;
function decodeResearch() {
  const pack = globalThis.WiseBoidsResearchData;
  if (!pack) throw Error('缺少半径研究烘焙数据 intake-20261203-boids-research-data.js');
  if (researchState) return researchState;
  researchState = {windows: pack.windows.map(win => ({...win, data: null}))};
  for (const win of researchState.windows) {
    gzipDecode(win.b64).then(buffer => {
      const deltas = new Int16Array(buffer);
      const data = new Int16Array(win.count * win.compact);
      data.set(deltas.subarray(0, win.compact), 0);
      for (let k = 1; k < win.count; k++) {
        const dst = k * win.compact;
        for (let i = 0; i < win.compact; i++) data[dst + i] = data[dst - win.compact + i] + deltas[k * win.compact + i];
      }
      win.data = data;
    });
  }
  return researchState;
}
export function researchDataReady() {
  decodeResearch();
  return Promise.all(researchState.windows.map(win => new Promise(done => {
    const check = () => (win.data ? done() : setTimeout(check, 16));
    check();
  })));
}
// capture(t)：与 src/film-research.js 同名函数的取样口径一致（帧号 = floor((t-88.5)*30)）。
export function captureResearch(t) {
  const state = decodeResearch();
  const N = 300;
  let win = null;
  for (const candidate of state.windows) {
    const lo = candidate.first / 30 + 88.5, hi = lo + (candidate.count - 1) / 30;
    if (t >= lo - 1 / 30 && t <= hi + 1 / 30) { win = candidate; break; }
  }
  if (!win) throw Error('半径研究窗口未覆盖源时间 ' + t.toFixed(2));
  const absolute = Math.floor((t - 88.5) * 30 + 1e-5);
  const frame = Math.max(0, Math.min(win.count - 1, absolute - win.first));
  const a = frame * win.compact, header = 6, base = a + header;
  const data = win.data;
  // 紧凑布局按鸟交错：每只鸟 [x, y, angle, rank]。
  const x = i => data[base + i * 4] / 4, y = i => data[base + i * 4 + 1] / 4;
  return {
    frame, z: data[a] / 1024, focus: data[a + 1], hawk: data[a + 2], hx: data[a + 3] / 4, hy: data[a + 4] / 4,
    ha: data[a + 5] * Math.PI / 256,
    x, y, angle: i => data[base + i * 4 + 2] * Math.PI / 256, rank: i => data[base + i * 4 + 3],
  };
}
