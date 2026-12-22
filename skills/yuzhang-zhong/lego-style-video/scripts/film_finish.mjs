#!/usr/bin/env node
/**
 * film_finish.mjs
 * The finishing stack shared by the local renderer and the external-clip assembler
 * (Node standard library only; the delivery-size steps run inside ffmpeg).
 *
 * - Render styles: clear (sharp), fuzzy (slight phone-camera softness) and cinematic (the default
 *   for episodes). Cinematic is the macro-lens look of a tabletop brickfilm: shallow depth of
 *   field, a soft glow on glossy ABS highlights and a film curve; grain and a letterbox are
 *   opt-in. Every part is switchable through spec.look.
 * - Depth of field: animation plates carry camera distance in their alpha channel; the edit
 *   stage blurs what is in front of and behind the focus distance with a thin-lens model, so
 *   close-ups on long lenses get a soft background and wide shots stay sharp.
 * - Bloom: only near-white light glows, and the glow is normalized by how much of the frame is
 *   bright, so pastel sets keep their contrast.
 * - Film looks: a tone curve, split toning and vibrance baked into a 3D LUT (.cube) that ffmpeg
 *   applies at delivery size. The same LUT unifies clips that came from different AI engines.
 * - Colour: every delivery graph converts RGB to BT.709 and tags the stream, so phones and
 *   platforms show the colours that were graded (untagged BT.601 shifted saturated colours).
 */

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const evenPx = (v) => Math.max(2, 2 * Math.round(v / 2));

// ---------------------------------------------------------------------------------------
// Render styles (--style clear | fuzzy | cinematic)
// ---------------------------------------------------------------------------------------

/**
 * Same geometry, props, camera and acting; only the finish differs, and every finish is applied
 * after the plates are rendered, so one set of kept plates gives all three looks.
 *   clear      sharp and clean (Mitchell upscale + gentle sharpen)
 *   fuzzy      the slight softness of a phone filming a tabletop set, not a defocus
 *   cinematic  depth of field on closer shots, bloom on highlights, a film curve with split
 *              toning (grain is opt-in: look.grain)
 */
export const RENDER_STYLES = {
  clear: { label: "Clear (sharp, promotional)", labelZh: "清晰版（锐利清爽，适合宣传）" },
  fuzzy: { label: "Fuzzy (slightly soft, like a phone filming the set)", labelZh: "模糊版（轻微柔和，像手机实拍桌面场景）" },
  cinematic: { label: "Cinematic (depth of field, highlight bloom, film curve)", labelZh: "电影感（景深虚化、高光柔光、胶片曲线）" }
};

/** Episodes are finished in this style unless the spec or --style says otherwise. */
export const DEFAULT_EPISODE_STYLE = "cinematic";

const FUZZY_ALIASES = ["fuzzy", "blur", "soft", "mohu", "模糊", "模糊版", "柔和"];
const CINEMATIC_ALIASES = ["cinematic", "cinema", "film", "movie", "blockbuster", "dianying", "电影", "电影感", "电影版", "大片", "大片感"];

/** Normalize a style name; anything unknown (or empty) is "clear". */
export function normalizeRenderStyle(value) {
  const s = String(value || "clear").trim().toLowerCase();
  if (FUZZY_ALIASES.includes(s)) return "fuzzy";
  if (CINEMATIC_ALIASES.includes(s)) return "cinematic";
  return "clear";
}

/** The style an episode is finished in: --style, then spec.style / spec.look.style, then the default. */
export function resolveEpisodeStyle(spec = {}, cliStyle = null) {
  const raw = cliStyle || spec.style || (spec.look && spec.look.style);
  return raw ? normalizeRenderStyle(raw) : DEFAULT_EPISODE_STYLE;
}

// ---------------------------------------------------------------------------------------
// Film looks (baked into a 3D LUT)
// ---------------------------------------------------------------------------------------

/**
 * contrast / pivot  S-curve around the pivot (display-referred); highlights roll off instead of clipping
 * toe               matte lift of pure black
 * gain              white balance multiplier
 * shadows / highlights   split-toning offsets added in the dark / bright ranges
 * sat / vibrance    saturation, and extra saturation for colours that are not yet saturated
 */
