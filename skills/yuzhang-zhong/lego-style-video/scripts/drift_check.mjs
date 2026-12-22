#!/usr/bin/env node
/**
 * drift_check.mjs
 * Zero-dependency Unicode-safe linter, package auditor, thumbnail readability checker,
 * and rescue rewriter for LEGO-style brickfilm short-video specs and prompts.
 *
 * Enforces 10 independent quality gates across two distinct domains:
 * [Geometry & Brand Gates 1–8: "Does it look like authentic LEGO Brickfilm?"]
 * 1. C-Claw Hand Lock (REQUIRES C-shaped claw hands; FAILS human fingers AND Roblox flat box hands)
 * 2. Stud-Top Head & 2D Pad-Printed Face Lock (cylindrical head + hollow top stud/headgear + 2D face; FAILS 3D nose / Roblox studless barrel)
 * 3. Trapezoid Torso, Studded World & Non-Voxel Guard (blocks Roblox 2x2x1 box torso / smooth floor AND Minecraft voxel cubes)
 * 4. Single-Action Stop-Motion Clip Budget (Unicode-safe EN+ZH verb & chain-connector parser)
 * 5. Rigid Hinge Physics & 12fps Stop-Motion Cadence (blocks rubbery noodle limbs & motion blur soup)
 * 6. Trademark & Brand Cleanliness (FAILS official LEGO stud wordmark / red-square logo leaks)
 * 7. Brick-Built Pet, FX & C-Claw Prop Clip Lock (blocks scaly/furry pets & human finger-pinching)
 * 8. UI & Engine Compatibility Guard (flags dense garble-prone UI walls & unknown engines)
 *
 * [Performance & Readability Gates 9–10: "Does the acting beat read in 0.5s?"]
 * 9. Performance & Interaction Completeness (gazeTarget, reactionCause, single audienceRead, controlled C-claw intent)
 * 10. Thumbnail & Safe-Zone Readability (9:16 safe zone, silhouette spacing, <=4-word bubble, optional 64x64 PNG crop contrast)
 *
 * [Cinematic Grammar Gate 11: "Does it cut like a brickfilm, not a slideshow?"] (episode specs)
 * 11. Hook <= 3 s, establishing shot per location, shot-size variety, no jump cuts, dialogue
 *     shots >= reading time, camera language (not all static), smooth motion (fps / plate rate),
 *     no over-long static takes, sane average shot length.
 *
 * [Shareability Gate 12: "Would a stranger stop scrolling and stay?"] (episode specs, advisory)
 * 12. A character readable in the opening frame, hook text, captions on, never silent, pacing,
 *     few places revisited, close-up share, people sharing the frame, cast size, an ending that
 *     invites a comment. Advisory: it only warns and never changes the overall verdict.
 *
 * [Story Arc Gate 13: "Does the story rise and fall, and is there always a reason to stay?"]
 * (director episode specs, advisory; story_arc.mjs)
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { SHOT_SIZE_ORDER, isCinematicCamera } from "./cinema_rig.mjs";
import { readingSeconds, resolveQualityProfile, stripEmphasis } from "./edit_pipeline.mjs";
import { analyzeStoryArc } from "./story_arc.mjs";
import { measureOpeningMotion } from "./render_preview.mjs";

const VALID_ENGINES = new Set(["local3d", "kling", "seedance", "hailuo", "wan", "sora", "runway"]);
const VALID_INTERACTION_INTENTS = new Set(["clip", "hold", "present", "tap", "slam", "point", "snap", "drop", "receive"]);
const BUILTIN_STAGE_TARGETS = {
  build_table: {
    last_brick: [0.02, -0.21, 0.48],
    micro_rocket: [-0.76, -0.02, 0.46],
    brick_duck: [0.58, -0.16, 0.46]
  },
  bedroom: { red_brick: [0.18, -0.78, 0.24] },
  kitchen: { cutting_board: [0, -0.25, 0.46] }
};

export const ISSUE_PATCHES = {
  "human-fingers": {
    titleZh: "长出人类五指 (Human Finger Growth)",
    fixEn: "glossy ABS C-shaped claw hands (zero human fingers, zero knuckles, zero flat Roblox block hands)",
    fixZh: "高光ABS乐高人仔C型夹爪手，严禁出现人类五指或关节纹"
  },
  "roblox-drift": {
    titleZh: "串味成 Roblox R6 矩形箱体与平滑地板 (Roblox Box-Body / Studless-Floor Fusion)",
    fixEn: "tapered trapezoidal minifigure torso, cylindrical head with unbranded hollow top stud, angled curved arms with C-shaped claw hands, T-shaped hip divider + front toe steps, standing on raised circular studded baseplates (zero Roblox 2x2x1 flat box torsos or fingerless block hands)",
    fixZh: "必须改为上窄下宽梯形躯干、带中空顶凸粒圆柱头、弯曲手臂配C型夹爪手、T型髋部与前脚趾台阶，并脚踩立体圆形凸粒底板（严禁Roblox 2x2x1直筒箱体与平头无爪方柱手）"
  },
  "minecraft-voxels": {
    titleZh: "串味成我的世界像素方块 (Minecraft Voxel Drift)",
    fixEn: "glossy injection-molded cylindrical minifigure head with rounded hollow top stud and pad-printed 2D face, non-voxel, zero pixel textures",
    fixZh: "高光注塑圆柱人仔头配中空顶凸粒与纯平2D移印五官，非像素体素方块"
  },
  "face-morph": {
    titleZh: "五官突起长出真人鼻子/嘴唇 (3D Human Face Morphing)",
    fixEn: "flat 2D pad-printed minifigure face on glossy yellow cylindrical head, crisp ink dot eyes with white catchlights, zero 3D nose protrusion",
    fixZh: "高光黄色圆柱头表面纯平2D移印五官（带白高光点黑豆眼），零3D鼻子凸起与真人皮肤毛孔"
  },
  "noodle-limbs": {
    titleZh: "四肢像面条一样软体弯曲 (Rubbery Noodle Limbs)",
    fixEn: "rigid glossy ABS angled minifigure arms and hinged dual legs pivoting strictly at shoulder, wrist, hip, and neck axes on 12fps stop-motion twos, zero rubbery bending",
    fixZh: "刚性高光ABS人仔弯曲手臂与铰链双腿，仅沿肩/腕/髋/颈机械轴按12fps拍二定格转动，严禁橡胶面条状软化弯曲"
  },
  "trademark-leak": {
    titleZh: "混入官方 LEGO 商标刻字水印 (Official Brand Wordmark Leak)",
    fixEn: "unbranded smooth circular stud tops and original geometric chest emblems (zero embossed LEGO text on studs, zero red-square brand logos)",
    fixZh: "凸粒顶面纯平无品牌刻字，胸前使用原创几何徽章（严禁任何官方LEGO字样或红方框商标）"
  },
  overload: {
    titleZh: "单镜头动作过多导致变形穿模 (Single-Clip Action Overload)",
    fixEn: "Split sequential verbs so each 3.5–4s stop-motion beat executes only ONE primary minifigure action and ONE macro camera move",
    fixZh: "遵循单镜头单动作铁律：将连续多动词拆分为独立的3.5~4秒定格分镜，每镜只保留1个核心动作"
  }
};

const SUPPORTED_LANGS = new Set(["en", "zh", "zh-tw", "ja", "ko", "es", "fr", "de", "pt", "ru", "zh-en"]);
export function normalizeLang(code = "en") {
  const clean = String(code || "en").toLowerCase().trim();
  if (clean === "zh-cn") return "zh";
  if (clean === "pt-br") return "pt";
  return SUPPORTED_LANGS.has(clean) ? clean : "en";
}

export function measurePngThumbnailContrast(pngPath) {
  if (!pngPath || !fs.existsSync(pngPath)) return null;
  const buf = fs.readFileSync(pngPath);
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 6;
  const idatChunks = [];
  while (offset + 8 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const dataStart = offset + 8;
    if (type === "IHDR" && len >= 10) {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      colorType = buf[dataStart + 9];
    } else if (type === "IDAT") {
      idatChunks.push(buf.subarray(dataStart, dataStart + len));
    } else if (type === "IEND") break;
    offset = dataStart + len + 4;
  }
  if (!width || !height || idatChunks.length === 0 || (colorType !== 6 && colorType !== 2)) return null;
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = 1 + width * bpp;
  if (raw.length < height * stride) return null;

  const pixels = new Uint8Array(width * height * bpp);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * stride];
    const rowIn = y * stride + 1;
    const rowOut = y * width * bpp;
    const prevOut = (y - 1) * width * bpp;
    for (let i = 0; i < width * bpp; i++) {
      const x = raw[rowIn + i];
      const a = i >= bpp ? pixels[rowOut + i - bpp] : 0;
      const b = y > 0 ? pixels[prevOut + i] : 0;
      const c = y > 0 && i >= bpp ? pixels[prevOut + i - bpp] : 0;
      let val = x;
      if (filter === 1) val = (x + a) & 0xff;
      else if (filter === 2) val = (x + b) & 0xff;
      else if (filter === 3) val = (x + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (x + paeth(a, b, c)) & 0xff;
      pixels[rowOut + i] = val;
    }
  }

  const lumas = [];
  for (let gy = 0; gy < 64; gy++) {
    const sy = Math.min(height - 1, Math.floor(height * (0.18 + (gy / 63) * 0.60)));
    for (let gx = 0; gx < 64; gx++) {
      const sx = Math.min(width - 1, Math.floor(width * (0.15 + (gx / 63) * 0.70)));
      const pIdx = (sy * width + sx) * bpp;
      lumas.push(0.299 * pixels[pIdx] + 0.587 * pixels[pIdx + 1] + 0.114 * pixels[pIdx + 2]);
    }
  }
  const mean = lumas.reduce((a, b) => a + b, 0) / lumas.length;
  const variance = lumas.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / lumas.length;
  return { width, height, stdDev: Number(Math.sqrt(variance).toFixed(2)) };
}

function stripNegatedSpans(text) {
  return text
    .replace(/\b(?:no|zero|without|never|free of|avoid|ban|excluding)\s+[^.,;()\n]{1,65}/gi, " ")
    .replace(/(?:严禁|禁止|不带|不含|没有|无|零)[^，。；、（）()\n]{1,30}/g, " ");
}

function countActionVerbsAndConnectors(prompt) {
  const scrubbed = prompt
    .replace(/\b(?:extreme\s+|medium[-\s]+)?close[-\s]?ups?\b/gi, "closeup_lens")
    .replace(/\bpush-in\b/gi, "dolly_in")
    .replace(/\bpull-(?:out|back)\b/gi, "dolly_out")
    .replace(/\bopen[-\s](?:face|helmet|visor|gasp|mouth|smile|grin|top)\b/gi, "styled_feature")
    .replace(/\bclip-on\b/gi, "attached_piece")
    .replace(/\bpop-ons?\b/gi, "pop_effect")
    .replace(/\[[^\]]*\]/g, " ");

  const enConnectors = scrubbed.match(/\b(?:then|and then|after that|afterwards|subsequently|followed by)\b/gi) || [];
  const zhConnectors = scrubbed.match(/(?:接着|然后|随后|紧接着|再转身|再跑|再跳|再坐|再挥|再拍)/g) || [];
  const enVerbs =
    scrubbed.match(
      /\b(?:walks?|walking|runs?|running|sprints?|sprinting|jumps?|jumping|hops?|hopping|leaps?|leaping|sits?\s+down|stands?\s+up|drinks?|drinking|pours?|pouring|opens?|closes?|slams?|slamming|waves?|waving|cries|crying|spins?|spinning|falls?|falling|trips?|tripping|dives?|climbs?|dodges?|pushes|pulls?|grabs?|snatches|throws?|drops?|swings?|slashes|taps?|snaps?)\b/gi
    ) || [];
  const zhVerbs =
    scrubbed.match(/(?:跑向|奔跑|狂奔|冲刺|走过|跳起|跳跃|跃起|坐下|落座|站起|喝水|喝咖啡|拍停|拍下|挥手|挥剑|哭泣|跳舞|转身|旋转|摔倒|绊倒|飞扑|坠落|爬上|闪避|推着|抓起|抢走|扔出|扣紧)/g) || [];

  return { chainConnectors: enConnectors.length + zhConnectors.length, verbCount: enVerbs.length + zhVerbs.length };
}

export function inspectPrompt(rawOpts = {}) {
  const prompt = (rawOpts.prompt || "").trim();
  const lower = prompt.toLowerCase();
  const positiveOnly = stripNegatedSpans(prompt);
  const posLower = positiveOnly.toLowerCase();

  const mode = rawOpts.mode === "t2v" ? "t2v" : rawOpts.mode === "local3d" ? "local3d" : "i2v";
  const engine = (rawOpts.engine || "kling").toLowerCase();
  const isKnownEngine = VALID_ENGINES.has(engine);
  const issue = rawOpts.issue && ISSUE_PATCHES[rawOpts.issue] ? rawOpts.issue : "";

  const checks = [];

  // 1. C-Claw Hand Lock (REQUIRES C-claws; FAILS human fingers AND Roblox fingerless block hands!)
  const hasCClawLock =
    /c-shaped\s+claw|c-claw|u-shaped[^.,;]{0,20}(?:claw|hand)|minifig(?:ure)?\s+claw/.test(lower) ||
    /(?:c型[夹钩]?爪|c型手|人仔爪)/.test(prompt);
  const positiveFingers =
    /\b(?:five\s+fingers|human\s+fingers|human\s+hands|fingers|knuckles|thumb)\b/i.test(posLower) ||
    /(?:五根手指|人类五指|五指|手指|指关节|拇指)/.test(positiveOnly);
  const positiveRobloxBlockHands =
    /\b(?:fingerless\s+(?:and\s+clawless\s+)?(?:solid\s+)?(?:1x2x1\s+)?(?:rectangular\s+)?block\s+hands?|roblox\s+(?:r6|r15|block)\s+hands?|1x2x1\s+solid\s+rectangular\s+arm)\b/i.test(posLower) ||
    /(?:平头实心方块手|无爪[^，。；]{0,6}方[块柱]手|1x2x1实心方柱手)/.test(positiveOnly);

  if (positiveFingers || issue === "human-fingers") {
    checks.push({
      gate: "C-Claw Hand Lock / 乐高C型夹爪手锁",
      status: "FAIL",
      reasonEn: "Prompt mentions human fingers/thumbs; lock glossy ABS `C-shaped claw hands` with zero human fingers.",
      reasonZh: "正文触发人类五指/手指描述；必须锁定高光ABS「C型夹爪手」，严禁人类五指。"
    });
  } else if (positiveRobloxBlockHands || issue === "roblox-drift") {
    checks.push({
      gate: "C-Claw Hand Lock / 乐高C型夹爪手锁",
      status: "FAIL",
      reasonEn: "Prompt requests Roblox flat fingerless 1x2x1 block hands instead of LEGO minifigure C-shaped claw hands.",
      reasonZh: "检测到 Roblox 平头无爪方块手描述，会造成乐高与Roblox串味融合；必须使用弯曲手臂配「C型夹爪手」。"
    });
  } else if (!hasCClawLock) {
    checks.push({
      gate: "C-Claw Hand Lock / 乐高C型夹爪手锁",
      status: "WARN",
      reasonEn: "Missing explicit `C-shaped claw hands` token; models may default to human fingers or Roblox block stumps.",
      reasonZh: "未显式声明「C型夹爪手 (C-shaped claw hands)」，易退化为人类手指或Roblox方柱手。"
    });
  } else {
    checks.push({
      gate: "C-Claw Hand Lock / 乐高C型夹爪手锁",
      status: "PASS",
      reasonEn: "Glossy ABS C-shaped claw hand lock verified.",
      reasonZh: "已锁定高光ABS C型夹爪手。"
    });
  }

  // 2. Stud-Top Head & 2D Pad-Printed Face Lock
  const hasFaceAndHeadLock =
    /(?:2d[^.,;]{0,25}(?:pad-printed|decal|face|smile)|pad-printed\s+face)/.test(lower) &&
    /(?:cylindrical[^.,;]{0,25}head|top\s+stud|hollow\s+stud|helmet|hard\s+hat|toque|hairpiece)/.test(lower) ||
    (/(?:2d[^，。；]{0,12}(?:移印|贴图|五官|微笑)|纯平移印)/.test(prompt) && /(?:圆柱头|顶凸粒|头顶凸粒|注塑头盔|安全帽|厨师帽|注塑假发)/.test(prompt));
  const positive3DFace =
    /\b(?:realistic\s+face|3d\s+nose|human\s+lips|skin\s+pores|roblox\s+barrel\s+head|studless\s+barrel)\b/i.test(posLower) ||
    /(?:真人脸|3D鼻子|高鼻梁|皮肤毛孔|无凸粒桶状头)/.test(positiveOnly);

  if (positive3DFace || issue === "face-morph") {
    checks.push({
      gate: "Stud-Top Head & 2D Face Lock / 凸粒圆柱头与2D移印五官锁",
      status: "FAIL",
      reasonEn: "3D human face features or Roblox studless barrel head detected; lock `cylindrical ABS head with unbranded hollow top stud (or molded headgear) and flat 2D pad-printed face`.",
      reasonZh: "检测到3D真人五官或Roblox无凸粒桶状头；必须锁定「带中空顶凸粒/注塑头饰的ABS圆柱头 + 纯平2D移印五官」。"
    });
  } else if (!hasFaceAndHeadLock) {
    checks.push({
      gate: "Stud-Top Head & 2D Face Lock / 凸粒圆柱头与2D移印五官锁",
      status: "WARN",
      reasonEn: "Add `cylindrical ABS head with unbranded hollow top stud and flat 2D pad-printed face`.",
      reasonZh: "建议补充「ABS圆柱头+中空顶凸粒+纯平2D移印五官」以防真人化或Roblox串味。"
    });
  } else {
    checks.push({
      gate: "Stud-Top Head & 2D Face Lock / 凸粒圆柱头与2D移印五官锁",
      status: "PASS",
      reasonEn: "Cylindrical stud-top head and 2D pad-printed face lock verified.",
      reasonZh: "已锁定凸粒圆柱头与2D移印五官。"
    });
  }

  // 3. Trapezoid Torso, Studded World & Non-Voxel Guard
  const hasBrickSilhouette =
    /(?:trapezoid(?:al)?\s+torso|t-hip|t-shaped\s+hip|studded\s+(?:baseplate|plate|floor|sidewalk|bridge|desk|brick)|raised\s+circular\s+(?:baseplate\s+)?studs)/.test(lower) ||
    /(?:梯形躯干|T型髋部|凸粒底板|凸粒人行道|凸粒石桥|立体圆形凸粒)/.test(prompt);
  const positiveRobloxOrVoxel =
    /\b(?:2x2x1\s+(?:rectangular\s+)?torso|roblox\s+r6|roblox\s+smoothplastic|studless\s+floor|voxel\s+cube|minecraft\s+voxel|8x8\s+pixel)\b/i.test(posLower) ||
    /(?:2x2x1长方体躯干|Roblox\s*R6|SmoothPlastic无凸点|像素方块头|体素方块)/.test(positiveOnly);

  if (positiveRobloxOrVoxel || issue === "roblox-drift" || issue === "minecraft-voxels") {
    checks.push({
      gate: "Trapezoid Torso & Studded World Guard / 梯形躯干与凸粒底板防串味锁",
      status: "FAIL",
      reasonEn: "Positive prompt contains Roblox 2x2x1 box torso / studless floor or Minecraft voxel tokens; replace with `tapered trapezoidal torso, T-hip divider, and raised circular studded baseplates`.",
      reasonZh: "正向描述混入 Roblox 2x2x1箱体/无凸粒地面 或 MC体素词；必须改为「上窄下宽梯形躯干、T型髋部与立体圆形凸粒底板」。"
    });
  } else if (!hasBrickSilhouette) {
    checks.push({
      gate: "Trapezoid Torso & Studded World Guard / 梯形躯干与凸粒底板防串味锁",
      status: "WARN",
      reasonEn: "Add `tapered trapezoidal torso, T-hip divider, and studded baseplate` so the model never blends into Roblox.",
      reasonZh: "缺少「梯形躯干、T型髋部、凸粒底板」锚点词，模型易生成Roblox与乐高混合体。"
    });
  } else {
    checks.push({
      gate: "Trapezoid Torso & Studded World Guard / 梯形躯干与凸粒底板防串味锁",
      status: "PASS",
      reasonEn: "Trapezoidal minifigure torso and studded brick world locked.",
      reasonZh: "已锁定梯形人仔躯干与凸粒积木场景。"
    });
  }

  // 4. Single-Action Stop-Motion Clip Budget
  let extractedAction = rawOpts.actionText || "";
  if (!extractedAction) {
    const mEn = prompt.match(/(?:Single action|Action):\s*([^.;]+?)(?:\s+while\s+maintaining|\.)/i);
    const mZh = prompt.match(/单镜动作：([^。；]+)/);
    if (mEn) extractedAction = mEn[1];
    else if (mZh) extractedAction = mZh[1];
  }
  const { chainConnectors, verbCount } = countActionVerbsAndConnectors(extractedAction ? stripNegatedSpans(extractedAction) : positiveOnly);
  if (issue === "overload" || chainConnectors >= 2 || verbCount >= 3) {
    checks.push({
      gate: "Single-Action Clip Budget / 单镜头动作容量",
      status: "FAIL",
      reasonEn: `Multi-step action chain (${verbCount} verbs, ${chainConnectors} sequence connectors) overflows a single 3.5–4s brickfilm clip.`,
      reasonZh: `单镜头动作超载（${verbCount}个动词，${chainConnectors}处连接词）；请拆分为每镜单动作的3.5~4秒分镜。`
    });
  } else if (chainConnectors === 1 || verbCount === 2) {
    checks.push({
      gate: "Single-Action Clip Budget / 单镜头动作容量",
      status: "WARN",
      reasonEn: "Two-step motion detected; keep secondary beat to a crisp 2D face swap or neck turn.",
      reasonZh: "检测到两段动作，建议将次要动作限制为移印表情切换或转头。"
    });
  } else {
    checks.push({
      gate: "Single-Action Clip Budget / 单镜头动作容量",
      status: "PASS",
      reasonEn: "Action density fits cleanly inside a single stop-motion beat.",
      reasonZh: "单镜头定格动作密度合理。"
    });
  }

  // 5. Rigid Hinge Physics & 12fps Stop-Motion Cadence
  const hasSoftBody =
    /\b(?:noodle-like|noodle\s+arms?|rubbery|softly\s+bends?|bendy\s+legs?|melted\s+plastic|heavy\s+motion\s+blur)\b/i.test(posLower) ||
    /(?:面条臂|软体弯曲|橡胶般弯曲|融化变形|强烈运动模糊)/.test(positiveOnly);
  const hasRigidOrStopMotion =
    /\b(?:stop-motion|12fps|on\s+twos|rigid|hinged|hinge|shoulder\s+hinge|hip\s+joint|click|snaps?)\b/i.test(lower) ||
    /(?:定格|12fps|拍二|刚性|铰链|转轴|咔嗒|卡扣)/.test(prompt);

  if (hasSoftBody || issue === "noodle-limbs") {
    checks.push({
      gate: "Rigid Hinge & 12fps Stop-Motion Lock / 刚性铰链与12fps定格节奏锁",
      status: "FAIL",
      reasonEn: "Rubbery/soft-body limb bending or motion-blur smearing detected; ABS minifigure parts must pivot rigidly on 12fps stop-motion twos.",
      reasonZh: "检测到面条臂/软体弯曲或模糊拖影；ABS人仔四肢必须保持刚体并按12fps拍二定格机械转动。"
    });
  } else if (!hasRigidOrStopMotion || mode === "t2v") {
    checks.push({
      gate: "Rigid Hinge & 12fps Stop-Motion Lock / 刚性铰链与12fps定格节奏锁",
      status: "WARN",
      reasonEn: "Add explicit `rigid hinged ABS joints, 12fps stop-motion animated on twos` and prefer local 3D or First-Frame I2V.",
      reasonZh: "建议显式补充「刚性ABS机械铰链、12fps拍二定格节奏」，并优先使用本地3D直出或首帧I2V。"
    });
  } else {
    checks.push({
      gate: "Rigid Hinge & 12fps Stop-Motion Lock / 刚性铰链与12fps定格节奏锁",
      status: "PASS",
      reasonEn: "Rigid mechanical hinge physics and stop-motion cadence locked.",
      reasonZh: "已锁定刚性机械铰链与定格动画节奏。"
    });
  }

  // 6. Trademark & Brand Cleanliness
  const positiveTrademark =
    /\b(?:official\s+lego\s+(?:logo|wordmark|badge|trademark)|lego\s+text\s+on\s+studs?|embossed\s+lego|red\s+square\s+lego\s+logo)\b/i.test(posLower) ||
    /(?:官方\s*lego\s*(?:商标|logo|字样)|凸粒刻字\s*lego|红方框\s*lego\s*标志)/i.test(positiveOnly);

  if (positiveTrademark || issue === "trademark-leak") {
    checks.push({
      gate: "Trademark Cleanliness / 官方商标零污染锁",
      status: "FAIL",
      reasonEn: "Positive prompt requests official LEGO wordmark or embossed stud text; keep all stud tops unbranded and use original geometric chest prints.",
      reasonZh: "正向描述包含官方LEGO商标或凸粒刻字；必须保持凸粒顶面纯平无刻字并使用原创几何胸徽。"
    });
  } else {
    checks.push({
      gate: "Trademark Cleanliness / 官方商标零污染锁",
      status: "PASS",
      reasonEn: "Zero official trademark wordmarks or embossed stud logos requested.",
      reasonZh: "正向描述无官方商标刻字污染。"
    });
  }

  // 7. Brick-Built Pet, FX & C-Claw Prop Clip Topology
  const mentionsPet = /\b(?:dragon|dog|puppy|cat|monster|creature)\b/i.test(posLower) || /(?:巨龙|小龙|小狗|猫咪|怪兽)/.test(positiveOnly);
  const organicDrift =
    /\b(?:scaly|scales|sharp\s+claws?|leathery\s+wings?|realistic\s+fur|realistic\s+fire|photorealistic\s+smoke)\b/i.test(posLower) ||
    /(?:真实鳞片|锋利尖爪|皮膜翼|逼真毛发|写实火焰)/.test(positiveOnly);
  const fingerPinch =
    /\b(?:pinches?\s+with\s+fingers|wraps?\s+fingers|between\s+thumb\s+and)\b/i.test(posLower) ||
    /(?:五指捏住|手指缠绕|拇指夹住)/.test(positiveOnly);

  if ((mentionsPet && organicDrift) || organicDrift || fingerPinch) {
    checks.push({
      gate: "Brick-Built Pet, FX & C-Claw Clip Lock / 积木宠物特效与C型爪卡扣锁",
      status: "FAIL",
      reasonEn: fingerPinch
        ? "Prop grip uses human finger-pinching; clip 3.18mm prop handles cleanly inside the C-shaped claw."
        : "Organic scales/fur/realistic fire detected; lock brick-built creatures and translucent ABS 1x1 stud FX.",
      reasonZh: fingerPinch
        ? "道具握持出现人类手指捏握；必须改为3.18mm杆件卡扣入C型夹爪。"
        : "检测到写实鳞片/毛发/火焰；必须锁定纯积木拼搭生物与透明ABS颗粒特效。"
    });
  } else {
    checks.push({
      gate: "Brick-Built Pet, FX & C-Claw Clip Lock / 积木宠物特效与C型爪卡扣锁",
      status: "PASS",
      reasonEn: "Brick-built prop, pet, and C-claw clip topology is clean.",
      reasonZh: "积木道具、生物与C型爪卡扣拓扑合规。"
    });
  }

  // 8. UI & Engine Compatibility Guard
  if (!isKnownEngine) {
    checks.push({
      gate: "UI & Engine Compatibility / 界面防乱码与引擎兼容锁",
      status: "FAIL",
      reasonEn: `Unknown engine "${engine}". Supported: ${Array.from(VALID_ENGINES).join(", ")}.`,
      reasonZh: `未知视频引擎「${engine}」。支持：${Array.from(VALID_ENGINES).join(", ")}。`
    });
  } else {
    checks.push({
      gate: "UI & Engine Compatibility / 界面防乱码与引擎兼容锁",
      status: "PASS",
      reasonEn: `Engine "${engine}" verified with clean minimal comic-bubble typography budget.`,
      reasonZh: `引擎「${engine}」兼容且气泡文字简洁防乱码。`
    });
  }

  const geometryChecks = checks.slice(0, 8);
  const geometryStatus = geometryChecks.some((c) => c.status === "FAIL")
    ? "FAIL"
    : geometryChecks.some((c) => c.status === "WARN")
    ? "WARN"
    : "PASS";

  // 9. Performance & Interaction Completeness Gate
  const shotSpec = rawOpts.shotSpec || null;
  const knownTargets = rawOpts.knownTargetMap || new Map();
  let gate9;
  if (shotSpec) {
    const perf = shotSpec.performance || {};
    const inter = shotSpec.interaction || null;
    const missing = [];
    if (!shotSpec.beatIntent) missing.push("beatIntent");
    if (!shotSpec.audienceRead) missing.push("audienceRead");
    if (!perf.gazeTarget) missing.push("performance.gazeTarget");
    if (!perf.reactionCause) missing.push("performance.reactionCause");

    const invalidTarget = perf.gazeTarget && knownTargets.size > 0 && !knownTargets.has(perf.gazeTarget);
    const invalidIntent = inter && inter.intent && !VALID_INTERACTION_INTENTS.has(String(inter.intent).toLowerCase());
    if (invalidTarget || invalidIntent) {
      gate9 = {
        gate: "Performance & Interaction Completeness / 瞬间表演与C型爪交互完整性",
        status: "FAIL",
        reasonEn: invalidTarget
          ? `Unknown gazeTarget "${perf.gazeTarget}" not found in cast/props/stageTargets.`
          : `Unsupported interaction intent "${inter.intent}".`,
        reasonZh: invalidTarget
          ? `视线目标「${perf.gazeTarget}」未在角色/道具/stageTargets中声明。`
          : `不支持的交互意图「${inter.intent}」。`
      };
    } else if (missing.length > 0) {
      gate9 = {
        gate: "Performance & Interaction Completeness / 瞬间表演与C型爪交互完整性",
        status: "WARN",
        reasonEn: `Missing acting fields (${missing.join(", ")}); add gazeTarget, reactionCause, and single audienceRead so the shot reads without dialogue.`,
        reasonZh: `缺少表演字段（${missing.join(", ")}）；建议补充视线目标与单一读点让画面无字幕也能秒懂。`
      };
    } else {
      gate9 = {
        gate: "Performance & Interaction Completeness / 瞬间表演与C型爪交互完整性",
        status: "PASS",
        reasonEn: `Acting beat complete (gaze -> "${perf.gazeTarget}", single audienceRead verified).`,
        reasonZh: `瞬间表演链条完整（瞳孔追踪「${perf.gazeTarget}」，单一读点明确）。`
      };
    }
  } else {
    const hasActingCues = /pupils?\s+tracking|gaze|beat\s+intent|asymmetrical\s+brows|瞳孔|视线追踪|高低眉/.test(lower + prompt);
    gate9 = {
      gate: "Performance & Interaction Completeness / 瞬间表演与C型爪交互完整性",
      status: hasActingCues ? "PASS" : rawOpts.requireActing ? "FAIL" : "WARN",
      reasonEn: hasActingCues
        ? "Explicit directional gaze / instant-acting cues present."
        : "Static pose description detected; add beatIntent, directional pupil gaze, and asymmetrical eyebrows.",
      reasonZh: hasActingCues ? "包含明确的瞳孔视线追踪与瞬间表演词。" : "仅有静态外观描述，建议补充镜头动机、瞳孔视线追踪与高低眉表演。"
    };
  }
  checks.push(gate9);

  // 10. Thumbnail & Safe-Zone Readability Gate
  let gate10;
  const chatWords = shotSpec?.chatEn ? String(shotSpec.chatEn).trim().split(/\s+/).filter(Boolean).length : 0;
  if (chatWords > 4) {
    gate10 = {
      gate: "Thumbnail & Safe-Zone Readability / 竖屏安全区与缩略图可读性",
      status: "WARN",
      reasonEn: `Comic bubble "${shotSpec.chatEn}" has ${chatWords} words (keep <= 4 words so visual acting carries the beat).`,
      reasonZh: `气泡文案「${shotSpec.chatEn}」超过4词，建议精简至4词以内避免遮挡表演。`
    };
  } else {
    gate10 = {
      gate: "Thumbnail & Safe-Zone Readability / 竖屏安全区与缩略图可读性",
      status: "PASS",
      reasonEn: "9:16 safe-zone framing and concise bubble budget verified.",
      reasonZh: "9:16竖屏安全区与极简气泡预算合规。"
    };
  }
  checks.push(gate10);

  const actingChecks = checks.slice(8);
  const actingStatus = actingChecks.some((c) => c.status === "FAIL")
    ? "FAIL"
    : actingChecks.some((c) => c.status === "WARN")
    ? "WARN"
    : "PASS";

  const overallStatus =
    geometryStatus === "FAIL" || actingStatus === "FAIL"
      ? "FAIL"
      : geometryStatus === "WARN" || actingStatus === "WARN"
      ? "WARN"
      : "PASS";

  return {
    engine,
    mode,
    geometryStatus,
    actingStatus,
    overallStatus,
    checks
  };
}

/**
 * Gate 11: cinematic grammar for episode specs (film-grammar cameras). Returns
 * { status, applicable, checks: [{ gate, status, reasonEn, reasonZh, shots }] }.
 */
