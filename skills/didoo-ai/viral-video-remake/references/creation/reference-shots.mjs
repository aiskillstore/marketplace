// reference-shots — find a reference video's shot boundaries and transition evidence.
//
// This is a local Node implementation: measure-reference supplies the frame signals and this module
// does not read files, spawn processes or depend on a rendering tool at runtime. Its result is
// evidence, not ground truth.
//
// The detector separates three kinds of boundary: a same-camera jump cut (a cut inside one take),
// a hard cut to another setup, and a gradual transition. The first two are what a plan usually
// needs to distinguish; the transition kind and span are kept as evidence for reading the source.
// It does not name the reference's camera-motion kinds (whip, zoom, spin, glitch, shake); a
// camera-hidden cut can still read as wipe, dissolve or effect and needs its frames inspected.

const FLAT_STD = 8.0;
const JUMP_MIN_CHANGED = 0.17;
const JUMP_RATIO = 2.5;
const JUMP_QUIET = 2;
const JUMP_MIN_RETURN = 0.7;
const SHORT_SHOT_S = 0.12;
const LOCKED_MAX_FPS = 18.0;
const LOCKED_GRID = [10, 14];
const LOCKED_REST = 3.0;
const LOCKED_JUMP = 10.0;
const LOCKED_MIN_REST = 0.4;
const LOCKED_BREAK = 0.2;
const LOCKED_ROWS = 0.45;
const LOCKED_COLS = 0.4;
const GRID_COLS = 6;
const GRID_ROWS = 8;
const GRADUAL_SECONDS = [0.2, 0.35, 0.6, 1.0, 1.5];
const GRADUAL_PLATEAU = 0.3;
const GRADUAL_MIN_CHANGED = 0.5;
const SPAN_SECONDS = [0.1, 0.2, 0.35, 0.6, 1.0, 1.5];
const SPAN_PLATEAU = 0.4;
const MIN_EFFECT_S = 0.25;
const WIPE_SECONDS = [0.3, 0.6, 1.0, 1.6];
const WIPE_MIN_TEXTURE = 4.0;
const TOUCH_GAP_S = 0.4;
const BURST_GAP_S = 0.6;
const BURST_BUSY = 0.35;
const REPLACING = new Set(['fade', 'flash', 'dissolve', 'wipe', 'slide']);
const SPECIFIC = new Set([...REPLACING, 'blur']);

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

function mean(values) {
  if (values.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < values.length; i += 1) total += values[i];
  return total / values.length;
}

function meanAbs(a, b, length = Math.min(a.length, b.length)) {
  if (length === 0) return 0;
  let total = 0;
  for (let i = 0; i < length; i += 1) total += Math.abs(a[i] - b[i]);
  return total / length;
}

// The reference thresholds assume np.median/np.percentile: average the middle pair and interpolate
// between ranks rather than taking one neighbouring value.
function median(values) {
  if (values.length === 0) return 0;
  const sorted = Array.from(values).sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function medianRange(values, start, end) {
  if (end <= start) return 0;
  const part = [];
  for (let i = start; i < end; i += 1) part.push(values[i]);
  return median(part);
}

function percentile(values, share) {
  if (values.length === 0) return 0;
  const sorted = Array.from(values).sort((a, b) => a - b);
  const position = Math.min(sorted.length - 1, Math.max(0, share * (sorted.length - 1)));
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

function stdOf(values) {
  if (values.length === 0) return 0;
  const center = mean(values);
  let total = 0;
  for (let i = 0; i < values.length; i += 1) {
    const delta = values[i] - center;
    total += delta * delta;
  }
  return Math.sqrt(total / values.length);
}

function localMedian(values, radius) {
  const out = new Float64Array(values.length);
  for (let i = 0; i < values.length; i += 1) {
    const window = [];
    for (let j = Math.max(0, i - radius); j <= Math.min(values.length - 1, i + radius); j += 1) {
      if (j !== i) window.push(values[j]);
    }
    out[i] = median(window);
  }
  return out;
}

// cv2.resize(..., INTER_AREA) is used by the reference rules for small grids and the gradual check.
// A box average keeps the same cheap "what changed in this block" reading without OpenCV.
function resizeArea(src, width, height, toWidth, toHeight) {
  const out = new Float32Array(toWidth * toHeight);
  for (let y = 0; y < toHeight; y += 1) {
    const y0 = Math.floor(y * height / toHeight);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * height / toHeight));
    for (let x = 0; x < toWidth; x += 1) {
      const x0 = Math.floor(x * width / toWidth);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * width / toWidth));
      let total = 0;
      let count = 0;
      for (let yy = y0; yy < Math.min(y1, height); yy += 1) {
        const row = yy * width;
        for (let xx = x0; xx < Math.min(x1, width); xx += 1) {
          total += src[row + xx];
          count += 1;
        }
      }
      out[y * toWidth + x] = count ? total / count : 0;
    }
  }
  return out;
}

function resizeFrames(thumbs, width, height, toWidth, toHeight) {
  return thumbs.map((thumb) => resizeArea(thumb, width, height, toWidth, toHeight));
}

function blockDiff(a, b, width, height, shift = 2) {
  const out = new Float64Array(GRID_COLS * GRID_ROWS).fill(Infinity);
  const areaWidth = width - 2 * shift;
  const areaHeight = height - 2 * shift;
  if (areaWidth <= 0 || areaHeight <= 0) return out;
  const shifts = [[0, 0], [shift, 0], [-shift, 0], [0, shift], [0, -shift]];
  for (const [dx, dy] of shifts) {
    for (let gy = 0; gy < GRID_ROWS; gy += 1) {
      const y0 = shift + Math.floor(gy * areaHeight / GRID_ROWS);
      const y1 = shift + Math.max(1, Math.floor((gy + 1) * areaHeight / GRID_ROWS));
      for (let gx = 0; gx < GRID_COLS; gx += 1) {
        const x0 = shift + Math.floor(gx * areaWidth / GRID_COLS);
        const x1 = shift + Math.max(1, Math.floor((gx + 1) * areaWidth / GRID_COLS));
        let total = 0;
        let count = 0;
        for (let y = y0; y < Math.min(y1, height - shift); y += 1) {
          for (let x = x0; x < Math.min(x1, width - shift); x += 1) {
            const bx = ((x + dx) % width + width) % width;
            const by = ((y + dy) % height + height) % height;
            total += Math.abs(a[y * width + x] - b[by * width + bx]);
            count += 1;
          }
        }
        const value = count ? total / count : 0;
        const index = gy * GRID_COLS + gx;
        if (value < out[index]) out[index] = value;
      }
    }
  }
  return out;
}

function sameStructure(a, b, width, height) {
  const by = Math.max(4, Math.floor(height / GRID_ROWS));
  const bx = Math.max(4, Math.floor(width / GRID_COLS));
  let good = 0;
  let total = 0;
  for (let y = 0; y + by <= height; y += by) {
    for (let x = 0; x + bx <= width; x += bx) {
      let sumA = 0;
      let sumB = 0;
      let sumAA = 0;
      let sumBB = 0;
      let sumAB = 0;
      let count = 0;
      for (let yy = y; yy < y + by; yy += 1) {
        for (let xx = x; xx < x + bx; xx += 1) {
          const va = a[yy * width + xx];
          const vb = b[yy * width + xx];
          sumA += va;
          sumB += vb;
          sumAA += va * va;
          sumBB += vb * vb;
          sumAB += va * vb;
          count += 1;
        }
      }
      if (count === 0) continue;
      const meanA = sumA / count;
      const meanB = sumB / count;
      const varA = Math.max(0, sumAA / count - meanA * meanA);
      const varB = Math.max(0, sumBB / count - meanB * meanB);
      if (Math.sqrt(varA) < 4 || Math.sqrt(varB) < 4) continue;
      total += 1;
      const corr = (sumAB / count - meanA * meanB) / Math.sqrt(varA * varB);
      if (corr > 0.6) good += 1;
    }
  }
  return total >= 6 && good / total > 0.5;
}