export const FILM_LOOKS = {
  // Default: vivid, so brick primaries stay bright on a phone. Slightly cool shadows, warm highlights.
  cinema: { contrast: 1.1, pivot: 0.42, toe: 0.008, gain: [1, 1, 1], shadows: [-0.012, 0.002, 0.02], highlights: [0.016, 0.006, -0.014], sat: 1.04, vibrance: 0.1 },
  // Stronger teal-and-orange separation for action and trailers.
  blockbuster: { contrast: 1.16, pivot: 0.42, toe: 0.01, gain: [1, 1, 1], shadows: [-0.032, 0.008, 0.036], highlights: [0.034, 0.012, -0.03], sat: 1.02, vibrance: 0.08 },
  // Late-afternoon warmth for cozy and nostalgic stories.
  golden: { contrast: 1.08, pivot: 0.44, toe: 0.012, gain: [1.035, 1.0, 0.945], shadows: [0.01, 0.0, -0.006], highlights: [0.028, 0.014, -0.028], sat: 1.06, vibrance: 0.08 },
  // Cool night look that keeps faces readable.
  moonlight: { contrast: 1.12, pivot: 0.4, toe: 0.006, gain: [0.88, 0.96, 1.08], shadows: [-0.02, 0.0, 0.03], highlights: [-0.004, 0.004, 0.012], sat: 0.86, vibrance: 0.04 },
  // Low saturation, hard contrast for thrillers.
  bleach: { contrast: 1.22, pivot: 0.42, toe: 0.004, gain: [1, 1, 1], shadows: [-0.006, 0.0, 0.008], highlights: [0.004, 0.002, -0.004], sat: 0.7, vibrance: 0 },
  // Film curve only, no colour shift.
  natural: { contrast: 1.07, pivot: 0.42, toe: 0.006, gain: [1, 1, 1], shadows: [0, 0, 0], highlights: [0, 0, 0], sat: 1.02, vibrance: 0.05 }
};

function toneCurve(x, c, p) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return x < p ? p * Math.pow(x / p, c) : 1 - (1 - p) * Math.pow((1 - x) / (1 - p), c);
}

/** (r, g, b in 0..1) -> graded [r, g, b] for a FILM_LOOKS entry; strength 0 = identity. */
export function filmLookTransform(lookName = "cinema", strength = 1) {
  const L = FILM_LOOKS[lookName] || FILM_LOOKS.cinema;
  const k = clamp(Number(strength), 0, 1.5);
  return (r0, g0, b0) => {
    let r = r0 * L.gain[0];
    let g = g0 * L.gain[1];
    let b = b0 * L.gain[2];
    // Tone curve: half per channel (filmic, desaturates extremes a little), half on luma (keeps hue).
    const y0 = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const y1 = toneCurve(y0, L.contrast, L.pivot);
    const ratio = y0 > 1e-5 ? y1 / y0 : 1;
    r = mix(toneCurve(r, L.contrast, L.pivot), r * ratio, 0.5);
    g = mix(toneCurve(g, L.contrast, L.pivot), g * ratio, 0.5);
    b = mix(toneCurve(b, L.contrast, L.pivot), b * ratio, 0.5);
    // Split toning. The highlight tint is a bell over the upper mids, so paper white stays white.
    const y = clamp(0.2126 * r + 0.7152 * g + 0.0722 * b, 0, 1);
    const sh = (1 - smoothstep(0, 0.55, y)) ** 2;
    const hi = smoothstep(0.4, 0.75, y) * (1 - smoothstep(0.82, 1, y));
    r += L.shadows[0] * sh + L.highlights[0] * hi;
    g += L.shadows[1] * sh + L.highlights[1] * hi;
    b += L.shadows[2] * sh + L.highlights[2] * hi;
    // Saturation with vibrance.
    const y2 = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    const s = L.sat + L.vibrance * (1 - clamp(chroma, 0, 1));
    r = y2 + (r - y2) * s;
    g = y2 + (g - y2) * s;
    b = y2 + (b - y2) * s;
    // Matte lift.
    r = L.toe + (1 - L.toe) * r;
    g = L.toe + (1 - L.toe) * g;
    b = L.toe + (1 - L.toe) * b;
    return [clamp(mix(r0, r, k), 0, 1), clamp(mix(g0, g, k), 0, 1), clamp(mix(b0, b, k), 0, 1)];
  };
}

/** A .cube 3D LUT (red varies fastest) for ffmpeg's lut3d filter or any grading tool. */
export function buildFilmLutCube(lookName = "cinema", size = 33, strength = 1) {
  const n = clamp(Math.round(Number(size) || 33), 2, 65);
  const f = filmLookTransform(lookName, strength);
  const rows = [`TITLE "lego-style-video ${FILM_LOOKS[lookName] ? lookName : "cinema"}"`, `LUT_3D_SIZE ${n}`, "DOMAIN_MIN 0.0 0.0 0.0", "DOMAIN_MAX 1.0 1.0 1.0"];
  for (let bi = 0; bi < n; bi++) {
    for (let gi = 0; gi < n; gi++) {
      for (let ri = 0; ri < n; ri++) {
        const [r, g, b] = f(ri / (n - 1), gi / (n - 1), bi / (n - 1));
        rows.push(`${r.toFixed(5)} ${g.toFixed(5)} ${b.toFixed(5)}`);
      }
    }
  }
  return `${rows.join("\n")}\n`;
}

// ---------------------------------------------------------------------------------------
// Finish settings
// ---------------------------------------------------------------------------------------