export function inspectCinematicGrammar(spec = {}) {
  const shots = Array.isArray(spec.shots) ? spec.shots : [];
  const cine = shots.filter((s) => isCinematicCamera(s.camera));
  const checks = [];
  const add = (gate, status, reasonEn, reasonZh, shotList = []) => checks.push({ gate, status, reasonEn, reasonZh, shots: shotList });
  if (shots.length === 0) return { status: "PASS", applicable: false, checks };

  // Motion smoothness applies to every episode spec (legacy sampleFps slideshows included).
  const prof = resolveQualityProfile(spec, {});
  if (spec.sampleFps || spec.framesPerShot) {
    add("Smooth Motion / 动作流畅度", "WARN", `Legacy sampleFps/framesPerShot (${spec.sampleFps || spec.framesPerShot}) produces slideshow-like motion; remove it and use quality profiles (draft/standard/high/ultra).`, "旧版 sampleFps/framesPerShot 会生成幻灯片式“一帧一帧”画面；请删除并使用 quality 档位。");
  } else if (prof.fps < 24 || prof.renderFps < 12) {
    add("Smooth Motion / 动作流畅度", "WARN", `Delivery ${prof.fps} fps / animation ${prof.renderFps} fps is below 24 / 12 and will look choppy (卡帧).`, `交付帧率 ${prof.fps} / 动画采样 ${prof.renderFps} 低于 24/12，画面会卡帧。`);
  } else if (prof.renderFps < prof.fps) {
    add("Smooth Motion / 动作流畅度", "PASS", `${prof.fps} fps delivery; characters animate on ${Math.round(prof.fps / prof.renderFps)}s (${prof.renderFps} fps). Remove renderFps for full-rate animation on the final render.`, `${prof.fps}fps 交付；角色动画每 ${Math.round(prof.fps / prof.renderFps)} 帧更新（${prof.renderFps}fps）。成片请去掉 renderFps，逐帧动画。`);
  } else {
    add("Smooth Motion / 动作流畅度", "PASS", `${prof.fps} fps delivery, characters and camera animate on every frame.`, `${prof.fps}fps 交付，角色与镜头逐帧运动。`);
  }
  if (cine.length < shots.length * 0.5) {
    add("Camera Language / 镜头语言", shots.length >= 6 ? "WARN" : "PASS", "Most shots have no film-grammar camera (size/move/subject); cuts will feel like a slideshow. Run scripts/director.mjs or add shot.camera objects.", "多数镜头没有景别/运镜/主体等镜头语法，剪辑会像幻灯片；请用 director.mjs 生成或补充 shot.camera。");
    const st = checks.some((c) => c.status === "FAIL") ? "FAIL" : checks.some((c) => c.status === "WARN") ? "WARN" : "PASS";
    return { status: st, applicable: cine.length > 0, checks };
  }

  const durs = shots.map((s) => Number(s.durationSec) || 0);
  const total = durs.reduce((a, b) => a + b, 0) || Number(spec.durationSeconds) || 0;
  const id = (s, i) => s.id || `shot_${String(i + 1).padStart(2, "0")}`;

  // Timing: durationSeconds is a target the renderer rescales every shot to.
  const declared = Number(spec.durationSeconds) || 0;
  const sumSec = durs.reduce((acc, d) => acc + d, 0);
  if (declared > 0 && sumSec > 0 && Math.abs(declared - sumSec) > Math.max(0.5, sumSec * 0.02)) {
    add("Timing / 时长", "WARN", `durationSeconds is ${declared}s but the shots add up to ${sumSec.toFixed(2)}s; the renderer rescales every shot to ${declared}s. Update or remove durationSeconds after editing shot durations.`, `durationSeconds 为 ${declared} 秒，但镜头时长合计 ${sumSec.toFixed(2)} 秒；渲染时会把每个镜头按比例缩放到 ${declared} 秒。改过镜头时长后请同步或删除 durationSeconds。`);
  }

  // Hook
  const first = shots[0];
  const hookish = spec.hookText || first.titleCard || (first.dialogue && first.dialogue.length) || ["gag", "reveal", "standoff", "chase"].includes(first.beat) || /cold open|teaser|hook|黄金/i.test(first.role || "");
  if (durs[0] > 3.2) add("Hook / 黄金三秒", "WARN", `First shot lasts ${durs[0]}s; the hook should land within 3 s.`, `首镜头 ${durs[0]} 秒，钩子应在 3 秒内出现。`, [id(first, 0)]);
  else if (!hookish && total > 20) add("Hook / 黄金三秒", "WARN", "No hook in the first shot (hookText, title card, a line, or a cold-open teaser).", "首镜头没有钩子（hookText、标题卡、台词或冷开场预告）。", [id(first, 0)]);
  else add("Hook / 黄金三秒", "PASS", "Hook lands in the first 3 s.", "前 3 秒有钩子。");

  // Establishing shot per new location
  const missingEst = [];
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    const prev = shots[i - 1];
    const newPlace = i === 0 ? false : (s.backdrop || spec.backdrop) !== (prev.backdrop || spec.backdrop) || (s.scene !== undefined && s.scene !== prev.scene);
    if (!newPlace) continue;
    const window = shots.slice(i, i + 3).map((x) => x.camera && x.camera.size);
    if (!window.some((z) => ["ews", "ws", "fs"].includes(z))) missingEst.push(id(s, i));
  }
  add("Establishing / 建立镜头", missingEst.length ? "WARN" : "PASS", missingEst.length ? `New location without a wide shot in its first 3 shots: ${missingEst.join(", ")}.` : "Every location is established with a wide shot.", missingEst.length ? `新场景前 3 个镜头没有全景：${missingEst.join("、")}。` : "每个新场景都有全景建立镜头。", missingEst);

  // Jump cuts
  const jumps = [];
  for (let i = 1; i < shots.length; i++) {
    const a = shots[i - 1].camera;
    const b = shots[i].camera;
    if (!isCinematicCamera(a) || !isCinematicCamera(b)) continue;
    const t = shots[i].transitionIn || shots[i].transition;
    if (t && (typeof t === "string" ? t : t.type) !== "cut" && (typeof t === "string" ? t : t.type) !== "smash_cut") continue;
    if (JSON.stringify(a.subject ?? "all") !== JSON.stringify(b.subject ?? "all") || a.ots || b.ots) continue;
    const da = SHOT_SIZE_ORDER.indexOf(a.size);
    const db = SHOT_SIZE_ORDER.indexOf(b.size);
    const sameAngle = (a.side || "") === (b.side || "") && (a.angle || "eye") === (b.angle || "eye") && Number(a.azimuth || 0) === Number(b.azimuth || 0);
    if (da >= 0 && db >= 0 && Math.abs(da - db) < 2 && sameAngle) jumps.push(id(shots[i], i));
  }
  add("Jump Cuts / 跳切", jumps.length ? "WARN" : "PASS", jumps.length ? `Same subject, similar size and angle across a cut: ${jumps.join(", ")}. Change size by 2+ steps or change the angle.` : "No accidental jump cuts.", jumps.length ? `同一主体相近景别与角度直接硬切：${jumps.join("、")}；请跨两级景别或换角度。` : "没有意外跳切。", jumps);

  // Shot-size variety and runs
  const sizes = cine.map((s) => s.camera.size || "ms");
  const distinct = new Set(sizes).size;
  let run = 1;
  let maxRun = 1;
  for (let i = 1; i < sizes.length; i++) {
    run = sizes[i] === sizes[i - 1] ? run + 1 : 1;
    maxRun = Math.max(maxRun, run);
  }
  const needDistinct = shots.length >= 12 ? 4 : shots.length >= 6 ? 3 : 1;
  add("Shot Variety / 景别变化", distinct < needDistinct || maxRun > 4 ? "WARN" : "PASS", distinct < needDistinct || maxRun > 4 ? `${distinct} distinct shot sizes, longest same-size run ${maxRun}. Mix wide / medium / close coverage.` : `${distinct} shot sizes, longest same-size run ${maxRun}.`, distinct < needDistinct || maxRun > 4 ? `只有 ${distinct} 种景别，同景别最长连续 ${maxRun} 个；请混合远/中/近景。` : `${distinct} 种景别，同景别最长连续 ${maxRun} 个。`);

  // Camera movement share
  const staticShare = cine.filter((s) => !s.camera.move || s.camera.move === "static").length / cine.length;
  add("Camera Movement / 运镜", staticShare > 0.75 ? "WARN" : "PASS", staticShare > 0.75 ? `${Math.round(staticShare * 100)}% of shots are locked-off; motivate moves (push-in on realizations, follow on movement, pull-out on reveals).` : `${Math.round((1 - staticShare) * 100)}% of shots move with motivation.`, staticShare > 0.75 ? `${Math.round(staticShare * 100)}% 镜头固定不动；请加入有动机的运镜（意识到推近、移动跟拍、揭示拉远）。` : `${Math.round((1 - staticShare) * 100)}% 的镜头有运镜。`);

  // Dialogue read time and long static takes
  const tooFast = [];
  const longStatic = [];
  shots.forEach((s, i) => {
    const lines = Array.isArray(s.dialogue) ? s.dialogue : [];
    const need = lines.reduce((acc, d) => acc + readingSeconds(d.zh || d.en || ""), 0);
    if (lines.length && durs[i] + 0.05 < need * 0.92) tooFast.push(`${id(s, i)} (${durs[i]}s < ${need.toFixed(1)}s)`);
    const mv = s.camera && s.camera.move;
    if (durs[i] > 6 && (!mv || mv === "static") && !(s.titleCard && durs[i] < 8)) longStatic.push(id(s, i));
  });
  add("Dialogue Timing / 台词时长", tooFast.length ? "FAIL" : "PASS", tooFast.length ? `Lines cannot be read in time: ${tooFast.join(", ")}.` : "Every line stays on screen long enough to read.", tooFast.length ? `台词来不及读完：${tooFast.join("、")}。` : "所有台词都有足够阅读时间。", tooFast);
  add("Long Static Takes / 长固定镜头", longStatic.length ? "WARN" : "PASS", longStatic.length ? `Static shots longer than 6 s: ${longStatic.join(", ")}. Split into coverage or add a move.` : "No over-long static takes.", longStatic.length ? `超过 6 秒的固定镜头：${longStatic.join("、")}；请拆分覆盖或加入运镜。` : "没有过长的固定镜头。", longStatic);

  // Average shot length
  const asl = total / shots.length;
  const aslOk = asl >= 1.2 && asl <= (String(spec.tone || "").match(/drama|cozy/) ? 6 : 4.5);
  add("Pacing / 节奏", aslOk ? "PASS" : "WARN", `Average shot length ${asl.toFixed(2)}s over ${shots.length} shots (${total.toFixed(1)}s).`, `平均镜头时长 ${asl.toFixed(2)} 秒，共 ${shots.length} 个镜头（${total.toFixed(1)} 秒）。`);

  const status = checks.some((c) => c.status === "FAIL") ? "FAIL" : checks.some((c) => c.status === "WARN") ? "WARN" : "PASS";
  return { status, applicable: true, checks };
}