function bilinear(image, width, height, x, y) {
  if (x < 0 || y < 0 || x > width - 1 || y > height - 1) return null;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const p = image[y0 * width + x0];
  const q = image[y0 * width + x1];
  const r = image[y1 * width + x0];
  const s = image[y1 * width + x1];
  return p * (1 - fx) * (1 - fy) + q * fx * (1 - fy) + r * (1 - fx) * fy + s * fx * fy;
}

// Optical-flow comparison would answer this question: a pan/zoom is a warped copy of the same picture,
// not a change of picture. Node has no optical-flow package here, so the same decision uses a
// coarse global translation/scale search on downsampled gray frames. The search only rejects a
// gradual change as camera work; a real change still has to pass the other gradual checks.
function motionExplains(a, b, width, height) {
  const wide = 32;
  const high = Math.max(8, Math.round(wide * height / width));
  const A = resizeArea(a, width, height, wide, high);
  const B = resizeArea(b, width, height, wide, high);
  const raw = meanAbs(A, B);
  if (raw < 2) return false;
  const limit = Math.max(2, Math.round(Math.min(wide, high) * 0.4));
  const cx = (wide - 1) / 2;
  const cy = (high - 1) / 2;
  const margin = 2;
  let best = raw;
  for (const scale of [1, 0.92, 0.96, 1.04, 1.08]) {
    for (let dy = -limit; dy <= limit; dy += 1) {
      for (let dx = -limit; dx <= limit; dx += 1) {
        let total = 0;
        let count = 0;
        for (let y = margin; y < high - margin; y += 1) {
          for (let x = margin; x < wide - margin; x += 1) {
            const sx = cx + (x - cx) / scale - dx;
            const sy = cy + (y - cy) / scale - dy;
            const sample = bilinear(B, wide, high, sx, sy);
            if (sample === null) continue;
            total += Math.abs(A[y * wide + x] - sample);
            count += 1;
          }
        }
        if (count > 0) {
          const residual = total / count;
          if (residual < best) best = residual;
          if (best < 0.45 * raw) return true;
        }
      }
    }
  }
  return best < 0.45 * raw;
}

function cropBox(thumbs, cuts, width, height) {
  const n = thumbs.length;
  if (n < 8) return { y0: 0, y1: height, x0: 0, x1: width };
  const samples = Math.min(48, n);
  const rows = new Uint8Array(height);
  const cols = new Uint8Array(width);
  const stackMax = new Uint8Array(width * height);
  const stackMin = new Uint8Array(width * height).fill(255);
  for (let s = 0; s < samples; s += 1) {
    const thumb = thumbs[Math.floor(s * (n - 1) / Math.max(1, samples - 1))];
    for (let p = 0; p < thumb.length; p += 1) {
      if (thumb[p] > stackMax[p]) stackMax[p] = thumb[p];
      if (thumb[p] < stackMin[p]) stackMin[p] = thumb[p];
    }
  }
  const rowMove = new Uint32Array(height);
  const colMove = new Uint32Array(width);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (stackMax[y * width + x] - stackMin[y * width + x] > 16) {
        rowMove[y] += 1;
        colMove[x] += 1;
      }
    }
  }
  for (let y = 0; y < height; y += 1) rows[y] = rowMove[y] / width > 0.08 ? 1 : 0;
  for (let x = 0; x < width; x += 1) cols[x] = colMove[x] / height > 0.08 ? 1 : 0;
  if (cuts < 3) {
    const mid = thumbs[Math.floor(n / 2)];
    // The reference turns a still background into a border only for one- or two-shot videos;
    // for busier videos a fixed title bar is a border and a still subject is not.
    for (let y = 0; y < height; y += 1) {
      let total = 0;
      for (let x = 0; x < width; x += 1) total += mid[y * width + x];
      const rowMean = total / width;
      let variance = 0;
      for (let x = 0; x < width; x += 1) {
        const d = mid[y * width + x] - rowMean;
        variance += d * d;
      }
      if (Math.sqrt(variance / width) >= 8) rows[y] = 1;
    }
    for (let x = 0; x < width; x += 1) {
      let total = 0;
      for (let y = 0; y < height; y += 1) total += mid[y * width + x];
      const colMean = total / height;
      let variance = 0;
      for (let y = 0; y < height; y += 1) {
        const d = mid[y * width + x] - colMean;
        variance += d * d;
      }
      if (Math.sqrt(variance / height) >= 8) cols[x] = 1;
    }
  }
  const firstRow = rows.indexOf(1);
  let lastRow = height - 1;
  while (lastRow >= 0 && rows[lastRow] === 0) lastRow -= 1;
  const firstCol = cols.indexOf(1);
  let lastCol = width - 1;
  while (lastCol >= 0 && cols[lastCol] === 0) lastCol -= 1;
  if (firstRow < 0 || firstCol < 0 || lastRow < firstRow || lastCol < firstCol) return { y0: 0, y1: height, x0: 0, x1: width };
  const y0 = firstRow;
  const y1 = lastRow + 1;
  const x0 = firstCol;
  const x1 = lastCol + 1;
  if (y1 - y0 < 0.15 * height || x1 - x0 < 0.3 * width || y1 - y0 < 24 || x1 - x0 < 24) {
    return { y0: 0, y1: height, x0: 0, x1: width };
  }
  return { y0, y1, x0, x1 };
}

function cropThumbs(thumbs, width, height, box) {
  if (box.y0 === 0 && box.y1 === height && box.x0 === 0 && box.x1 === width) return thumbs;
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  return thumbs.map((thumb) => {
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y += 1) {
      const row = (box.y0 + y) * width + box.x0;
      out.set(thumb.subarray(row, row + w), y * w);
    }
    return out;
  });
}

function texture(thumb, width, height) {
  // Mean absolute Laplacian on the gray thumb. A photographic frame has detail everywhere; a
  // smooth gradient or a flat card does not.
  let total = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const value = 4 * thumb[y * width + x]
        - thumb[(y - 1) * width + x] - thumb[(y + 1) * width + x]
        - thumb[y * width + x - 1] - thumb[y * width + x + 1];
      total += Math.abs(value);
    }
  }
  return total / Math.max(1, (width - 2) * (height - 2));
}

function returnsToBeforeRatio(thumbs, i, span = 4) {
  const n = thumbs.length;
  if (i < 1 || i + 1 >= n) return 1;
  const current = thumbs[i];
  const first = meanAbs(current, thumbs[i - 1]) + 1e-6;
  let best = Infinity;
  for (let j = Math.max(0, i - 3); j < i; j += 1) {
    const before = thumbs[j];
    const jump = meanAbs(current, before) + 1e-6;
    if (jump < 0.2 * first) continue;
    let later = Infinity;
    for (let k = i + 1; k < Math.min(n, i + 1 + span); k += 1) {
      later = Math.min(later, meanAbs(thumbs[k], before));
    }
    best = Math.min(best, later / jump);
  }
  return best === Infinity ? 1 : best;
}

function briefFlash(track, i) {
  if (i + 2 >= track.n) return false;
  let pre = track.luma[Math.max(0, i - 3)];
  for (let j = Math.max(0, i - 3); j < i; j += 1) pre = Math.min(pre, track.luma[j]);
  const rise = track.luma[i] - pre;
  if (rise <= 5) return false;
  return track.luma[i + 2] - pre < 0.5 * rise && returnsToBeforeRatio(track.thumbs, i) < 0.6;
}