/** The film look a cinematic episode takes from its tone when look.film does not name one. */
const TONE_FILM = { cozy: "golden", action: "blockbuster", epic: "blockbuster" };

const amount = (value, fallback, max) => {
  if (value === false) return 0;
  if (value === true) return Math.max(fallback, 1);
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? clamp(n, 0, max) : fallback;
};

/**
 * Resolve the finish for a style. Every part can be set on its own in spec.look, in any style:
 *   film: "cinema" | "blockbuster" | "golden" | "moonlight" | "bleach" | "natural" | "none"
 *         (cinematic default: by tone, golden for cozy, blockbuster for action and epic,
 *         cinema for everything else)
 *   filmStrength 0..1.5, bloom 0..2, grain 0..2, dof 0..2.5, aperture (f-number, lower = softer
 *   background), letterbox 0..0.2 (bar height as a share of the frame height)
 * Grain is off unless look.grain asks for it: at the same quality it costs 60-130% more bitrate,
 * and a platform's own re-encode spends its bits on the grain instead of the picture.
 * `external: true` is the assembler's default for AI clips: a lighter film look that unifies
 * clips from different engines, and no bloom or depth of field (generated clips carry their own).
 */
/**
 * Brickfilm frame rate. Real brickfilms are shot one frame at a time and played "on twos": each
 * picture is held for two frames of a 24 fps delivery, which is what makes them read as plastic
 * moved by hand rather than as CG. Episodes are held at 12 pictures a second unless
 * look.stopMotion (or --stop-motion) says otherwise: a number (4-30), or false / "off" /
 * "smooth" for every frame. Captions stay smooth: libass draws them at delivery rate.
 */
export const DEFAULT_STOP_MOTION_FPS = 12;
export function resolveStopMotion(look = {}, cli = null) {
  const raw = cli !== null && cli !== undefined ? cli : look && look.stopMotion;
  if (raw === undefined || raw === null || raw === true || raw === "") return DEFAULT_STOP_MOTION_FPS;
  const s = String(raw).trim().toLowerCase();
  if (raw === false || ["off", "false", "no", "none", "smooth", "0"].includes(s)) return 0;
  if (["on", "true", "yes", "twos"].includes(s)) return DEFAULT_STOP_MOTION_FPS;
  if (s === "ones") return 0;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? clamp(Math.round(n), 4, 30) : DEFAULT_STOP_MOTION_FPS;
}

export function resolveFinish(spec = {}, style = DEFAULT_EPISODE_STYLE, opts = {}) {
  const look = (spec && spec.look) || {};
  const st = normalizeRenderStyle(style);
  const cine = st === "cinematic";
  const external = Boolean(opts.external);
  const off = look.film === false || look.film === "none" || look.film === "off";
  const film = off ? null : FILM_LOOKS[look.film] ? look.film : cine ? TONE_FILM[String((spec && spec.tone) || "").toLowerCase()] || "cinema" : null;
  return {
    style: st,
    film,
    filmStrength: film ? amount(look.filmStrength, external ? 0.7 : 1, 1.5) : 0,
    bloom: amount(look.bloom, cine && !external ? 1 : 0, 2),
    // Toy photography: a macro lens on a tabletop set, so the cinematic look is shallow (the
    // room behind the bricks melts) and carries a little live grain, like a phone or a
    // camera filming real plastic.
    grain: amount(look.grain, cine && !external ? 0.3 : 0, 2),
    dof: external ? 0 : amount(look.dof, cine ? 1.6 : 0, 2.5),
    // Every shot of a cinematic brick film is shot through the macro lens, preset cameras too.
    dofAll: cine && !external && look.dofAll !== false,
    aperture: clamp(Number(look.aperture) || 2.0, 0.7, 22),
    letterbox: amount(look.letterbox, 0, 0.2),
    stopMotion: external ? 0 : resolveStopMotion(look, opts.stopMotion),
    lutName: opts.lutName || null
  };
}

// ---------------------------------------------------------------------------------------
// Delivery filter graph (ffmpeg)
// ---------------------------------------------------------------------------------------

/** Output options that tag the H.264 stream as BT.709, limited range. */
export const BT709_OUTPUT_ARGS = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"];
/** scale filter options that convert to BT.709 limited range, and the filter that tags frames so. */
export const TO_BT709 = "out_color_matrix=bt709:out_range=tv";
export const TAG_BT709 = "setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv";

/**
 * The finishing steps that run on full-size YUV frames: sharpen, grain, letterbox, captions.
 * Captions come last so they stay clean. Returns a filter chain without labels.
 */