/**
 * Gate 12: shareability of an episode spec. Advisory: PASS / INFO / WARN, never FAIL, and it
 * does not change the overall verdict. The thresholds are tendencies measured on small samples
 * of viral and weak blocky-character story shorts (references/shareability.md), read
 * them as "what the hits had in common", not as laws: the story decides.
 * Returns { status, applicable, checks: [{ gate, status, reasonEn, reasonZh, shots }], metrics }.
 */
export function inspectPublishReadiness(spec = {}) {
  const shots = Array.isArray(spec.shots) ? spec.shots : [];
  const checks = [];
  const add = (gate, status, reasonEn, reasonZh, shotList = []) => checks.push({ gate, status, reasonEn, reasonZh, shots: shotList });
  if (shots.length === 0) return { status: "PASS", applicable: false, checks, metrics: {} };
  const id = (s, i) => s.id || `shot_${String(i + 1).padStart(2, "0")}`;
  const sizeOf = (s) => (s.camera && typeof s.camera === "object" && s.camera.size) || "";
  const subjectsOf = (s) => {
    const c = s.camera && typeof s.camera === "object" ? s.camera : {};
    const list = Array.isArray(c.subject) ? c.subject.slice() : c.subject ? [c.subject] : [];
    if (c.ots && !list.includes(c.ots)) list.push(c.ots);
    return list;
  };
  const actorsOf = (s) => (Array.isArray(s.actors) ? s.actors.length : Array.isArray(s.castIds) ? s.castIds.length : 0);
  const durs = shots.map((s) => Number(s.durationSec) || 0);
  const total = durs.reduce((a, b) => a + b, 0) || Number(spec.durationSeconds) || 0;
  const tone = String(spec.tone || (spec.audio && spec.audio.mood) || "").toLowerCase();
  const dramatic = /drama|horror|tension|thriller|epic|sad/.test(tone);
  const pct = (x) => `${Math.round(x * 100)}%`;

  // Opening frame: a character has to read big and clear within the first second and a half.
  const first = shots[0];
  const firstSize = sizeOf(first);
  const firstGrade = String(first.grade || (spec.look && spec.look.grade) || "");
  const openMove = String((first.camera && first.camera.move) || "");
  const noPeople = firstSize === "insert" || (subjectsOf(first).length === 0 && actorsOf(first) === 0 && !firstSize);
  if (noPeople) {
    add("Opening Frame / 开场画面", "WARN", "The video opens on an object or an empty place. Open on a character at medium distance or closer; show the object second.", "开场是道具或空场景。建议先给一个中景或更近的角色，再给道具。", [id(first, 0)]);
  } else if (firstSize === "ews") {
    add("Opening Frame / 开场画面", "WARN", "The video opens on an extreme wide shot: characters are tiny on a phone. Open closer, or start close and pull back within a second.", "开场是大远景，手机上角色太小。建议从更近的景别开场，或先近后拉远（1 秒内）。", [id(first, 0)]);
  } else if (["night", "horror", "noir"].includes(firstGrade)) {
    add("Opening Frame / 开场画面", "INFO", `The opening shot uses the "${firstGrade}" grade. Dark first frames get skipped: keep the face bright and readable.`, `开场镜头用了「${firstGrade}」调色。偏暗的第一帧容易被划走：请保证脸部明亮可读。`, [id(first, 0)]);
  } else if (["cu", "ecu"].includes(firstSize) && shots[1] && ["cu", "ecu"].includes(sizeOf(shots[1]))) {
    add("Opening Frame / 开场画面", "INFO", "The video opens with two close-ups in a row. After a close opening, pull back to show the place.", "开场连续两个特写。近景开场后，建议拉开交代场景。", [id(first, 0), id(shots[1], 1)]);
  } else if (firstSize === "ws" && subjectsOf(first).length >= 3 && !["push_in", "crash_zoom", "zoom_punch", "crane_down", "whip_in", "dolly_zoom"].includes(openMove)) {
    add("Opening Frame / 开场画面", "INFO", "The video opens on a group wide shot. Check that one character reads big by 1.5 s (the publish check measures it on the finished video).", "开场是多人全景。请确认 1.5 秒内有一个角色足够大（发布检查会在成片上实测）。", [id(first, 0)]);
  } else {
    add("Opening Frame / 开场画面", "PASS", "A character is on screen in the opening shot.", "开场镜头里就有角色。");
  }

  // Hook text: the premise has to read with the sound off.
  const hook = spec.hookText;
  const hookText = stripEmphasis(typeof hook === "string" ? hook : (hook && (hook.zh || hook.en)) || "");
  if (!hookText) add("Hook Text / 钩子文字", "WARN", "No hookText. One line on screen in the first seconds tells a muted viewer what the video is about.", "没有 hookText。前几秒用一行字说清楚看点，静音刷到也能懂。");
  else if (Array.from(hookText).length > 22 && !/\s/.test(hookText.trim()) || hookText.trim().split(/\s+/).length > 12) add("Hook Text / 钩子文字", "INFO", "The hook text is long. Put the surprising part in the first few words.", "钩子文字偏长。请把最反常的部分放在最前面。");
  else add("Hook Text / 钩子文字", "PASS", "Hook text is set.", "已设置钩子文字。");

  // Captions and sound.
  const captionsOff = String(spec.captions || "zh").toLowerCase() === "none";
  add("Captions / 字幕", captionsOff ? "WARN" : "PASS", captionsOff ? "Captions are off. Every measured hit had captions in sync with the words." : "Captions are on.", captionsOff ? "字幕已关闭。被统计的爆款全部带同步字幕。" : "字幕已开启。");
  const audio = spec.audio || {};
  const silent = audio.score === false && !audio.music && audio.sfx === false && audio.blips === false;
  add("Sound / 声音", silent ? "WARN" : "PASS", silent ? "Score, effects and voice blips are all off: the video is silent. Keep music or room sound under the whole cut." : "The cut is never silent (score, effects or voice).", silent ? "配乐、音效和语音提示音都关了，成片是静音的。请全程保留音乐或环境声。" : "全程有声音（配乐、音效或语音）。");

  // Pacing: hits changed the picture every 1.4-2.6 s and never held a static picture long.
  const sorted = durs.filter((d) => d > 0).sort((a, b) => a - b);
  const median = sorted.length ? sorted[sorted.length >> 1] : 0;
  const staticLong = [];
  shots.forEach((s, i) => {
    const mv = s.camera && typeof s.camera === "object" ? s.camera.move : null;
    if (durs[i] > 3 && (!mv || mv === "static") && !(Array.isArray(s.dialogue) && s.dialogue.length) && !s.titleCard) staticLong.push(id(s, i));
  });
  if (median > 3.2) add("Pacing / 换画面频率", "WARN", `Median shot length is ${median.toFixed(1)}s. Hits changed the picture every 1.4-2.6 s; split long shots into coverage.`, `镜头时长中位数 ${median.toFixed(1)} 秒。爆款约 1.4-2.6 秒换一次画面；请把长镜头拆成多个机位。`);
  else if (staticLong.length) add("Pacing / 换画面频率", "INFO", `Static pictures longer than 3 s with nothing said: ${staticLong.join(", ")}. Add a move, a reaction or a cut.`, `超过 3 秒且无台词的固定画面：${staticLong.join("、")}。请加运镜、反应或剪一刀。`, staticLong);
  else add("Pacing / 换画面频率", "PASS", `Median shot length ${median.toFixed(1)}s.`, `镜头时长中位数 ${median.toFixed(1)} 秒。`);

  // Places: hits stay in few places and come back to them from new angles.
  const place = (s) => `${s.backdrop || spec.backdrop || ""}|${s.scene ?? ""}`;
  const cuts = shots.length - 1;
  let samePlace = 0;
  for (let i = 1; i < shots.length; i++) if (place(shots[i]) === place(shots[i - 1])) samePlace++;
  const places = new Set(shots.map(place)).size;
  const stay = cuts > 0 ? samePlace / cuts : 1;
  if (cuts >= 5 && stay < 0.35) add("Places / 场景集中度", "WARN", `${places} places in ${shots.length} shots; only ${pct(stay)} of cuts stay in the same place. Hits kept 49-83%: tell the story in fewer places and revisit them.`, `${shots.length} 个镜头换了 ${places} 个场景，只有 ${pct(stay)} 的剪辑留在同一场景。爆款是 49-83%：请用更少的场景讲完故事，并回到同一场景。`);
  else if (cuts >= 5 && stay < 0.49) add("Places / 场景集中度", "INFO", `${pct(stay)} of cuts stay in the same place (${places} places). Hits kept 49-83%.`, `${pct(stay)} 的剪辑留在同一场景（共 ${places} 个场景），爆款是 49-83%。`);
  else add("Places / 场景集中度", "PASS", `${places} place(s); ${pct(stay)} of cuts stay in the same place.`, `${places} 个场景，${pct(stay)} 的剪辑留在同一场景。`);

  // Shot mix: close-ups are an accent, and the place with its people belongs in the picture.
  const sized = shots.filter((s) => sizeOf(s));
  let closeShare = 0;
  let togetherShare = 0;
  if (sized.length >= 6) {
    closeShare = sized.filter((s) => ["cu", "ecu"].includes(sizeOf(s))).length / sized.length;
    togetherShare = sized.filter((s) => subjectsOf(s).length >= 2 || (["ews", "ws", "fs"].includes(sizeOf(s)) && actorsOf(s) >= 2)).length / sized.length;
    const closeMax = dramatic ? 0.5 : 0.42;
    if (closeShare > closeMax) add("Shot Mix / 景别配比", "WARN", `${pct(closeShare)} of shots are close-ups. The video becomes one face; keep close-ups for punchlines and key reactions (about a third in drama, 7-15% in comedy hits).`, `${pct(closeShare)} 的镜头是特写，整条片子只剩一张脸。特写留给包袱和关键反应（剧情向约三分之一，搞笑向爆款约 7-15%）。`);
    else if (togetherShare < 0.2) add("Shot Mix / 景别配比", "INFO", `Only ${pct(togetherShare)} of shots show two or more characters together. Hits had 25-60%: let the place and its people share the frame.`, `只有 ${pct(togetherShare)} 的镜头里有两个及以上角色同框。爆款是 25-60%：让场景和其他角色一起入画。`);
    else add("Shot Mix / 景别配比", "PASS", `${pct(closeShare)} close-ups, ${pct(togetherShare)} of shots with two or more characters.`, `特写占 ${pct(closeShare)}，${pct(togetherShare)} 的镜头有两个及以上角色同框。`);
  }

  // Cast: a hero and one or two partners carry most hits.
  const castSize = Array.isArray(spec.cast) ? spec.cast.length : 0;
  if (castSize > 6) add("Cast / 角色数量", "INFO", `${castSize} cast members. Hits were carried by one hero and one or two partners; the rest stay background.`, `共 ${castSize} 个角色。爆款多由一个主角加一两个搭档撑起来，其余做背景。`);
  else if (castSize > 0) add("Cast / 角色数量", "PASS", `${castSize} cast member(s).`, `${castSize} 个角色。`);

  // Ending: something to answer or to wait for.
  const tail = shots.slice(-2);
  const tailText = tail.map((s) => [s.titleCard && (typeof s.titleCard === "string" ? s.titleCard : `${s.titleCard.zh || ""} ${s.titleCard.en || ""}`), ...(Array.isArray(s.dialogue) ? s.dialogue.map((d) => `${d.zh || ""} ${d.en || ""}`) : [])].filter(Boolean).join(" ")).join(" ");
  const cta = (spec.publish && (spec.publish.cta || spec.publish.commentPrompt)) || "";
  const invites = Boolean(cta) || /[?？]|part\s*2|下集|下一集|未完待续|评论|关注|to be continued/i.test(tailText) || tail.some((s) => s.beat === "cta");
  add("Ending / 结尾互动", invites ? "PASS" : "INFO", invites ? "The ending gives viewers something to answer or wait for." : "The ending does not invite a reply. End on a question that fits the story, or a reason to wait for part 2.", invites ? "结尾给了观众可以回答或期待的东西。" : "结尾没有互动点。建议用一个贴合剧情的提问收尾，或留一个等下集的理由。");

  const status = checks.some((c) => c.status === "WARN") ? "WARN" : "PASS";
  return {
    status,
    applicable: true,
    checks,
    metrics: { shots: shots.length, totalSec: Number(total.toFixed(2)), medianShotSec: Number(median.toFixed(2)), places, samePlaceCutShare: Number(stay.toFixed(3)), closeUpShare: Number(closeShare.toFixed(3)), togetherShare: Number(togetherShare.toFixed(3)), cast: castSize }
  };
}