function backToBefore(thumbs, i, colors) {
  if (i < 3) return false;
  const current = thumbs[i];
  const first = meanAbs(current, thumbs[i - 1]);
  if (first < 0.5) return false;
  const returned = Math.min(meanAbs(current, thumbs[i - 3]), meanAbs(current, thumbs[i - 2])) < 0.3 * first;
  if (!returned) return false;
  // A white flash can sit across a colour cut whose gray values return close to the old shot;
  // require the spatial colour key to return too, or the real cut would be discarded.
  if (colors?.length > i) {
    const colorFirst = meanAbs(colors[i], colors[i - 1]);
    const colorReturned = Math.min(meanAbs(colors[i], colors[i - 3]), meanAbs(colors[i], colors[i - 2]));
    if (colorFirst > 1e-6 && colorReturned >= 0.3 * colorFirst) return false;
  }
  return true;
}

function jumpCut(track, i) {
  const { n, changed, pix } = track;
  if (i < 4 || i + 4 > n) return false;
  if (changed[i] < JUMP_MIN_CHANGED) return false;
  const sideC = Math.max(medianRange(changed, Math.max(0, i - 6), i), medianRange(changed, i + 1, Math.min(n, i + 7)));
  const sideD = Math.max(medianRange(pix, Math.max(0, i - 6), i), medianRange(pix, i + 1, Math.min(n, i + 7)));
  if (changed[i] < JUMP_RATIO * (sideC + 0.02) || pix[i] < 2.0 * (sideD + 0.004)) return false;
  let near = 0;
  for (let j = Math.max(0, i - JUMP_QUIET); j < i; j += 1) near = Math.max(near, changed[j]);
  for (let j = i + 1; j <= Math.min(n - 1, i + JUMP_QUIET); j += 1) near = Math.max(near, changed[j]);
  if (near > 0.5 * changed[i]) return false;
  return returnsToBeforeRatio(track.thumbs, i) >= JUMP_MIN_RETURN;
}

function restBreaks(track) {
  const { n, thumbs, fps } = track;
  const height = track.height;
  const width = track.width;
  const grid = height >= width ? LOCKED_GRID : [LOCKED_GRID[1], LOCKED_GRID[0]];
  const gw = grid[0];
  const gh = grid[1];
  const B = new Array(n);
  for (let i = 0; i < n; i += 1) B[i] = resizeArea(thumbs[i], width, height, gw, gh);
  const D = new Array(n);
  for (let i = 0; i < n; i += 1) {
    if (i === 0) {
      D[i] = new Float32Array(gw * gh);
      continue;
    }
    const d = new Float32Array(gw * gh);
    for (let p = 0; p < d.length; p += 1) d[p] = Math.abs(B[i][p] - B[i - 1][p]);
    D[i] = d;
  }
  const radius = Math.max(4, Math.round(fps * 0.5));
  const out = new Float64Array(n * 4);
  for (let i = 1; i < n; i += 1) {
    const around = [];
    for (let j = Math.max(1, i - radius); j <= Math.min(n - 1, i + radius); j += 1) {
      if (j !== i) around.push(D[j]);
    }
    if (around.length < 3) continue;
    const rest = new Uint8Array(gw * gh);
    const hit = new Uint8Array(gw * gh);
    let restCount = 0;
    let hitCount = 0;
    for (let p = 0; p < rest.length; p += 1) {
      const values = [];
      for (const d of around) values.push(d[p]);
      if (median(values) < LOCKED_REST) {
        rest[p] = 1;
        restCount += 1;
        if (D[i][p] > LOCKED_JUMP) {
          hit[p] = 1;
          hitCount += 1;
        }
      }
    }
    let rows = 0;
    let cols = 0;
    for (let y = 0; y < gh; y += 1) {
      for (let x = 0; x < gw; x += 1) {
        if (hit[y * gw + x]) {
          rows += 1;
          break;
        }
      }
    }
    for (let x = 0; x < gw; x += 1) {
      for (let y = 0; y < gh; y += 1) {
        if (hit[y * gw + x]) {
          cols += 1;
          break;
        }
      }
    }
    out[i * 4] = restCount ? hitCount / restCount : 0;
    out[i * 4 + 1] = restCount / (gw * gh);
    out[i * 4 + 2] = rows / gh;
    out[i * 4 + 3] = cols / gw;
  }
  return out;
}

function lockedJump(track, breaks, i) {
  if (i < 4 || i + 3 >= track.n || track.changed[i] < JUMP_MIN_CHANGED) return false;
  const share = breaks[i * 4];
  const rest = breaks[i * 4 + 1];
  const rows = breaks[i * 4 + 2];
  const cols = breaks[i * 4 + 3];
  if (share < LOCKED_BREAK || rest < LOCKED_MIN_REST || rows < LOCKED_ROWS || cols < LOCKED_COLS) return false;
  let near = 0;
  for (let j = Math.max(0, i - 2); j <= Math.min(track.n - 1, i + 2); j += 1) {
    if (j === i || breaks[j * 4 + 1] < LOCKED_MIN_REST) continue;
    near = Math.max(near, breaks[j * 4]);
  }
  return near <= 0.5 * share && returnsToBeforeRatio(track.thumbs, i) >= JUMP_MIN_RETURN;
}

function progress(frames, s, e, lo, hi) {
  const A = frames[s];
  const B = frames[e];
  const out = new Float64Array(hi - lo + 1);
  for (let m = lo; m <= hi; m += 1) {
    const M = frames[m];
    const da = meanAbs(M, A);
    const db = meanAbs(M, B);
    out[m - lo] = da / (da + db + 1e-6);
  }
  return out;
}

function tightSpan(u, lo) {
  let half = 0;
  while (half < u.length && u[half] < 0.5) half += 1;
  if (half >= u.length) return { start: lo, end: lo, middle: lo };
  let s = half;
  while (s > 0 && u[s - 1] > 0.12) s -= 1;
  let e = half;
  while (e < u.length - 1 && u[e] < 0.88) e += 1;
  return { start: lo + Math.max(0, s - 1), end: lo + e, middle: lo + half };
}

function detail(thumb, width, height) {
  let gx = 0;
  let gy = 0;
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 1; x < width; x += 1) gx += Math.abs(thumb[row + x] - thumb[row + x - 1]);
  }
  for (let y = 1; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) gy += Math.abs(thumb[row + x] - thumb[row - width + x]);
  }
  return (gx / Math.max(1, height * (width - 1))) + (gy / Math.max(1, (height - 1) * width));
}

function activeSpan(frames, s, e, fps, lo, hi, width, height) {
  const far = Math.max(2, Math.round(0.2 * fps));
  const reach = Math.round(1.5 * fps);
  const flat = (m) => stdOf(frames[m]) < FLAT_STD;
  const change = (m) => meanAbs(frames[m], frames[m - 1]);
  let s0 = s;
  let e0 = e;
  while (s - 1 > lo && s0 - s < reach && flat(s)) s -= 1;
  if (flat(s)) s = s0;
  while (e + 1 < hi && e - e0 < reach && flat(e)) e += 1;
  if (flat(e)) e = e0;
  const s1 = s;
  const e1 = e;
  const oldFrames = [];
  for (let m = Math.max(lo + 1, s1 + 1 - reach); m <= s1 + 1 - far; m += 1) oldFrames.push(m);
  if (oldFrames.length >= 3) {
    const level = median(oldFrames.map(change));
    const threshold = Math.max(2.5 * level, level + 1.0);
    const soft = 0.6 * median(oldFrames.map((m) => detail(frames[m], width, height)));
    while (s - 1 > lo && s1 - s < reach && (change(s) > threshold || detail(frames[s], width, height) < soft)) s -= 1;
  }
  const newFrames = [];
  for (let m = e1 + far + 1; m <= Math.min(hi, e1 + reach); m += 1) newFrames.push(m);
  if (newFrames.length >= 3) {
    const level = median(newFrames.map(change));
    const threshold = Math.max(2.5 * level, level + 1.0);
    const soft = 0.6 * median(newFrames.map((m) => detail(frames[m], width, height)));
    while (e + 1 < hi && e - e1 < reach && (change(e + 1) > threshold || detail(frames[e], width, height) < soft)) e += 1;
  }
  return [Math.max(lo, s), Math.min(hi, e)];
}