function yuvTail(st, finish, assName, W, H) {
  const k = W / 1080;
  const tail = [];
  if (st === "clear") tail.push("unsharp=3:3:0.35:3:3:0.0");
  else if (st === "cinematic") tail.push("unsharp=3:3:0.22:3:3:0.0");
  if (finish && finish.grain > 0) tail.push(`noise=c0s=${Math.max(1, Math.round(5 * finish.grain * Math.sqrt(k)))}:c0f=t+u`);
  if (finish && finish.letterbox > 0) {
    const bar = evenPx(H * finish.letterbox);
    tail.push(`drawbox=x=0:y=0:w=iw:h=${bar}:color=black:t=fill`, `drawbox=x=0:y=ih-${bar}:w=iw:h=${bar}:color=black:t=fill`);
  }
  if (assName) tail.push(`ass=${assName}`);
  tail.push("format=yuv420p");
  return tail.join(",");
}

/**
 * ffmpeg filter graph from [inLabel] (RGB frames from the edit stage) to [outLabel]: upscale to
 * delivery size, the film look, BT.709 conversion, then sharpen / grain / letterbox / captions.
 * `finish` comes from resolveFinish (with lutName set to a .cube file in ffmpeg's working
 * directory when a film look is on); without it clear and fuzzy behave as before. Depth of field
 * and bloom are lens effects and already in the frames (createDepthOfField, createBloom).
 */
export function deliveryFilterGraph(profile, style = "clear", assName = null, inLabel = "0:v", outLabel = "v", finish = null) {
  const W = profile.outW, H = profile.outH, k = W / 1080;
  const st = normalizeRenderStyle(style);
  const up = `scale=${W}:${H}:flags=bicubic:param0=0.33:param1=0.33`;
  const lut = finish && finish.film && finish.lutName ? `lut3d=file=${finish.lutName}:interp=tetrahedral` : null;
  const tail = yuvTail(st, finish, assName, W, H);
  // Nothing to do in RGB: convert while scaling.
  if (st !== "fuzzy" && !lut) return `[${inLabel}]${up}:${TO_BT709},format=yuv420p,${TAG_BT709},${tail}[${outLabel}]`;
  const toYuv = `scale=${TO_BT709},format=yuv420p,${TAG_BT709}`;
  if (st !== "fuzzy") return `[${inLabel}]${up},format=gbrp,${lut},${toYuv},${tail}[${outLabel}]`;
  // Fuzzy: the softness of a phone recording (a lower internal resolution, upscaled) and a faint glow.
  const soft = `scale=${evenPx(W * 0.55)}:${evenPx(H * 0.55)}:flags=area,scale=${W}:${H}:flags=bilinear,gblur=sigma=${(0.6 * k).toFixed(2)}`;
  return [
    `[${inLabel}]${up},${soft},format=gbrp,split[fz_a][fz_b]`,
    `[fz_b]scale=${evenPx(W / 4)}:${evenPx(H / 4)}:flags=area,colorlevels=rimin=0.62:gimin=0.62:bimin=0.62,gblur=sigma=${(5 * k).toFixed(2)},scale=${W}:${H}:flags=bilinear[fz_g]`,
    `[fz_a][fz_g]blend=all_mode=screen:all_opacity=0.16${lut ? `,${lut}` : ""},${toYuv},${tail}[${outLabel}]`
  ].join(";");
}

/**
 * The same finish for footage that is already at delivery size in YUV (external AI clips):
 * film look and optional bloom in RGB, back to BT.709, grain, letterbox and captions.
 * Returns { chain } for a plain filter chain, or { extra } when bloom needs a split: three graph
 * segments, the first taking the input and the last producing the output.
 */
export function clipFinishChain(profile, finish = null, assName = null) {
  const W = profile.outW, H = profile.outH, k = W / 1080;
  const tail = yuvTail("external", finish, assName, W, H);
  const lut = finish && finish.film && finish.lutName ? `lut3d=file=${finish.lutName}:interp=tetrahedral` : null;
  const bloom = finish ? finish.bloom : 0;
  if (!lut && !(bloom > 0)) return { chain: `${TAG_BT709},${tail}`, extra: [] };
  if (!(bloom > 0)) return { chain: `format=gbrp,${lut},scale=${TO_BT709},format=yuv420p,${TAG_BT709},${tail}`, extra: [] };
  return {
    chain: null,
    extra: [
      "format=gbrp,split[fin_a][fin_b]",
      `[fin_b]scale=${evenPx(W / 4)}:${evenPx(H / 4)}:flags=area,colorlevels=rimin=0.8:gimin=0.8:bimin=0.8,gblur=sigma=${(7 * k).toFixed(2)},scale=${W}:${H}:flags=bilinear[fin_g]`,
      `[fin_a][fin_g]blend=all_mode=screen:all_opacity=${Number((0.16 * bloom).toFixed(3))}${lut ? `,${lut}` : ""},scale=${TO_BT709},format=yuv420p,${TAG_BT709},${tail}`
    ]
  };
}


// ---------------------------------------------------------------------------------------
// Depth plates and depth of field
// ---------------------------------------------------------------------------------------