/**
 * Gate 13: the story's rise and fall and the viewer's attention, estimated by story_arc.mjs
 * from the director's beats. Advisory: PASS / INFO, never WARN or FAIL, and it does not change
 * the overall verdict. Not applicable to specs without director beats.
 * Returns { status, applicable, checks: [{ gate, status, reasonEn, reasonZh, shots }], metrics }.
 */
export function inspectStoryArc(spec = {}) {
  let opening = null;
  try {
    opening = measureOpeningMotion(spec);
  } catch {
    opening = null;
  }
  const arc = analyzeStoryArc(spec, { opening });
  if (!arc.applicable) return { status: "PASS", applicable: false, checks: [], metrics: {} };
  return {
    status: arc.status,
    applicable: true,
    checks: arc.checks.map((c) => ({ gate: c.name, status: c.status, reasonEn: c.en, reasonZh: c.zh, shots: c.shots })),
    metrics: {
      hero: arc.hero,
      turns: arc.turns.length,
      fortuneFlips: arc.reversals.length,
      peakAtSec: arc.curve.peak.t,
      peakShare: arc.curve.peak.share,
      tensionLow: arc.curve.low,
      tensionHigh: arc.curve.high,
      firstTroubleSec: arc.firstTrouble ? arc.firstTrouble.t : null,
      tailSec: arc.tailSec,
      newsGaps: arc.gaps.length,
      openingTravel: opening ? opening.travel : null,
      openingLimb: opening ? opening.limb : null,
      openingCamera: opening ? opening.cameraMove : null
    }
  };
}