function transitionSpan(frames, b, fps, lo, hi, kind, width, height) {
  if (kind === 'cut' || kind === 'jump') return activeSpan(frames, b - 1, b, fps, lo, hi, width, height);
  let best = null;
  for (const seconds of SPAN_SECONDS) {
    const w = Math.max(2, Math.round(seconds * fps));
    const s = Math.max(lo, b - w);
    const e = Math.min(hi, b + w - 1);
    const p = Math.max(2, Math.min(w, Math.round(0.2 * fps)));
    const a = Math.max(lo, s - p);
    const z = Math.min(hi, e + p);
    if (s >= e || a === s || z === e) break;
    const dab = meanAbs(frames[s], frames[e]) + 1e-6;
    let before = 0;
    for (let i = a; i < s; i += 1) before = Math.max(before, meanAbs(frames[i], frames[s]));
    let after = 0;
    for (let i = e + 1; i <= z; i += 1) after = Math.max(after, meanAbs(frames[i], frames[e]));
    if (before > SPAN_PLATEAU * dab || after > SPAN_PLATEAU * dab) continue;
    const inner = progress(frames, s, e, s, e);
    const k = inner.findIndex((value) => value >= 0.5);
    if (k < 0) continue;
    let i = k;
    while (i > 0 && inner[i - 1] > 0.12) i -= 1;
    let j = k;
    while (j < inner.length - 1 && inner[j] < 0.88) j += 1;
    best = [s + Math.max(0, i - 1), s + j];
    if (i >= 2 && j <= inner.length - 3) break;
  }
  return best || activeSpan(frames, b - 1, b, fps, lo, hi, width, height);
}

function steadyMorph(frames, i, k) {
  const n = frames.length;
  const rate = (a, b) => {
    const start = Math.max(0, a);
    const end = Math.min(n - 1, b);
    if (end - start < k) return null;
    return meanAbs(frames[end], frames[start]) * (2 * k) / (end - start);
  };
  const mid = rate(i - k, i + k);
  const around = [rate(i - 3 * k, i - k), rate(i + k, i + 3 * k)].filter((value) => value !== null);
  return Boolean(mid && around.length && mid < 1.3 * Math.max(...around));
}

function findGradual(frames, fps, taken, width, height) {
  const n = frames.length;
  const small = resizeFrames(frames, width, height, 12, 16);
  const found = [];
  for (const seconds of GRADUAL_SECONDS) {
    const length = Math.max(4, Math.round(seconds * fps));
    const pad = Math.max(3, Math.floor(length / 2));
    for (let s = pad; s < n - length - pad; s += Math.max(1, Math.floor(length / 5))) {
      const e = s + length;
      if (taken.some((b) => s - pad <= b && b <= e + pad)) continue;
      if (found.some((entry) => entry[0] - pad <= s + Math.floor(length / 2) && s + Math.floor(length / 2) <= entry[1] + pad)) continue;
      const dab = meanAbs(small[s], small[e]);
      if (dab < 10) continue;
      if (meanAbs(small[s - pad], small[s]) > GRADUAL_PLATEAU * dab
        || meanAbs(small[e + pad], small[e]) > GRADUAL_PLATEAU * dab) continue;
      const bd = blockDiff(frames[s], frames[e], width, height);
      const medianBd = median(bd);
      let changedBlocks = 0;
      for (let i = 0; i < bd.length; i += 1) if (bd[i] > Math.max(10, 0.5 * medianBd)) changedBlocks += 1;
      if (changedBlocks / bd.length < GRADUAL_MIN_CHANGED) continue;
      if (sameStructure(frames[s], frames[e], width, height)
        || motionExplains(frames[s], frames[e], width, height)) continue;
      if (Math.min(stdOf(frames[s]), stdOf(frames[e])) < 12) continue;
      const u = progress(frames, s, e, s - pad, e + pad);
      let early = 0;
      for (let i = 0; i < pad && i < u.length; i += 1) early = Math.max(early, u[i]);
      let late = 1;
      for (let i = Math.max(0, u.length - pad); i < u.length; i += 1) late = Math.min(late, u[i]);
      if (early > 0.3 || late < 0.7) continue;
      const tight = tightSpan(u, s - pad);
      const ra = Math.max(0, tight.start - Math.max(2, Math.floor((tight.end - tight.start) / 2)));
      const rz = Math.min(n - 1, tight.end + Math.max(2, Math.floor((tight.end - tight.start) / 2)));
      const d2 = meanAbs(frames[tight.start], frames[tight.end]);
      if (meanAbs(frames[ra], frames[tight.start]) > GRADUAL_PLATEAU * d2
        || meanAbs(frames[rz], frames[tight.end]) > GRADUAL_PLATEAU * d2) continue;
      found.push([tight.start, tight.end, tight.middle]);
    }
  }
  return found;
}

function regionFit(A, B, mids, width, height) {
  const dab = blockDiff(A, B, width, height);
  const sig = new Uint8Array(dab.length);
  let sigCount = 0;
  const medianDab = median(dab);
  for (let i = 0; i < dab.length; i += 1) {
    if (dab[i] > Math.max(10, 0.5 * medianDab)) {
      sig[i] = 1;
      sigCount += 1;
    }
  }
  if (sigCount / dab.length < 0.4 || mids.length < 2) return null;
  const pure = [];
  const shares = [];
  const news = [];
  for (const M of mids) {
    const da = blockDiff(M, A, width, height);
    const db = blockDiff(M, B, width, height);
    let pureCount = 0;
    let sigSeen = 0;
    let newCount = 0;
    const flag = new Uint8Array(sig.length);
    for (let i = 0; i < sig.length; i += 1) {
      if (!sig[i]) continue;
      sigSeen += 1;
      if (Math.min(da[i], db[i]) < 0.4 * dab[i]) pureCount += 1;
      if (db[i] < da[i]) {
        newCount += 1;
        flag[i] = 1;
      }
    }
    pure.push(sigSeen ? pureCount / sigSeen : 0);
    shares.push(sigSeen ? newCount / sigSeen : 0);
    news.push(flag);
  }
  const central = pure.filter((value, index) => shares[index] > 0.2 && shares[index] < 0.8);
  if (Math.min(...(central.length ? central : pure)) < 0.6 || percentile(pure, 0.2) < 0.7) return null;
  if (shares[shares.length - 1] - shares[0] < 0.3) return null;
  let flips = 0;
  let counted = 0;
  for (let i = 0; i < sig.length; i += 1) {
    if (!sig[i]) continue;
    counted += 1;
    let changedOnce = false;
    for (let k = 1; k < news.length; k += 1) {
      if (news[k][i] < news[k - 1][i]) {
        changedOnce = true;
        break;
      }
    }
    if (changedOnce) flips += 1;
  }
  if (counted && flips / counted > 0.2) return null;
  const when = new Array(sig.length).fill(0);
  for (let i = 0; i < sig.length; i += 1) {
    if (!sig[i]) continue;
    const at = news.findIndex((flag) => flag[i]);
    when[i] = at < 0 ? mids.length : at;
  }
  const xs = [];
  const ys = [];
  const rad = [];
  const vals = [];
  for (let gy = 0; gy < GRID_ROWS; gy += 1) {
    for (let gx = 0; gx < GRID_COLS; gx += 1) {
      const i = gy * GRID_COLS + gx;
      if (!sig[i]) continue;
      xs.push(gx);
      ys.push(gy);
      rad.push(Math.hypot((gx - (GRID_COLS - 1) / 2) / GRID_COLS, (gy - (GRID_ROWS - 1) / 2) / GRID_ROWS));
      vals.push(when[i]);
    }
  }
  const corr = (a) => {
    const ma = mean(a);
    const mv = mean(vals);
    let num = 0;
    let da = 0;
    let dv = 0;
    for (let i = 0; i < vals.length; i += 1) {
      num += (a[i] - ma) * (vals[i] - mv);
      da += (a[i] - ma) * (a[i] - ma);
      dv += (vals[i] - mv) * (vals[i] - mv);
    }
    return da > 0 && dv > 0 ? num / Math.sqrt(da * dv) : 0;
  };
  const cx = corr(xs);
  const cy = corr(ys);
  const cr = corr(rad);
  let direction = '';
  if (Math.max(Math.abs(cx), Math.abs(cy), Math.abs(cr)) >= 0.55) {
    if (Math.abs(cr) >= Math.max(Math.abs(cx), Math.abs(cy))) direction = cr > 0 ? 'center_out' : 'edges_in';
    else if (Math.min(Math.abs(cx), Math.abs(cy)) >= 0.45) direction = 'diagonal';
    else if (Math.abs(cx) > Math.abs(cy)) direction = cx > 0 ? 'right' : 'left';
    else direction = cy > 0 ? 'down' : 'up';
  }
  return { direction };
}