/**
 * Animation plates store camera distance in the alpha channel as the square root of the
 * disparity DEPTH_NEAR / d (255 = at or nearer than DEPTH_NEAR, 0 = sky / infinitely far).
 * Circle of confusion is linear in 1/d, and the square root keeps precision at the 2-8 unit
 * distances where subjects stand.
 */
export const DEPTH_NEAR = 0.3;

export function encodeDepth(distance) {
  if (!(distance > 0) || !Number.isFinite(distance)) return 0;
  return clamp(Math.round(255 * Math.sqrt(DEPTH_NEAR / Math.max(DEPTH_NEAR, distance))), 0, 255);
}

/** Alpha code -> 1 / distance. */
export function decodeInverseDepth(code) {
  const q = clamp(code, 0, 255) / 255;
  return (q * q) / DEPTH_NEAR;
}

/**
 * Blur radius in plate pixels per unit of |1/focus - 1/distance| (thin lens). `fov` is the
 * renderer's focal multiplier (lens mm / 18 on the 36 mm long side of a 9:16 frame) and one
 * scene unit is about 0.8 m, so a 60 mm close-up at f/2.8 focused 3 units away gives a far
 * background a radius of about 0.75% of the frame height.
 */
// Minifig scale: a minifig is about 1.7 units tall here but 4 cm on a real table, so the blur a
// macro lens gives the room behind it is about eight times what the same numbers give a
// full-size set.
export const MACRO_COC = 11;
export function cocScale(H, fov, aperture = 2.8, strength = 1) {
  return (H * 0.005625 * MACRO_COC * fov * fov * strength) / Math.max(0.7, aperture);
}

/**
 * The f-number a shot is taken at when it does not set its own: the episode's aperture for
 * subjects within about 3 units (close-ups, medium shots), stopped down the farther the subject
 * stands, the way a wide master is shot. Wide shots stay sharp from the floor in front of the
 * camera to the back wall.
 */
export function autoAperture(base = 2.8, focusDistance = 3) {
  const d = Number(focusDistance);
  return (Number(base) || 2.8) * (d > 3.2 ? (d / 3.2) ** 1.5 : 1);
}

function boxBlurPass(src, dst, w, h, r, horizontal) {
  // Sliding-window box blur of a 4-channel float image along one axis, edges clamped.
  const span = 2 * r + 1;
  const lines = horizontal ? h : w;
  const len = horizontal ? w : h;
  const step = horizontal ? 4 : w * 4;
  for (let l = 0; l < lines; l++) {
    const base = horizontal ? l * w * 4 : l * 4;
    for (let c = 0; c < 4; c++) {
      let acc = 0;
      for (let i = -r; i <= r; i++) acc += src[base + clamp(i, 0, len - 1) * step + c];
      for (let i = 0; i < len; i++) {
        dst[base + i * step + c] = acc / span;
        const add = i + r + 1 < len ? i + r + 1 : len - 1;
        const sub = i - r > 0 ? i - r : 0;
        acc += src[base + add * step + c] - src[base + sub * step + c];
      }
    }
  }
}

/** Variance (in pixels squared) of two box passes of half-width r, i.e. a triangle filter. */
const triVariance = (r) => (2 * r * r + 2 * r) / 3;

/** Smallest half-width whose two-pass variance reaches v. */
function radiusForVariance(v) {
  if (v <= 0.2) return 0;
  return Math.max(1, Math.round((-1 + Math.sqrt(1 + 6 * v)) / 2));
}

/**
 * Everything within this distance (scene units) in front of the nearest and behind the farthest
 * focus point stays sharp: a subject is a body about that deep, not a point.
 */
export const FOCUS_MARGIN = 0.38;

/**
 * Depth of field for W x H RGBA frames whose alpha holds encodeDepth() codes.
 * apply(px, focus, fov, opts) blurs px in place and returns the largest radius used (0 when the
 * whole frame is within focus, which costs one pass over the depth codes). `focus` is a distance
 * along the camera axis or a span { near, far } that covers every subject of the shot; opts:
 * strength, aperture (f-number), margin (default FOCUS_MARGIN), maxRadius (plate pixels).
 *
 * Far and near fields are separate half-resolution layers with normalized weights: the sharp
 * subject never leaks into the blurred background, and a near object (an over-the-shoulder
 * foreground) spreads softly over whatever is behind it.
 */