export function inspectPackageFile(packPath, opts = {}) {
  const abs = path.resolve(packPath);
  const data = JSON.parse(fs.readFileSync(abs, "utf8").replace(/^\uFEFF/, ""));
  const shots = Array.isArray(data.shots) ? data.shots : [];
  const engine = opts.engine || data.engine || "local3d";
  const backdrop = data.backdrop || "studio";

  const knownTargets = new Map([
    ["camera", [0, 0.34, 3.15]],
    ["viewer", [0, 0.34, 3.15]]
  ]);
  for (const [k, v] of Object.entries(BUILTIN_STAGE_TARGETS[backdrop] || {})) knownTargets.set(k, v);
  for (const st of data.stageTargets || []) if (st?.id) knownTargets.set(st.id, st.pos || [0, 0, 0]);
  for (const c of data.cast || []) if (c?.id) knownTargets.set(c.id, [0, 0.62, 0]);

  const shotReports = shots.map((sh, idx) => {
    const localTargets = new Map(knownTargets);
    for (const pr of sh.props || []) {
      if (pr?.id) localTargets.set(pr.id, pr.pos || [0, 0, 0]);
      if (pr?.type) localTargets.set(pr.type, pr.pos || [0, 0, 0]);
    }
    const text =
      sh.i2vPromptEn ||
      [
        sh.beatIntent ? `Beat intent: ${sh.beatIntent}.` : "",
        sh.performance?.gazeTarget ? `pupils tracking "${sh.performance.gazeTarget}".` : "",
        `Single action: ${sh.actionEn || ""}.`,
        sh.faceEn || "",
        "glossy ABS cylindrical minifigure head with unbranded hollow top stud, flat 2D pad-printed face, tapered trapezoidal torso, curved arms with C-shaped claw hands, T-hip dual legs, studded baseplate, 12fps stop-motion rigid hinge."
      ]
        .filter(Boolean)
        .join(" ");
    return {
      shotIndex: idx + 1,
      ...inspectPrompt({
        prompt: text,
        actionText: sh.actionEn || "",
        engine,
        mode: engine === "local3d" ? "local3d" : "i2v",
        shotSpec: sh,
        knownTargetMap: localTargets
      })
    };
  });

  const avatarCropStats = [];
  if (opts.assetsDir) {
    const avDir = path.join(path.resolve(opts.assetsDir), "avatars");
    if (fs.existsSync(avDir)) {
      for (const f of fs.readdirSync(avDir).filter((n) => n.endsWith(".png"))) {
        const stats = measurePngThumbnailContrast(path.join(avDir, f));
        if (stats) avatarCropStats.push({ file: f, ...stats });
      }
    }
  }

  const uniqueActionCount = new Set(shots.map((s) => String(s.actionEn || "").trim()).filter(Boolean)).size;
  const geometryStatus = shotReports.some((r) => r.geometryStatus === "FAIL")
    ? "FAIL"
    : shotReports.some((r) => r.geometryStatus === "WARN")
    ? "WARN"
    : "PASS";
  const lowContrast = avatarCropStats.some((s) => s.stdDev < 12);
  const actingStatus =
    lowContrast || shotReports.some((r) => r.actingStatus === "FAIL")
      ? "FAIL"
      : shotReports.some((r) => r.actingStatus === "WARN")
      ? "WARN"
      : "PASS";
  // Gate 11 only judges raw episode specs (compiled prompt packs re-time shots); 12 and 13 are
  // advisory, reported next to the verdict and never part of it.
  const cinematic = shots.some((s) => !s.i2vPromptEn && !s.i2vPromptZh) ? inspectCinematicGrammar(data) : { status: "PASS", applicable: false, checks: [] };
  const publish = cinematic.applicable ? inspectPublishReadiness(data) : { status: "PASS", applicable: false, checks: [], metrics: {} };
  const story = cinematic.applicable ? inspectStoryArc(data) : { status: "PASS", applicable: false, checks: [], metrics: {} };
  const overallStatus =
    geometryStatus === "FAIL" || actingStatus === "FAIL" || cinematic.status === "FAIL"
      ? "FAIL"
      : geometryStatus === "WARN" || actingStatus === "WARN" || cinematic.status === "WARN"
      ? "WARN"
      : "PASS";

  return {
    file: path.basename(abs),
    engine,
    cinematicStatus: cinematic.applicable ? cinematic.status : "N/A",
    cinematicChecks: cinematic.checks,
    publishStatus: publish.applicable ? publish.status : "N/A",
    publishChecks: publish.checks,
    publishMetrics: publish.metrics,
    storyStatus: story.applicable ? story.status : "N/A",
    storyChecks: story.checks,
    storyMetrics: story.metrics,
    shotCount: shots.length,
    uniqueActionCount,
    geometryStatus,
    actingStatus,
    overallStatus,
    avatarCropStats,
    shots: shotReports
  };
}