function blendFit(A, B, mids) {
  let denom = 0;
  let scale = 0;
  for (let i = 0; i < A.length; i += 1) {
    const d = B[i] - A[i];
    denom += d * d;
    scale += Math.abs(d);
  }
  denom = Math.max(1e-6, denom);
  scale = Math.max(1e-6, scale / A.length);
  const residuals = [];
  const alphas = [];
  for (const M of mids) {
    let dot = 0;
    let residual = 0;
    for (let i = 0; i < A.length; i += 1) {
      const d = B[i] - A[i];
      dot += (M[i] - A[i]) * d;
    }
    const alpha = dot / denom;
    alphas.push(alpha);
    for (let i = 0; i < A.length; i += 1) {
      const d = B[i] - A[i];
      residual += Math.abs(M[i] - (A[i] + alpha * d));
    }
    residuals.push(residual / A.length / scale);
  }
  let rising = true;
  if (alphas.length >= 3) {
    let corr = 0;
    if (alphas.some((value) => value !== alphas[0])) {
      const ma = mean(alphas);
      let num = 0;
      let da = 0;
      let dv = 0;
      for (let i = 0; i < alphas.length; i += 1) {
        num += (i - (alphas.length - 1) / 2) * (alphas[i] - ma);
        da += (i - (alphas.length - 1) / 2) ** 2;
        dv += (alphas[i] - ma) ** 2;
      }
      corr = da > 0 && dv > 0 ? num / Math.sqrt(da * dv) : 0;
    }
    rising = corr > 0.85 && alphas[0] < 0.6 && alphas[alphas.length - 1] > 0.4;
  }
  return { residual: median(residuals), rising };
}

function correlation(a, b) {
  const ma = mean(a);
  const mb = mean(b);
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i += 1) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da > 0 && db > 0 ? num / Math.sqrt(da * db) : 0;
}

function flipHorizontal(image, width, height) {
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) out[row + x] = image[row + width - 1 - x];
  }
  return out;
}

function transpose(image, width, height) {
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) out[x * height + y] = image[y * width + x];
  }
  return out;
}

// The in-between frame a straight edge would show after travelling d pixels. Kept from the
// reference's wipe/slide test so a short run of hard changes can be read as one editor transition
// instead of several invented cuts.
function compose(A, B, width, height, mode, direction, d) {
  if (direction === 'up' || direction === 'down') {
    const at = transpose(A, width, height);
    const bt = transpose(B, width, height);
    return transpose(compose(at, bt, height, width, mode, direction === 'up' ? 'left' : 'right', d), height, width);
  }
  if (direction === 'right') {
    const af = flipHorizontal(A, width, height);
    const bf = flipHorizontal(B, width, height);
    return flipHorizontal(compose(af, bf, width, height, mode, 'left', d), width, height);
  }
  if (d <= 0) return Float32Array.from(A);
  if (d >= width) return Float32Array.from(B);
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (x < width - d) {
        out[row + x] = mode === 'push' || mode === 'reveal' ? A[row + x + d] : A[row + x];
      } else {
        out[row + x] = mode === 'push' || mode === 'cover' ? B[row + x - (width - d)] : B[row + x];
      }
    }
  }
  return out;
}

function edgeFit(A, B, mids, width, height) {
  const dab = meanAbs(A, B) + 1e-6;
  let best = null;
  for (const direction of ['left', 'right', 'up', 'down']) {
    const size = direction === 'left' || direction === 'right' ? width : height;
    const steps = [...new Set(Array.from({ length: Math.min(size + 1, 33) }, (_, i) => (
      Math.floor(i * size / Math.max(1, Math.min(size + 1, 33) - 1))
    )))];
    for (const mode of ['wipe', 'push', 'cover', 'reveal']) {
      const frames = steps.map((step) => compose(A, B, width, height, mode, direction, step));
      const residuals = [];
      const positions = [];
      for (const M of mids) {
        let bestError = Infinity;
        let bestStep = 0;
        for (let i = 0; i < frames.length; i += 1) {
          const error = meanAbs(M, frames[i]);
          if (error < bestError) {
            bestError = error;
            bestStep = steps[i];
          }
        }
        residuals.push(bestError / dab);
        positions.push(bestStep / size);
      }
      const residual = median(residuals);
      if (!best || residual < best.resid * (best.mode === 'wipe' && mode !== 'wipe' ? 0.8 : 1.0)) {
        best = { mode, direction, resid: residual, positions };
      }
    }
  }
  if (!best || best.resid > 0.38) return null;
  if (best.positions.length >= 3) {
    const index = best.positions.map((_, i) => i);
    if (correlation(best.positions, index) < 0.8
      || best.positions[best.positions.length - 1] - best.positions[0] < 0.3) return null;
  }
  return best;
}