export function createDepthOfField(W, H) {
  const w2 = (W + 1) >> 1;
  const h2 = (H + 1) >> 1;
  const n2 = w2 * h2;
  const far0 = new Float32Array(n2 * 4);
  const farLevels = [new Float32Array(n2 * 4), new Float32Array(n2 * 4), new Float32Array(n2 * 4)];
  const near0 = new Float32Array(n2 * 4);
  const near1 = new Float32Array(n2 * 4);
  const tmp = new Float32Array(n2 * 4);
  const coc = new Float32Array(256);
  const present = new Uint8Array(256);
  const sample = [0, 0, 0, 0];

  const blur2 = (src, dst, r) => {
    boxBlurPass(src, tmp, w2, h2, r, true);
    boxBlurPass(tmp, dst, w2, h2, r, false);
    boxBlurPass(dst, tmp, w2, h2, r, true);
    boxBlurPass(tmp, dst, w2, h2, r, false);
  };

  // Bilinear sample of a half-resolution layer at full-resolution pixel (x, y).
  const tap = (layer, x, y) => {
    let u = x / 2 - 0.25;
    let v = y / 2 - 0.25;
    u = u < 0 ? 0 : u > w2 - 1 ? w2 - 1 : u;
    v = v < 0 ? 0 : v > h2 - 1 ? h2 - 1 : v;
    const x0 = u | 0;
    const y0 = v | 0;
    const x1 = x0 + 1 < w2 ? x0 + 1 : x0;
    const y1 = y0 + 1 < h2 ? y0 + 1 : y0;
    const fx = u - x0;
    const fy = v - y0;
    const a = (y0 * w2 + x0) * 4, b = (y0 * w2 + x1) * 4, c = (y1 * w2 + x0) * 4, d = (y1 * w2 + x1) * 4;
    for (let ch = 0; ch < 4; ch++) {
      const top = layer[a + ch] + (layer[b + ch] - layer[a + ch]) * fx;
      const bot = layer[c + ch] + (layer[d + ch] - layer[c + ch]) * fx;
      sample[ch] = top + (bot - top) * fy;
    }
  };

  const apply = (px, focus, fov, opts = {}) => {
    const strength = Number(opts.strength ?? 1);
    const span = typeof focus === "number" ? { near: focus, far: focus } : focus || {};
    const margin = Math.max(0, Number(opts.margin ?? FOCUS_MARGIN));
    const nearD = Math.max(DEPTH_NEAR, Number(span.near) - margin);
    const farD = Math.max(nearD, Number(span.far) + margin);
    if (!(strength > 0) || !(nearD > 0) || !Number.isFinite(farD)) return 0;
    const K = cocScale(H, fov || 1.9, opts.aperture || 2.8, strength);
    const invNear = 1 / nearD;
    const invFar = 1 / farD;
    const maxR = clamp(Number(opts.maxRadius) || H * 0.03, 2, 40);
    present.fill(0);
    for (let i = 3; i < px.length; i += 4) present[px[i]] = 1;
    let maxFar = 0;
    let maxNear = 0;
    let codes = 0;
    for (let code = 0; code < 256; code++) {
      // Positive = behind the focus span, negative = in front of it, 0 = inside (sharp).
      const inv = decodeInverseDepth(code);
      // The foreground is capped lower: a soft shoulder frames the subject, a smeared one hides it.
      const c = inv < invFar ? Math.min(maxR, K * (invFar - inv)) : inv > invNear ? -Math.min(maxR * 0.6, K * (inv - invNear)) : 0;
      coc[code] = c;
      if (!present[code]) continue;
      codes++;
      if (c > maxFar) maxFar = c;
      if (-c > maxNear) maxNear = -c;
    }
    // One flat alpha value means the frame has no depth channel (a still, or a plate from before
    // depth plates): leave it alone.
    if (codes < 2 || (maxFar < 0.6 && maxNear < 0.6)) return 0;

    // 1. Half-resolution far / near layers, colour premultiplied by how far out of focus it is.
    far0.fill(0);
    near0.fill(0);
    for (let y = 0; y < H; y++) {
      const row2 = (y >> 1) * w2;
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const c = coc[px[i + 3]];
        const o = (row2 + (x >> 1)) * 4;
        if (c > 0.3) {
          const wgt = smoothstep(0.3, 1.1, c);
          far0[o] += px[i] * wgt;
          far0[o + 1] += px[i + 1] * wgt;
          far0[o + 2] += px[i + 2] * wgt;
          far0[o + 3] += wgt;
        } else if (c < -0.3) {
          const wgt = smoothstep(0.3, 1.1, -c) * 0.25;
          near0[o] += px[i] * wgt;
          near0[o + 1] += px[i + 1] * wgt;
          near0[o + 2] += px[i + 2] * wgt;
          near0[o + 3] += wgt;
        }
      }
    }

    // 2. Far field: up to three cumulative blur levels; each pixel blends the two levels around
    //    its own radius. A disc of radius R has the variance of a gaussian with sigma R / 2,
    //    which is R / 4 at half resolution.
    const levelRadius = [];
    const levels = [];
    if (maxFar >= 0.6) {
      let prev = far0;
      let variance = 0;
      for (let kLevel = 1; kLevel <= 3; kLevel++) {
        const target = ((maxFar * kLevel) / 3 / 4) ** 2;
        const r = radiusForVariance(target - variance);
        if (r <= 0) continue;
        const dst = farLevels[levels.length];
        blur2(prev, dst, r);
        variance += triVariance(r);
        levels.push(dst);
        levelRadius.push(4 * Math.sqrt(variance));
        prev = dst;
      }
    }
    // 3. Near field: one level sized to the largest near radius.
    let nearOn = false;
    if (maxNear >= 0.6) {
      const r = Math.max(1, radiusForVariance((maxNear / 4) ** 2));
      blur2(near0, near1, r);
      nearOn = true;
    }

    // 4. Composite at full resolution.
    const nLevels = levels.length;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const c = coc[px[i + 3]];
        let r = px[i], g = px[i + 1], b = px[i + 2];
        if (c > 0.3 && nLevels > 0) {
          let lo = -1;
          while (lo + 1 < nLevels && levelRadius[lo + 1] < c) lo++;
          const hi = lo + 1 < nLevels ? lo + 1 : lo;
          let r0 = r, g0 = g, b0 = b, rad0 = 0;
          if (lo >= 0) {
            tap(levels[lo], x, y);
            if (sample[3] > 1e-3) {
              r0 = sample[0] / sample[3];
              g0 = sample[1] / sample[3];
              b0 = sample[2] / sample[3];
            }
            rad0 = levelRadius[lo];
          }
          let r1 = r0, g1 = g0, b1 = b0;
          if (hi !== lo) {
            tap(levels[hi], x, y);
            if (sample[3] > 1e-3) {
              r1 = sample[0] / sample[3];
              g1 = sample[1] / sample[3];
              b1 = sample[2] / sample[3];
            }
          }
          const t = hi !== lo ? clamp((c - rad0) / Math.max(1e-3, levelRadius[hi] - rad0), 0, 1) : 1;
          r = r0 + (r1 - r0) * t;
          g = g0 + (g1 - g0) * t;
          b = b0 + (b1 - b0) * t;
        }
        if (nearOn) {
          tap(near1, x, y);
          const a = sample[3] >= 1 ? 1 : sample[3];
          if (a > 0.004) {
            const inv = 1 - a;
            r = r * inv + sample[0];
            g = g * inv + sample[1];
            b = b * inv + sample[2];
          }
        }
        px[i] = r < 0 ? 0 : r > 255 ? 255 : r;
        px[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
        px[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      }
    }
    return Math.max(maxFar, maxNear);
  };

  return { apply };
}