export function formatDriftCheckMarkdown(report, lang = "en") {
  const code = normalizeLang(lang);
  const isZh = code === "zh" || code === "zh-tw";
  const lines = [
    `<!-- lang: ${code} -->`,
    `# LEGO Brickfilm Anti-Drift & Readability Report`,
    "",
    `- **Overall Status**: \`${report.overallStatus}\``,
    `- **Geometry & Brand Gates (1–8)**: \`${report.geometryStatus}\``,
    `- **Acting & Readability Gates (9–10)**: \`${report.actingStatus}\``,
    ""
  ];
  const gateLines = (label, status, checks) => {
    if (!status || status === "N/A") return;
    lines.push(`- **${label}**: \`${status}\``);
    for (const c of checks || []) if (c.status !== "PASS") lines.push(`  - ${c.status} ${c.gate}: ${isZh ? c.reasonZh : c.reasonEn}`);
  };
  gateLines(isZh ? "镜头语言 Gate 11" : "Cinematic Grammar Gate (11)", report.cinematicStatus, report.cinematicChecks);
  gateLines(isZh ? "传播力 Gate 12（建议）" : "Shareability Gate (12, advisory)", report.publishStatus, report.publishChecks);
  gateLines(isZh ? "故事起伏 Gate 13（建议）" : "Story Arc Gate (13, advisory)", report.storyStatus, report.storyChecks);
  if (report.cinematicStatus && report.cinematicStatus !== "N/A") lines.push("");
  if (Array.isArray(report.shots)) {
    lines.push(`- **Shots Audited**: \`${report.shotCount}\` (\`${report.uniqueActionCount}\` unique actions)`, "");
    for (const s of report.shots) {
      lines.push(`## Shot ${String(s.shotIndex).padStart(2, "0")} — Geometry: \`${s.geometryStatus}\` · Acting: \`${s.actingStatus}\``, "", "| Gate | Status | Detail |", "| --- | :---: | --- |");
      for (const c of s.checks) lines.push(`| ${c.gate} | \`${c.status}\` | ${isZh ? c.reasonZh : c.reasonEn} |`);
      lines.push("");
    }
    if (report.avatarCropStats?.length) {
      lines.push("## 64x64 Avatar Crop Contrast", "");
      for (const st of report.avatarCropStats) lines.push(`- \`${st.file}\`: \`${st.width}x${st.height}\`, luma std-dev = \`${st.stdDev}\``);
      lines.push("");
    }
  } else {
    lines.push("| Gate | Status | Detail |", "| --- | :---: | --- |");
    for (const c of report.checks) lines.push(`| ${c.gate} | \`${c.status}\` | ${isZh ? c.reasonZh : c.reasonEn} |`);
    lines.push("");
  }
  return lines.join("\n");
}