function classify(frames, s, e, fps, foundAs, width, height) {
  const A = frames[s];
  const B = frames[e];
  const inner = [];
  for (let i = s + 1; i < e; i += 1) inner.push(i);
  if (inner.length < 2) return { type: foundAs === 'gradual' ? 'cut' : foundAs };
  const picks = [];
  const count = Math.min(9, inner.length);
  for (let i = 0; i < count; i += 1) picks.push(inner[Math.round(i * (inner.length - 1) / Math.max(1, count - 1))]);
  const mids = picks.map((i) => frames[i]);
  const flat = mids.filter((M) => stdOf(M) < FLAT_STD);
  const level = flat.length ? mean(flat.map((M) => mean(M))) : 128;
  if (flat.length && (level < 45 || level > 210) && stdOf(A) > 12 && stdOf(B) > 12) {
    const ramp = mids.filter((M) => stdOf(M) >= 12);
    let kept = 0;
    for (const M of ramp) {
      if (sameStructure(M, A, width, height) || sameStructure(M, B, width, height)) kept += 1;
    }
    if (!ramp.length || kept >= 0.5 * ramp.length || foundAs === 'fade') {
      return { type: 'fade' };
    }
  } else if (foundAs === 'fade') {
    return { type: 'fade' };
  }
  let peak = -Infinity;
  for (const M of mids) peak = Math.max(peak, mean(M));
  if (e - s >= 0.15 * fps && peak > 170 && peak > Math.max(mean(A), mean(B)) + 50) {
    return { type: 'flash' };
  }
  if ((foundAs === 'cut' || foundAs === 'jump' || foundAs === 'burst')
    && e - s < MIN_EFFECT_S * fps) return { type: foundAs === 'burst' ? 'cut' : foundAs };
  const region = regionFit(A, B, mids, width, height);
  const blend = blendFit(A, B, mids);
  const edge = edgeFit(A, B, mids, width, height);
  const edged = () => ({ type: edge.mode === 'wipe' ? 'wipe' : 'slide' });
  const iris = Boolean(region) && (region.direction === 'center_out' || region.direction === 'edges_in');
  if (iris && !(edge && edge.resid < 0.1)) {
    return { type: 'wipe' };
  }
  if (edge && edge.resid < 0.25 && edge.resid < 0.6 * blend.residual) return edged();
  // A defocus/desat/soft cut has low detail on both sides of its middle and no stable edge or
  // blend; call it blur rather than guessing a wipe or dissolve from the dimmer frames.
  // A direct dissolve can also lower detail in its middle, so only a chain of hard changes may
  // become blur here; a single transition keeps the edge/blend reading above.
  if (foundAs === 'burst') {
    const outside = [];
    for (let i = Math.max(0, s - 6); i < s; i += 1) outside.push(detail(frames[i], width, height));
    for (let i = e + 1; i < Math.min(frames.length, e + 7); i += 1) outside.push(detail(frames[i], width, height));
    const base = outside.length ? median(outside) : (detail(frames[s], width, height) + detail(frames[e], width, height)) / 2;
    if (base > 0) {
      const half = Math.max(1, Math.floor(inner.length / 2));
      let softFirst = Infinity;
      let softSecond = Infinity;
      for (let i = 0; i < half; i += 1) softFirst = Math.min(softFirst, detail(frames[inner[i]], width, height));
      for (let i = half; i < inner.length; i += 1) softSecond = Math.min(softSecond, detail(frames[inner[i]], width, height));
      let softest = Infinity;
      for (const i of inner) softest = Math.min(softest, detail(frames[i], width, height));
      if (softest / base < 0.5 && softFirst < 0.6 * base && softSecond < 0.6 * base) return { type: 'blur' };
    }
  }
  if (region) {
    if (edge && edge.resid < 0.8 * blend.residual && !region.direction) return edged();
    return { type: 'wipe' };
  }
  if (blend.residual < 0.25 && blend.rising && (!edge || blend.residual <= edge.resid)) return { type: 'dissolve' };
  if (edge && edge.resid < 0.8 * blend.residual) return edged();
  if (foundAs === 'cut' || foundAs === 'jump' || foundAs === 'dissolve' || foundAs === 'wipe') return { type: foundAs };
  return { type: foundAs === 'burst' ? 'cut' : 'effect' };
}

function oneMove(frames, s, e, width, height) {
  const picks = [];
  const count = Math.min(8, e - s + 1);
  for (let i = 0; i < count; i += 1) picks.push(s + Math.round(i * (e - s) / Math.max(1, count - 1)));
  for (let i = 1; i < picks.length; i += 1) {
    const a = picks[i - 1];
    const b = picks[i];
    if (meanAbs(frames[a], frames[b]) < 1.5) continue;
    if (!motionExplains(frames[a], frames[b], width, height)) return false;
  }
  return true;
}

function burstLink(frames, fps, first, prev, b) {
  if (!(2 <= b - prev && b - prev <= BURST_GAP_S * fps)) return b - prev === 1;
  const whole = meanAbs(frames[Math.max(0, first - 1)], frames[b]) + 1e-6;
  let smallest = Infinity;
  for (let m = prev + 1; m < b; m += 1) smallest = Math.min(smallest, meanAbs(frames[m], frames[m - 1]));
  return smallest > BURST_BUSY * whole;
}

function resolve(frames, fps, boundaries, spans, width, height) {
  const n = frames.length;
  const order = Array.from(boundaries.keys()).sort((a, b) => a - b);
  const items = [];
  for (let i = 0; i < order.length; i += 1) {
    const b = order[i];
    const [kind, strength] = boundaries.get(b);
    let lo = i ? order[i - 1] : 0;
    let hi = i + 1 < order.length ? order[i + 1] - 1 : n - 1;
    let span;
    if (kind === 'cut' || kind === 'jump') {
      const near = TOUCH_GAP_S * fps;
      let farLo = 0;
      for (let j = 0; j < i; j += 1) if (b - order[j] > near) farLo = Math.max(farLo, order[j]);
      let farHi = n - 1;
      for (let j = i + 1; j < order.length; j += 1) if (order[j] - b > near) farHi = Math.min(farHi, order[j] - 1);
      span = activeSpan(frames, b - 1, b, fps, farLo, farHi, width, height);
    } else {
      span = spans.get(b) || transitionSpan(frames, b, fps, lo, hi, kind, width, height);
    }
    items.push({ b, kind, strength, s: Math.max(0, span[0]), e: Math.min(n - 1, span[1]), gradual: spans.has(b) });
  }
  const chains = [];
  for (const item of items) {
    if (chains.length) {
      const chain = chains[chains.length - 1];
      const previous = chain[chain.length - 1];
      const cuts = (previous.kind === 'cut' || previous.kind === 'jump') && (item.kind === 'cut' || item.kind === 'jump');
      const burst = cuts && burstLink(frames, fps, chain[0].b, previous.b, item.b);
      const touching = item.s <= previous.e + 1
        && (previous.e - previous.s > 1 || item.e - item.s > 1)
        && item.b - previous.b <= TOUCH_GAP_S * fps;
      let flat = false;
      if (!touching && item.s - previous.e > 0 && item.s - previous.e <= 2.5 * fps) {
        flat = true;
        for (let k = previous.e; k <= item.s; k += 1) {
          if (stdOf(frames[k]) >= FLAT_STD) {
            flat = false;
            break;
          }
        }
        if (flat && stdOf(frames[Math.max(0, previous.b - 1)]) < FLAT_STD
          && stdOf(frames[item.b]) < FLAT_STD) flat = false;
      }
      if (burst || touching || flat) {
        item.link = flat ? 'flat' : (burst ? 'burst' : 'touching');
        chain.push(item);
        continue;
      }
    }
    chains.push([item]);
  }
  const out = new Map();
  const emit = (b, d, s, e, strength) => {
    d.startFrame = Math.min(s, b - 1);
    d.endFrame = Math.max(e, b);
    out.set(b, [d, strength]);
  };
  const takeover = (d, s, e, b) => {
    if (e - s <= 2) return b;
    if (d.type === 'fade') {
      const flat = [];
      for (let k = s; k <= e; k += 1) if (stdOf(frames[k]) < FLAT_STD) flat.push(k);
      return flat.length ? Math.min(e, flat[flat.length - 1] + 1) : b;
    }
    const u = progress(frames, s, e, s, e);
    const at = u.findIndex((value) => value >= 0.5);
    return Math.min(Math.max(s + (at < 0 ? 0 : at), s + 1), e);
  };
  for (let ci = 0; ci < chains.length; ci += 1) {
    const chain = chains[ci];
    const lo = ci ? chains[ci - 1][chains[ci - 1].length - 1].b : 0;
    const hi = ci + 1 < chains.length ? chains[ci + 1][0].b - 1 : n - 1;
    if (chain.length > 1) {
      let s = chain[0].s;
      let e = Math.max(...chain.map((x) => x.e));
      if (chain.some((x) => x.link === 'burst')) {
        [s, e] = activeSpan(frames, Math.min(s, chain[0].b - 1), Math.max(e, chain[chain.length - 1].b), fps, lo, hi, width, height);
      }
      s = Math.max(s, lo);
      e = Math.min(e, hi);
      const throughFlat = chain.some((x) => x.link === 'flat' || x.kind === 'fade');
      const ramps = chain.some((x) => x.kind !== 'cut' && x.kind !== 'jump');
      let d = classify(frames, s, e, fps, throughFlat ? 'fade' : (ramps ? 'gradual' : 'burst'), width, height);
      if (!REPLACING.has(d.type)) {
        const whole = meanAbs(frames[s], frames[e]) + 1e-6;
        let switches = 0;
        for (let m = s + 1; m <= e; m += 1) if (meanAbs(frames[m], frames[m - 1]) > 0.5 * whole) switches += 1;
        if (switches >= 2) d = { type: 'cut' };
      }
      if (SPECIFIC.has(d.type)) {
        const b = takeover(d, s, e, chain[chain.length - 1].b);
        emit(b, d, s, e, Math.max(...chain.map((x) => x.strength)));
        continue;
      }
    }
    for (let k = 0; k < chain.length; k += 1) {
      const x = chain[k];
      const prev = k ? chain[k - 1].b : (ci ? chains[ci - 1][chains[ci - 1].length - 1].b : 0);
      const next = k + 1 < chain.length ? chain[k + 1].b - 1 : (ci + 1 < chains.length ? chains[ci + 1][0].b - 1 : n - 1);
      const d = classify(frames, x.s, x.e, fps, x.kind, width, height);
      if (x.gradual && (!REPLACING.has(d.type) || ((d.type === 'wipe' || d.type === 'dissolve') && oneMove(frames, x.s, x.e, width, height)))) continue;
      x.s = Math.min(Math.max(x.s, prev), x.b - 1);
      x.e = Math.max(Math.min(x.e, next), x.b);
      if (!REPLACING.has(d.type) && (x.kind === 'cut' || x.kind === 'jump') && x.e - x.s > 1) {
        x.s = x.b - 1;
        x.e = x.b;
      }
      emit(x.b, d, x.s, x.e, x.strength);
    }
  }
  return out;
}