// ---------------------------------------------------------------------------------------
// Bloom
// ---------------------------------------------------------------------------------------

/**
 * Bloom for W x H RGBA frames, the glow of studio lights on glossy plastic.
 * apply(px, amount) screens a blurred bright-pass back over px in place (alpha untouched) and
 * returns the share of the frame that was bright.
 * - What glows is near-white light: lamps, windows, white cloth, speculars, a hazy horizon. The
 *   bright-pass weighs the darkest channel, so a saturated yellow wall or a blue sky, bright in
 *   only one or two channels, does not light up the whole frame.
 * - The glow is divided by how much of the frame is bright: a white room keeps its contrast
 *   and one lamp in a dark room still blooms.
 * - Two radii (a tight halo and a wide veil) at quarter resolution, a few milliseconds a frame.
 */
export function createBloom(W, H) {
  const w4 = Math.max(2, Math.round(W / 4));
  const h4 = Math.max(2, Math.round(H / 4));
  const n4 = w4 * h4;
  const acc = new Float32Array(n4 * 4);
  const tight = new Float32Array(n4 * 4);
  const wide = new Float32Array(n4 * 4);
  const tmp = new Float32Array(n4 * 4);
  const xMap = new Int32Array(W);
  const yMap = new Int32Array(H);
  for (let x = 0; x < W; x++) xMap[x] = Math.min(w4 - 1, Math.floor((x * w4) / W)) * 4;
  for (let y = 0; y < H; y++) yMap[y] = Math.min(h4 - 1, Math.floor((y * h4) / H)) * w4 * 4;
  // Bright-pass weight by whiteness-weighted brightness (0..255).
  const pass = new Float32Array(256);
  for (let i = 0; i < 256; i++) pass[i] = smoothstep(0.74, 0.97, i / 255);
  const rTight = Math.max(1, radiusForVariance((0.012 * w4 * 4) ** 2 / 16));
  const rWide = Math.max(rTight + 1, radiusForVariance((0.04 * w4 * 4) ** 2 / 16 - triVariance(rTight)));
  const blur = (src, dst, r) => {
    boxBlurPass(src, tmp, w4, h4, r, true);
    boxBlurPass(tmp, dst, w4, h4, r, false);
    boxBlurPass(dst, tmp, w4, h4, r, true);
    boxBlurPass(tmp, dst, w4, h4, r, false);
  };

  const apply = (px, amountIn = 1) => {
    const amt = Number(amountIn);
    if (!(amt > 0)) return 0;
    acc.fill(0);
    let bright = 0;
    for (let y = 0; y < H; y++) {
      const row = yMap[y];
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const r = px[i], g = px[i + 1], b = px[i + 2];
        const mn = r < g ? (r < b ? r : b) : g < b ? g : b;
        const m = pass[(0.55 * mn + 0.45 * (0.2126 * r + 0.7152 * g + 0.0722 * b)) | 0];
        if (m <= 0) continue;
        const o = row + xMap[x];
        acc[o] += r * m;
        acc[o + 1] += g * m;
        acc[o + 2] += b * m;
        bright += m;
      }
    }
    if (bright <= 0) return 0;
    const share = bright / (W * H);
    blur(acc, tight, rTight);
    blur(tight, wide, rWide);
    // One layer to sample: 0..1 glow per channel, already scaled by opacity and normalization.
    const cell = (W / w4) * (H / h4);
    const gain = (0.24 * Math.min(amt, 2)) / (1 + 6 * share) / (255 * cell);
    for (let i = 0; i < acc.length; i++) acc[i] = (0.55 * tight[i] + 0.45 * wide[i]) * gain;
    for (let y = 0; y < H; y++) {
      let v = ((y + 0.5) * h4) / H - 0.5;
      v = v < 0 ? 0 : v > h4 - 1 ? h4 - 1 : v;
      const y0 = v | 0;
      const y1 = y0 + 1 < h4 ? y0 + 1 : y0;
      const fy = v - y0;
      for (let x = 0; x < W; x++) {
        let u = ((x + 0.5) * w4) / W - 0.5;
        u = u < 0 ? 0 : u > w4 - 1 ? w4 - 1 : u;
        const x0 = u | 0;
        const x1 = x0 + 1 < w4 ? x0 + 1 : x0;
        const fx = u - x0;
        const a = (y0 * w4 + x0) * 4, b = (y0 * w4 + x1) * 4, c = (y1 * w4 + x0) * 4, d = (y1 * w4 + x1) * 4;
        const i = (y * W + x) * 4;
        for (let ch = 0; ch < 3; ch++) {
          const top = acc[a + ch] + (acc[b + ch] - acc[a + ch]) * fx;
          const bot = acc[c + ch] + (acc[d + ch] - acc[c + ch]) * fx;
          const glow = top + (bot - top) * fy;
          if (glow > 0.002) {
            const p = px[i + ch];
            px[i + ch] = p + (255 - p) * (glow > 1 ? 1 : glow) + 0.5;
          }
        }
      }
    }
    return share;
  };

  return { apply };
}