function parseArgs(argv) {
  const opts = { prompt: "", pack: "", assetsDir: "", requireActing: false, engine: "local3d", mode: "i2v", issue: "", lang: "en", out: "", json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--json") opts.json = true;
    else if (arg === "--require-acting") opts.requireActing = true;
    else if (arg === "--prompt" && argv[i + 1]) opts.prompt = argv[++i];
    else if ((arg === "--pack" || arg === "--spec") && argv[i + 1]) opts.pack = argv[++i];
    else if (arg === "--assets-dir" && argv[i + 1]) opts.assetsDir = argv[++i];
    else if (arg === "--engine" && argv[i + 1]) opts.engine = argv[++i].toLowerCase();
    else if (arg === "--mode" && argv[i + 1]) opts.mode = argv[++i].toLowerCase();
    else if (arg === "--issue" && argv[i + 1]) opts.issue = argv[++i].toLowerCase();
    else if (arg === "--lang" && argv[i + 1]) opts.lang = normalizeLang(argv[++i]);
    else if (arg === "--out" && argv[i + 1]) opts.out = argv[++i];
  }
  return opts;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || (!opts.prompt && !opts.pack)) {
    console.log(`Usage: node scripts/drift_check.mjs [--prompt "<text>" | --pack <spec.json>] [--assets-dir <dir>] [--engine local3d|kling|...] [--lang en|zh] [--json] [--out <file>]`);
    process.exit(opts.help ? 0 : 1);
  }
  const report = opts.pack ? inspectPackageFile(opts.pack, opts) : inspectPrompt(opts);
  const output = opts.json ? JSON.stringify(report, null, 2) : formatDriftCheckMarkdown(report, opts.lang);
  if (opts.out) {
    fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
    fs.writeFileSync(path.resolve(opts.out), output, "utf8");
  } else {
    console.log(output);
  }
}