function wipeSearch(frames, fps, boundaries, width, height, score) {
  const n = frames.length;
  const taken = Array.from(boundaries.keys()).sort((a, b) => a - b);
  const tiny = frames.map((frame) => resizeArea(frame, width, height, GRID_COLS, GRID_ROWS));
  const found = [];
  for (const seconds of WIPE_SECONDS) {
    const length = Math.max(6, Math.round(seconds * fps));
    for (let s = 0; s < n - length; s += Math.max(1, Math.floor(length / 6))) {
      const e = s + length;
      const midGuess = s + Math.floor(length / 2);
      if (taken.some((b) => s - Math.floor(length / 2) <= b && b <= e + Math.floor(length / 2))) continue;
      if (found.some(([i]) => Math.abs(midGuess - i) <= length)) continue;
      if (meanAbs(tiny[s], tiny[e]) < 14) continue;
      let peak = 0;
      for (let i = s + 1; i <= e; i += 1) peak = Math.max(peak, score[i]);
      if (peak >= 0.30) continue;
      const dab = blockDiff(frames[s], frames[e], width, height);
      const medianDab = median(dab);
      const sig = [];
      for (let i = 0; i < dab.length; i += 1) if (dab[i] > Math.max(12, 0.5 * medianDab)) sig.push(i);
      if (sig.length / dab.length < 0.75) continue;
      if (texture(frames[s], width, height) < WIPE_MIN_TEXTURE || texture(frames[e], width, height) < WIPE_MIN_TEXTURE) continue;
      const fits = [];
      const shares = [];
      const news = [];
      const qs = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];
      for (const q of qs) {
        const M = frames[s + Math.round(q * length)];
        const da = blockDiff(M, frames[s], width, height);
        const db = blockDiff(M, frames[e], width, height);
        let fit = 0;
        let fresh = 0;
        const flag = new Uint8Array(sig.length);
        for (let k = 0; k < sig.length; k += 1) {
          const i = sig[k];
          if (Math.min(da[i], db[i]) < 0.4 * dab[i] || da[i] + db[i] < 1.2 * dab[i]) fit += 1;
          if (db[i] < da[i]) {
            fresh += 1;
            flag[k] = 1;
          }
        }
        fits.push(fit / sig.length);
        shares.push(fresh / sig.length);
        news.push(flag);
      }
      const innerFits = fits.slice(1, -1);
      if (!innerFits.length || Math.min(...innerFits) < 0.75) continue;
      if (!(shares[1] < shares[3] && shares[3] < shares[5])) continue;
      if (shares[1] > 0.45 || shares[5] < 0.55 || shares[5] - shares[1] < 0.35) continue;
      let flips = 0;
      for (let k = 0; k < sig.length; k += 1) {
        for (let m = 1; m < news.length; m += 1) {
          if (news[m][k] < news[m - 1][k]) {
            flips += 1;
            break;
          }
        }
      }
      if (flips / sig.length > 0.15) continue;
      const prev = taken.filter((b) => b <= s).pop() ?? 0;
      const next = taken.filter((b) => b >= e)[0] ?? n - 1;
      let aroundMax = 0;
      for (const [a, b] of [[Math.max(prev, s - length), s], [e, Math.min(next, e + length)]]) {
        if (b - a >= Math.max(3, Math.floor(length / 3))) {
          const d = blockDiff(frames[a], frames[b], width, height);
          let sum = 0;
          for (const i of sig) sum += d[i];
          aroundMax = Math.max(aroundMax, sum / sig.length * length / (b - a));
        }
      }
      let dabMean = 0;
      for (const i of sig) dabMean += dab[i];
      dabMean /= sig.length;
      if (aroundMax && dabMean < 2.0 * aroundMax) continue;
      if (motionExplains(frames[s], frames[e], width, height)) continue;
      let mid = midGuess;
      for (let j = s + 1; j < e; j += 1) {
        const db = blockDiff(frames[j], frames[e], width, height);
        const da = blockDiff(frames[j], frames[s], width, height);
        let newer = 0;
        for (const i of sig) if (db[i] < da[i]) newer += 1;
        if (newer / sig.length >= 0.5) {
          mid = j;
          break;
        }
      }
      found.push([mid, Math.min(...fits)]);
    }
  }
  return found;
}