// ---------------------------------------------------------------------------------------
// Still frames (legacy showcase path)
// ---------------------------------------------------------------------------------------

/** Separable [1 2 1] / 4 tent filter of RGBA src into dst (sigma ~0.7 px), using tmp as scratch. */
function tentBlurInto(src, dst, tmp, W, H) {
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const l = (row + Math.max(0, x - 1)) * 4, c = (row + x) * 4, r = (row + Math.min(W - 1, x + 1)) * 4;
      for (let ch = 0; ch < 4; ch++) tmp[c + ch] = Math.round((src[l + ch] + 2 * src[c + ch] + src[r + ch]) / 4);
    }
  }
  for (let y = 0; y < H; y++) {
    const u = Math.max(0, y - 1) * W, m = y * W, d = Math.min(H - 1, y + 1) * W;
    for (let x = 0; x < W; x++) {
      const o = (m + x) * 4, a = (u + x) * 4, b = (d + x) * 4;
      for (let ch = 0; ch < 4; ch++) dst[o + ch] = Math.round((tmp[a + ch] + 2 * tmp[o + ch] + tmp[b + ch]) / 4);
    }
  }
  return dst;
}

/**
 * Apply a render style to a finished RGBA still (legacy showcase frames). "clear" returns the
 * buffer itself and "fuzzy" a tent-filtered copy; "cinematic" grades a copy with the cinema look
 * (stills have no depth plate, so there is no depth of field). Episode videos get the full
 * finish in the edit stage and the encoder.
 */
export function applyRenderStyle(buf, w, h, style = "clear") {
  const st = normalizeRenderStyle(style);
  if (st === "fuzzy") return tentBlurInto(buf, new Uint8Array(buf.length), new Uint8Array(buf.length), w, h);
  if (st !== "cinematic") return buf;
  const f = filmLookTransform("cinema", 1);
  const out = new Uint8Array(buf.length);
  for (let i = 0; i < buf.length; i += 4) {
    const [r, g, b] = f(buf[i] / 255, buf[i + 1] / 255, buf[i + 2] / 255);
    out[i] = Math.round(r * 255);
    out[i + 1] = Math.round(g * 255);
    out[i + 2] = Math.round(b * 255);
    out[i + 3] = buf[i + 3];
  }
  return out;
}