export function detectReferenceShots(signals, fps) {
  const n = signals.frames;
  if (n < 1) return { shots: [], boundaries: [] };
  const width = signals.width;
  const height = signals.height;
  const track = {
    n,
    fps,
    width,
    height,
    thumbs: signals.thumbs,
    changed: signals.chg,
    pix: signals.pix,
    hist: signals.hist,
    luma: signals.luma,
    std: signals.std,
    colors: signals.colors || [],
  };
  const score = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    score[i] = 0.6 * track.hist[i] + 0.4 * clamp(track.pix[i] * 4.0, 0, 1);
  }
  score[0] = 0;
  const radius = Math.max(4, Math.round(fps * 0.5));
  const base = localMedian(score, radius);
  const changedBase = localMedian(track.changed, radius);
  const boundaries = new Map();
  const locked = fps <= LOCKED_MAX_FPS ? restBreaks(track) : null;
  for (let i = 1; i < n; i += 1) {
    const value = score[i];
    const strong = value > 0.30 && value > base[i] * 2.5 + 0.06 && track.changed[i] > 0.25;
    const relative = track.changed[i] > 0.45 && track.changed[i] > changedBase[i] * 3 + 0.2 && value > base[i] * 4 + 0.03;
    let stillSwap = false;
    if (value > 0.30 && track.hist[i] > 0.25 && track.changed[i] > 0.18 && changedBase[i] < 0.01
      && value > base[i] * 5 + 0.1 && i >= 3) {
      let frozen = true;
      for (let j = i - 3; j < i; j += 1) if (track.pix[j] > 1e-3) frozen = false;
      stillSwap = frozen;
    }
    const jump = jumpCut(track, i) || (locked ? lockedJump(track, locked, i) : false);
    if (!(strong || relative || stillSwap || jump)) continue;
    if (briefFlash(track, i) || backToBefore(track.thumbs, i, track.colors)) continue;
    const sameTake = jump && track.hist[i] < 0.4 && track.changed[i] < 0.5;
    boundaries.set(i, [sameTake ? 'jump' : 'cut', Math.max(value, track.changed[i])]);
  }

  const lowLuma = Math.min(10, percentile(track.luma, 0.5) * 0.35);
  for (let i = 0; i < n;) {
    if (!(track.luma[i] < lowLuma || track.luma[i] > 248)) {
      i += 1;
      continue;
    }
    let j = i;
    while (j < n && (track.luma[j] < lowLuma || track.luma[j] > 248)) j += 1;
    let minStd = Infinity;
    for (let k = i; k < j; k += 1) minStd = Math.min(minStd, track.std[k]);
    if (i > 0 && j < n && j - i <= fps * 2.5 && minStd < 4) {
      let near = false;
      for (const b of boundaries.keys()) if (Math.abs(j - b) < radius) near = true;
      if (!near && !backToBefore(track.thumbs, j, track.colors)) boundaries.set(j, ['fade', 0.5]);
    }
    i = j;
  }

  const box = cropBox(track.thumbs, Array.from(boundaries.values()).filter(([kind]) => kind === 'cut').length, width, height);
  const frames = cropThumbs(track.thumbs, width, height, box);
  const frameWidth = box.x1 - box.x0;
  const frameHeight = box.y1 - box.y0;

  // The reference skips these passes on clips at or under two seconds; this tool keeps them for
  // shorter references so a real dissolve is not silently missed.
  const spans = new Map();
  for (const radiusFrames of [Math.max(2, Math.round(fps * 0.12)),
    Math.max(3, Math.round(fps * 0.2)), Math.max(5, Math.round(fps * 0.45))]) {
    const candidates = [];
    for (let i = radiusFrames; i < n - radiusFrames; i += 1) {
      let peak = 0;
      for (let j = i - radiusFrames + 1; j <= i + radiusFrames; j += 1) peak = Math.max(peak, score[j]);
      if (peak >= 0.30) continue;
      const A = frames[i - radiusFrames];
      const B = frames[i + radiusFrames];
      const M = frames[i];
      const minA = stdOf(A);
      const minB = stdOf(B);
      let far = 0;
      for (let p = 0; p < A.length; p += 1) {
        if (Math.abs(B[p] - A[p]) > Math.max(6, 0.35 * Math.min(minA, minB))) far += 1;
      }
      if (far / A.length < 0.15) continue;
      let dot = 0;
      let denom = 0;
      let scale = 0;
      for (let p = 0; p < A.length; p += 1) {
        const d = B[p] - A[p];
        dot += (M[p] - A[p]) * d;
        denom += d * d;
        scale += Math.abs(d);
      }
      if (denom <= 0) continue;
      const alpha = dot / denom;
      if (!(alpha >= 0.2 && alpha <= 0.8)) continue;
      scale /= A.length;
      let residual = 0;
      for (let p = 0; p < A.length; p += 1) residual += Math.abs(M[p] - (A[p] + alpha * (B[p] - A[p])));
      residual /= A.length * Math.max(1e-6, scale);
      if (!(residual < 0.20) || steadyMorph(frames, i, radiusFrames)) continue;
      if (motionExplains(A, B, frameWidth, frameHeight) || sameStructure(A, B, frameWidth, frameHeight)) continue;
      candidates.push({ frame: i, residual });
    }
    // The k windows can surround one dissolve several times; keep the candidate with the lowest
    // residual first, as the reference does, rather than whichever frame the scan happens to hit.
    candidates.sort((a, b) => a.residual - b.residual);
    for (const candidate of candidates) {
      let near = false;
      for (const b of boundaries.keys()) if (Math.abs(candidate.frame - b) <= 2 * radiusFrames) near = true;
      if (!near) boundaries.set(candidate.frame, ['dissolve', Math.round((1 - candidate.residual) * 1000) / 1000]);
    }
  }

  const foundWipes = wipeSearch(frames, fps, boundaries, frameWidth, frameHeight, score);
  for (const [frame, strength] of foundWipes) boundaries.set(frame, ['wipe', strength]);
  const gradual = findGradual(frames, fps, Array.from(boundaries.keys()).sort((a, b) => a - b), frameWidth, frameHeight);
  for (const [start, end, mid] of gradual) {
    let peak = 0;
    for (let i = start + 1; i <= end; i += 1) peak = Math.max(peak, score[i]);
    if (peak < 0.30 || end - start > 2) {
      boundaries.set(mid, ['gradual', 0.5]);
      spans.set(mid, [start, end]);
    }
  }
  const resolved = resolve(frames, fps, boundaries, spans, frameWidth, frameHeight);
  const order = Array.from(resolved.keys()).sort((a, b) => a - b);
  const minLength = Math.max(1, Math.round(0.35 * fps));
  const shortLength = Math.max(1, Math.round(SHORT_SHOT_S * fps));
  const cleanCut = (frame) => {
    const entry = resolved.get(frame);
    if (!entry) return false;
    return (entry[0].type === 'cut' || entry[0].type === 'jump') && entry[1] >= 0.35;
  };
  const kept = [];
  for (const b of order) {
    const previous = kept.length ? kept[kept.length - 1] : 0;
    const gap = b - previous;
    if (gap >= minLength
      || (gap >= shortLength && cleanCut(b) && (!kept.length || cleanCut(previous))
        && Math.max(0, ...track.changed.slice(previous + 1, b)) < 0.3)) {
      kept.push(b);
    } else if (kept.length && resolved.get(b)[1] > resolved.get(kept[kept.length - 1])[1]
      && b - (kept.length > 1 ? kept[kept.length - 2] : 0) >= shortLength) {
      kept[kept.length - 1] = b;
    }
  }
  if (kept.length && n - kept[kept.length - 1] < minLength) {
    const b = kept[kept.length - 1];
    let held = n - b >= shortLength && cleanCut(b);
    if (held) {
      for (let i = b + 1; i < n; i += 1) if (track.changed[i] >= 0.3) held = false;
    }
    if (!held) kept.pop();
  }
  const starts = [0, ...kept];
  const shots = starts.map((start, index) => ({
    start,
    end: index + 1 < starts.length ? starts[index + 1] : n,
  })).filter((shot) => shot.end > shot.start);
  const output = kept.map((frame) => {
    const [transition] = resolved.get(frame);
    const boundary = { frame, type: transition.type };
    if (!['cut', 'jump'].includes(transition.type)) {
      if (Number.isFinite(transition.startFrame) && Number.isFinite(transition.endFrame)) {
        boundary.startFrame = transition.startFrame;
        boundary.endFrame = transition.endFrame;
      }
    }
    return boundary;
  });
  return { shots, boundaries: output };
}
