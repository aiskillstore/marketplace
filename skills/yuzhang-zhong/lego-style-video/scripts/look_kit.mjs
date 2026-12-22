/**
 * look_kit.mjs - free-form character looks, shared by the Roblox, LEGO and Minecraft skills.
 *
 *   parseLook("red hoodie, blue jeans, black ponytail, glasses")   free text, English or Chinese
 *   parseLook("红色卫衣、牛仔裤、黑色马尾、戴眼镜")
 *   autoLook(seed, { platform, mood })      a varied, colour-harmonious look from a seed
 *   completeLook(partial, seed, opts)        keep what the text says, invent the rest around it
 *   colorway(rgb, variant)                   recolour a preset ("noob~2"), neutrals stay neutral
 *   resolveCastLooks(cast, opts)             the whole cast, auto looks kept apart from each other
 *   describeLook(look, lang)                 one line for prompts and shot lists
 *
 * A look is plain data. Colours are [r, g, b]: top, pants, shoes, hair, skin, eyes, accent,
 * hatColor. Shapes are words: topStyle, pantsStyle, hairStyle, hat, pattern, build, mood, plus
 * features[] (glasses, sunglasses, beard, mustache, freckles, blush). `given` lists the slots
 * the text named, so callers can tell a choice from a filled-in default. Each renderer maps a
 * look onto its own rig; nothing here knows about geometry.
 */

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---------- seeds ----------
/** FNV-1a over any number of values: a stable 32-bit seed. */
export function hashSeed(...parts) {
  let h = 0x811c9dc5;
  for (const part of parts) {
    const s = String(part ?? "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= 0x2c;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32: small, fast, good enough for picking clothes. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickW(r, table) {
  const entries = Array.isArray(table) ? table : Object.entries(table);
  let total = 0;
  for (const [, w] of entries) total += w;
  let x = r() * total;
  for (const [k, w] of entries) {
    x -= w;
    if (x <= 0) return k;
  }
  return entries[entries.length - 1][0];
}

// ---------- colour maths ----------
export function rgbToHsl([r, g, b]) {
  r /= 255;
  g /= 255;
  b /= 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h;
  if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

export function hslToRgb(h, s, l) {
  h = (((h % 360) + 360) % 360) / 360;
  s = clamp(s, 0, 1);
  l = clamp(l, 0, 1);
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255)];
}

export function mixRGB(a, b, t) {
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
}

export function shadeRGB(c, k) {
  return c.map((x) => clamp(Math.round(x * k), 0, 255));
}

function rgbToLab([r, g, b]) {
  const lin = (v) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** CIE76 distance: ~10 barely different, ~25 clearly different, ~50 a different colour. */
export function colorDistance(a, b) {
  const A = rgbToLab(a);
  const B = rgbToLab(b);
  return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
}

/** Shift hue by `deg` (saturation / lightness scaled); greys only move in lightness. */
export function shiftHue(rgb, deg, satK = 1, lightK = 1) {
  const [h, s, l] = rgbToHsl(rgb);
  if (s < 0.12) return hslToRgb(h, s, clamp(l * lightK, 0, 1));
  return hslToRgb(h + deg, clamp(s * satK, 0, 1), clamp(l * lightK, 0, 1));
}

/**
 * Colourway n of a preset colour: a golden-angle hue step per variant, so variants 1, 2, 3...
 * stay far apart. Neutrals (black, white, grey, denim-ish greys) keep their value.
 */
export function colorway(rgb, variant) {
  const n = Number(variant) || 0;
  if (!n || !Array.isArray(rgb)) return rgb;
  return shiftHue(rgb, n * 137.508, 1, 1);
}

// ---------- vocabulary ----------
// Named colours (English and Chinese). Hair and skin get their own remaps below.
export const LOOK_COLORS = {
  white: [244, 244, 240], black: [30, 32, 36], gray: [140, 146, 156], grey: [140, 146, 156], charcoal: [58, 62, 70],
  silver: [196, 202, 210], red: [214, 48, 49], crimson: [190, 30, 45], burgundy: [128, 28, 44], maroon: [118, 30, 40],
  wine: [120, 30, 50], orange: [244, 124, 32], coral: [248, 126, 108], amber: [240, 164, 28], yellow: [246, 206, 48],
  mustard: [214, 168, 40], gold: [222, 176, 52], lime: [150, 210, 48], green: [52, 168, 83], forest: [34, 100, 56],
  olive: [124, 132, 62], mint: [136, 224, 188], sage: [150, 176, 140], teal: [24, 160, 150], turquoise: [56, 200, 196],
  cyan: [40, 196, 226], sky: [96, 178, 238], skyblue: [130, 196, 240], blue: [52, 112, 220], royal: [44, 84, 200],
  cobalt: [32, 72, 170], navy: [30, 44, 96], denim: [70, 104, 156], indigo: [76, 70, 170], purple: [140, 76, 200],
  violet: [128, 90, 220], lavender: [190, 170, 236], lilac: [200, 162, 220], pink: [240, 120, 170], hotpink: [240, 72, 150],
  rose: [226, 70, 110], magenta: [206, 58, 196], peach: [250, 186, 150], salmon: [244, 140, 120], brown: [122, 78, 46],
  chocolate: [88, 52, 30], tan: [206, 170, 124], khaki: [190, 172, 120], beige: [230, 214, 186], cream: [248, 238, 212],
  camel: [192, 146, 90], blonde: [228, 190, 110], ginger: [196, 98, 46], auburn: [128, 52, 30],
  白: [244, 244, 240], 黑: [30, 32, 36], 灰: [140, 146, 156], 炭灰: [58, 62, 70], 银: [196, 202, 210], 红: [214, 48, 49],
  大红: [220, 36, 40], 酒红: [128, 28, 44], 枣红: [118, 30, 40], 橙: [244, 124, 32], 橘: [244, 124, 32], 珊瑚: [248, 126, 108],
  黄: [246, 206, 48], 柠檬黄: [246, 226, 72], 姜黄: [214, 168, 40], 金: [222, 176, 52], 青柠: [150, 210, 48], 绿: [52, 168, 83],
  墨绿: [34, 100, 56], 军绿: [96, 108, 60], 橄榄: [124, 132, 62], 薄荷: [136, 224, 188], 青: [24, 160, 150], 湖蓝: [56, 170, 210],
  蓝: [52, 112, 220], 天蓝: [96, 178, 238], 宝蓝: [44, 84, 200], 藏青: [30, 44, 96], 海军蓝: [30, 44, 96], 牛仔: [70, 104, 156],
  靛: [76, 70, 170], 紫: [140, 76, 200], 薰衣草: [190, 170, 236], 香芋: [190, 160, 220], 粉: [240, 120, 170], 桃粉: [250, 170, 170],
  玫红: [226, 70, 110], 洋红: [206, 58, 196], 桃: [250, 186, 150], 棕: [122, 78, 46], 咖啡: [100, 64, 40], 褐: [110, 70, 42],
  巧克力: [88, 52, 30], 卡其: [190, 172, 120], 米: [230, 214, 186], 奶白: [248, 238, 212], 奶油: [248, 238, 212], 驼: [192, 146, 90]
};
const COLOR_NAMES_ZH = {
  white: "白", black: "黑", gray: "灰", charcoal: "炭灰", silver: "银", red: "红", crimson: "深红", burgundy: "酒红", orange: "橙",
  coral: "珊瑚", amber: "琥珀", yellow: "黄", mustard: "姜黄", gold: "金", lime: "青柠", green: "绿", forest: "墨绿", olive: "橄榄",
  mint: "薄荷", sage: "灰绿", teal: "青", turquoise: "湖蓝", cyan: "青蓝", sky: "天蓝", blue: "蓝", royal: "宝蓝", navy: "藏青",
  denim: "牛仔蓝", indigo: "靛蓝", purple: "紫", violet: "紫罗兰", lavender: "薰衣草", lilac: "香芋紫", pink: "粉", hotpink: "亮粉",
  rose: "玫红", magenta: "洋红", peach: "桃", salmon: "鲑粉", brown: "棕", chocolate: "深棕", tan: "棕褐", khaki: "卡其",
  beige: "米", cream: "奶白", camel: "驼", blonde: "金", ginger: "姜红", auburn: "赤褐"
};
const DESCRIBE_COLORS = Object.keys(COLOR_NAMES_ZH);

const MODIFIERS = {
  light: "light", pale: "light", soft: "pastel", pastel: "pastel", dark: "dark", deep: "dark", bright: "bright", vivid: "bright",
  neon: "neon", muted: "muted", dusty: "muted", 浅: "light", 淡: "light", 深: "dark", 暗: "dark", 亮: "bright", 鲜: "bright",
  荧光: "neon", 马卡龙: "pastel", 雾: "muted", 脏: "muted"
};
function applyModifier(rgb, mod) {
  const [h, s, l] = rgbToHsl(rgb);
  if (mod === "light") return hslToRgb(h, s * 0.85, l + (1 - l) * 0.45);
  if (mod === "pastel") return hslToRgb(h, Math.min(s, 0.62), l + (1 - l) * 0.55);
  if (mod === "dark") return hslToRgb(h, s, l * 0.58);
  if (mod === "bright") return hslToRgb(h, Math.min(1, s * 1.15 + 0.05), clamp(l, 0.45, 0.6));
  if (mod === "neon") return hslToRgb(h, 1, clamp(l, 0.5, 0.6));
  if (mod === "muted") return hslToRgb(h, s * 0.5, l);
  return rgb;
}

export const HAIR_STYLES = ["bald", "buzz", "short", "messy", "spiky", "curly", "long", "bob", "ponytail", "pigtails", "bun", "side_part"];
export const TOP_STYLES = ["hoodie", "tee", "shirt", "jacket", "sweater", "tank", "dress", "suit", "coat", "jersey", "tunic"];
export const PANTS_STYLES = ["jeans", "pants", "shorts", "skirt", "overalls"];
// Outer layers keep the top colour; an inner garment named with them becomes the accent (the tee under a jacket).
const OUTER = new Set(["jacket", "coat", "suit"]);
const INNER = new Set(["tee", "shirt", "tank", "sweater", "hoodie", "jersey"]);
export const HATS = ["cap", "beanie", "crown", "hardhat", "tophat", "headphones", "chef", "bow"];
export const FEATURES = ["glasses", "sunglasses", "beard", "mustache", "freckles", "blush"];

// Keyword -> what it sets. Longest match wins, so "sunglasses" beats "glasses", "牛仔裤" beats "牛仔".
const KEYWORDS = [];
const kw = (words, info) => {
  for (const w of words) KEYWORDS.push({ w, ...info });
};
kw(["hoodie", "hoody", "sweatshirt", "卫衣", "连帽衫"], { slot: "top", topStyle: "hoodie" });
kw(["t-shirt", "tshirt", "t shirt", "tee", "t恤", "短袖"], { slot: "top", topStyle: "tee" });
kw(["shirt", "button-up", "polo", "blouse", "衬衫", "衬衣", "polo衫"], { slot: "top", topStyle: "shirt" });
kw(["jacket", "bomber", "hoodless jacket", "夹克", "外套", "皮衣"], { slot: "top", topStyle: "jacket" });
kw(["sweater", "jumper", "cardigan", "毛衣", "针织衫", "开衫"], { slot: "top", topStyle: "sweater" });
kw(["tank top", "tank", "vest", "背心"], { slot: "top", topStyle: "tank" });
kw(["dress", "连衣裙", "裙子"], { slot: "top", topStyle: "dress" });
kw(["suit", "blazer", "tuxedo", "西装", "正装"], { slot: "top", topStyle: "suit" });
kw(["coat", "trench", "raincoat", "parka", "大衣", "风衣", "雨衣", "羽绒服"], { slot: "top", topStyle: "coat" });
kw(["jersey", "球衣"], { slot: "top", topStyle: "jersey" });
kw(["uniform", "制服"], { slot: "top", topStyle: "shirt" });
kw(["tunic", "长衫"], { slot: "top", topStyle: "tunic" });
kw(["overalls", "dungarees", "背带裤"], { slot: "pants", pantsStyle: "overalls" });
kw(["top", "上衣", "衣服"], { slot: "top" });
kw(["jeans", "牛仔裤"], { slot: "pants", pantsStyle: "jeans" });
kw(["pants", "trousers", "slacks", "长裤", "裤子", "西裤", "裤"], { slot: "pants", pantsStyle: "pants" });
kw(["leggings", "打底裤"], { slot: "pants", pantsStyle: "pants" });
kw(["shorts", "短裤"], { slot: "pants", pantsStyle: "shorts" });
kw(["skirt", "短裙", "半身裙"], { slot: "pants", pantsStyle: "skirt" });
kw(["sneakers", "trainers", "球鞋", "运动鞋", "板鞋"], { slot: "shoes", shoeStyle: "sneakers" });
kw(["boots", "靴子", "靴"], { slot: "shoes", shoeStyle: "boots" });
kw(["shoes", "鞋子", "鞋"], { slot: "shoes" });
kw(["bald", "光头"], { slot: "hair", hairStyle: "bald" });
kw(["buzz cut", "buzzcut", "buzz", "crew cut", "寸头", "板寸"], { slot: "hair", hairStyle: "buzz" });
kw(["short hair", "短发"], { slot: "hair", hairStyle: "short" });
kw(["messy", "shaggy", "乱发", "凌乱", "蓬松", "蓬乱"], { slot: "hair", hairStyle: "messy" });
kw(["spiky", "spikes", "mohawk", "刺猬头", "炸毛", "莫西干", "朋克头"], { slot: "hair", hairStyle: "spiky" });
kw(["curly", "curls", "afro", "卷发", "卷毛", "爆炸头"], { slot: "hair", hairStyle: "curly" });
kw(["long hair", "长发", "披肩发", "披发"], { slot: "hair", hairStyle: "long" });
kw(["bob", "波波头", "齐耳", "短直发"], { slot: "hair", hairStyle: "bob" });
kw(["ponytail", "pony tail", "马尾辫", "马尾"], { slot: "hair", hairStyle: "ponytail" });
kw(["pigtails", "twin tails", "twintails", "双马尾", "双辫"], { slot: "hair", hairStyle: "pigtails" });
kw(["bun", "top knot", "丸子头", "发髻", "盘发"], { slot: "hair", hairStyle: "bun" });
kw(["side part", "side-part", "slicked", "侧分", "偏分", "三七分", "背头"], { slot: "hair", hairStyle: "side_part" });
kw(["hair", "头发", "发色", "毛", "发"], { slot: "hair" });
kw(["long"], { hint: "long" });
kw(["short"], { hint: "short" });
kw(["skin", "皮肤", "肤色", "肤"], { slot: "skin" });
kw(["eyes", "eye", "眼睛", "瞳孔", "瞳", "眸"], { slot: "eyes" });
kw(["baseball cap", "cap", "鸭舌帽", "棒球帽"], { slot: "hat", hat: "cap" });
kw(["beanie", "毛线帽", "针织帽"], { slot: "hat", hat: "beanie" });
kw(["crown", "皇冠", "王冠"], { slot: "hat", hat: "crown" });
kw(["hard hat", "hardhat", "安全帽"], { slot: "hat", hat: "hardhat" });
kw(["top hat", "tophat", "礼帽", "高帽"], { slot: "hat", hat: "tophat" });
kw(["headphones", "headset", "耳机"], { slot: "hat", hat: "headphones" });
kw(["chef hat", "厨师帽"], { slot: "hat", hat: "chef" });
kw(["bow", "hair bow", "蝴蝶结"], { slot: "hat", hat: "bow" });
kw(["hat", "帽子", "帽"], { slot: "hat", hat: "cap" });
kw(["sunglasses", "shades", "墨镜", "太阳镜"], { feature: "sunglasses" });
kw(["glasses", "spectacles", "眼镜"], { feature: "glasses" });
kw(["beard", "胡子", "络腮胡", "胡须"], { feature: "beard" });
kw(["mustache", "moustache", "小胡子", "八字胡"], { feature: "mustache" });
kw(["freckles", "雀斑"], { feature: "freckles" });
kw(["blush", "rosy cheeks", "腮红", "脸红", "红脸蛋"], { feature: "blush" });
kw(["striped", "stripes", "stripy", "条纹"], { pattern: "stripes" });
kw(["plaid", "checked", "格子"], { pattern: "plaid" });
kw(["star", "星星", "五角星"], { pattern: "star" });
kw(["heart", "爱心", "心形"], { pattern: "heart" });
kw(["plain", "solid", "纯色"], { pattern: "plain" });
kw(["kid", "child", "little", "小孩", "小朋友", "儿童", "小个子"], { build: "kid" });
kw(["tall", "高个", "大高个"], { build: "tall" });
kw(["pastel", "马卡龙色", "粉彩"], { mood: "pastel" });
kw(["earthy", "earth tones", "大地色"], { mood: "earthy" });
kw(["colorful", "colourful", "多彩", "鲜艳"], { mood: "vivid" });
kw(["monochrome", "black and white", "黑白"], { mood: "mono" });
kw(["cool tones", "冷色调", "冷色"], { mood: "cool" });
kw(["warm tones", "暖色调", "暖色"], { mood: "warm" });
kw(["streetwear", "街头"], { mood: "street" });
kw(["auto", "random", "surprise me", "surprise", "随机", "随便", "自动"], { auto: true });
for (const w of Object.keys(LOOK_COLORS)) KEYWORDS.push({ w, color: w });
// Two-word colour names read as one colour, not as a blend of two.
for (const [w, color] of [["sky blue", "skyblue"], ["hot pink", "hotpink"], ["royal blue", "royal"], ["forest green", "forest"], ["navy blue", "navy"], ["baby blue", "skyblue"], ["light blue", "skyblue"], ["dark green", "forest"], ["charcoal gray", "charcoal"], ["charcoal grey", "charcoal"], ["olive green", "olive"], ["mint green", "mint"], ["baby pink", "pink"]]) KEYWORDS.push({ w, color });
for (const w of Object.keys(MODIFIERS)) KEYWORDS.push({ w, modifier: MODIFIERS[w] });
KEYWORDS.sort((a, b) => b.w.length - a.w.length);

const isCJK = (ch) => /[㐀-鿿]/.test(ch || "");
const isWordCh = (ch) => /[a-z0-9]/.test(ch || "");

function tokenize(text) {
  const s = String(text || "").toLowerCase().replace(/[，、；。,;+/&|]/g, " , ").replace(/\s+/g, " ");
  const out = [];
  let i = 0;
  let lastColorEnd = -9;
  while (i < s.length) {
    const ch = s[i];
    if (ch === " ") {
      i++;
      continue;
    }
    if (ch === ",") {
      out.push({ sep: true, at: i, end: i + 1 });
      i++;
      continue;
    }
    const hex = s.slice(i).match(/^#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-z])/);
    if (hex) {
      const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join("") : hex[1];
      out.push({ rgb: [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16)), at: i, end: i + hex[0].length });
      i += hex[0].length;
      lastColorEnd = i;
      continue;
    }
    let hit = null;
    for (const k of KEYWORDS) {
      if (!s.startsWith(k.w, i)) continue;
      const end = i + k.w.length;
      // Latin words must stand alone ("tan" is not inside "tank"); CJK needs no spaces.
      if (!isCJK(k.w[0]) && (isWordCh(s[i - 1]) || isWordCh(s[end]))) continue;
      hit = { ...k, at: i, end };
      break;
    }
    if (hit) {
      // "灰蓝", "blue-gray": colour words that touch blend into one colour.
      if (hit.color) {
        hit.touch = i === lastColorEnd || (s[i - 1] === "-" && i - 1 === lastColorEnd);
        lastColorEnd = hit.end;
      }
      out.push(hit);
      i = hit.end;
    } else {
      i++;
    }
  }
  return out;
}

// Hair colours: "red hair" means ginger, "gold / yellow / 金发" means blonde, "white" means silver-white.
const HAIR_REMAP = { red: "ginger", 红: "ginger", 大红: "ginger", gold: "blonde", 金: "blonde", yellow: "blonde", 黄: "blonde", orange: "ginger", 橙: "ginger", white: "platinum", 白: "platinum", gray: "gray", grey: "gray", 灰: "gray", brown: "brown", 棕: "brown", 褐: "brown", 咖啡: "brown", black: "black", 黑: "black" };
export const HAIR_COLORS = {
  black: [34, 28, 26], darkbrown: [66, 40, 26], brown: [106, 66, 38], lightbrown: [150, 104, 62], auburn: [128, 52, 30],
  ginger: [196, 98, 46], blonde: [226, 188, 108], platinum: [236, 228, 206], gray: [164, 164, 170],
  pink: [244, 128, 180], blue: [80, 140, 232], teal: [40, 180, 170], purple: [150, 96, 220], mint: [140, 220, 190], red: [206, 52, 52]
};
// Skin: tone names; "yellow" is the classic toy yellow, "green" a zombie.
export const SKIN_TONES = {
  pale: [255, 226, 204], light: [242, 200, 166], medium: [224, 172, 130], tan: [198, 140, 98], olive: [190, 150, 106],
  brown: [150, 98, 66], dark: [104, 66, 46], classic: [245, 205, 48], zombie: [128, 170, 104]
};
const SKIN_REMAP = {
  white: "pale", 白: "pale", pale: "pale", light: "light", beige: "light", 米: "light", peach: "light", 桃: "light",
  tan: "tan", camel: "tan", 驼: "tan", olive: "olive", 橄榄: "olive", brown: "brown", 棕: "brown", 褐: "brown", 咖啡: "brown",
  chocolate: "dark", 巧克力: "dark", black: "dark", 黑: "dark", dark: "dark", yellow: "classic", 黄: "classic", gold: "classic",
  green: "zombie", 绿: "zombie"
};
const SKIN_WORDS = [
  [["fair skin", "fair", "白皙", "白皮", "冷白皮"], "pale"], [["tanned", "小麦色", "小麦", "古铜"], "tan"],
  [["dark skin", "深肤色", "黑皮肤", "黑皮"], "dark"], [["brown skin", "棕色皮肤"], "brown"], [["olive skin"], "olive"],
  [["light skin"], "light"], [["classic yellow", "yellow skin", "黄皮肤"], "classic"], [["zombie", "僵尸"], "zombie"]
];
for (const [words, tone] of SKIN_WORDS) for (const w of words) KEYWORDS.push({ w, skinTone: tone });
KEYWORDS.sort((a, b) => b.w.length - a.w.length);

function colorForSlot(slot, colors, mods) {
  // colors: list of { name?, rgb }; mods: modifier applying to the first colour.
  const first = colors[0];
  if (!first && !mods) return null;
  if (slot === "hair") {
    if (!first) return mods === "dark" ? HAIR_COLORS.darkbrown : mods === "light" ? HAIR_COLORS.lightbrown : null;
    const remap = first.name && HAIR_REMAP[first.name];
    let rgb = remap ? HAIR_COLORS[remap] : first.rgb;
    if (first.name && (first.name === "brown" || first.name === "棕") && mods === "dark") rgb = HAIR_COLORS.darkbrown;
    else if (first.name && (first.name === "brown" || first.name === "棕") && mods === "light") rgb = HAIR_COLORS.lightbrown;
    else if (mods && !remap) rgb = applyModifier(rgb, mods);
    return rgb;
  }
  if (slot === "skin") {
    if (!first) return mods === "dark" ? SKIN_TONES.dark : mods === "light" ? SKIN_TONES.light : null;
    const tone = first.name && SKIN_REMAP[first.name];
    if (tone) return SKIN_TONES[mods === "dark" && tone === "brown" ? "dark" : mods === "light" && tone === "brown" ? "tan" : tone];
    return mods ? applyModifier(first.rgb, mods) : first.rgb;
  }
  if (!first) return null;
  return mods ? applyModifier(first.rgb, mods) : first.rgb;
}

/**
 * Parse a free-text look. Colours bind to the next garment / hair / skin / eye / hat word
 * ("red hoodie", "黑色卷发"); a colour after the last word binds back to it ("hoodie in red").
 */
export function parseLook(text) {
  const look = { features: [], given: [] };
  const give = (k) => {
    if (!look.given.includes(k)) look.given.push(k);
  };
  if (text && typeof text === "object") return normalizeLook(text);
  const toks = tokenize(text);
  let pend = []; // colours since the last slot word
  let mod = null;
  let lastSlot = null;
  let lastSlotHadColor = false;
  let hint = null; // "long" / "short" waiting for a hair word ("long brown hair")
  const flushTo = (slot) => {
    const c = colorForSlot(slot === "accent" ? "top" : slot, pend, mod);
    if (c) {
      const key = slot === "hat" ? "hatColor" : slot;
      look[key] = c;
      give(key);
      if (slot === "top" && pend[1]) {
        look.accent = pend[1].rgb;
        give("accent");
      }
    }
    const had = Boolean(c);
    pend = [];
    mod = null;
    return had;
  };
  for (const t of toks) {
    if (t.sep) {
      hint = null;
      if (pend.length || mod) {
        if (lastSlot && !lastSlotHadColor) lastSlotHadColor = flushTo(lastSlot);
        else if (!look.top && pend.length) flushTo("top");
        else if (pend.length && !look.accent) {
          look.accent = pend[0].rgb;
          give("accent");
          pend = [];
          mod = null;
        } else if (mod && !pend.length) {
          if (mod === "pastel" || mod === "neon" || mod === "muted" || mod === "dark") look.mood = look.mood || { pastel: "pastel", neon: "neon", muted: "earthy", dark: "dark" }[mod];
          mod = null;
        }
      }
      lastSlot = null;
      continue;
    }
    if (t.modifier) {
      mod = t.modifier;
      continue;
    }
    if (t.hint) {
      hint = t.hint;
      continue;
    }
    if (t.color || t.rgb) {
      const rgb = t.rgb || LOOK_COLORS[t.color];
      const c = { name: t.color || null, rgb };
      // "灰蓝", "blue-gray": two touching colour words blend into one.
      if (pend.length && t.touch) {
        const last = pend[pend.length - 1];
        pend[pend.length - 1] = { name: null, rgb: mixRGB(last.rgb, rgb, 0.6) };
      } else pend.push(c);
      continue;
    }
    if (t.skinTone) {
      look.skin = SKIN_TONES[t.skinTone];
      look.skinTone = t.skinTone;
      give("skin");
      pend = [];
      mod = null;
      continue;
    }
    if (t.auto) {
      look.auto = true;
      continue;
    }
    if (t.mood) {
      look.mood = t.mood;
      continue;
    }
    if (t.build) {
      look.build = t.build;
      give("build");
      continue;
    }
    if (t.feature) {
      if (!look.features.includes(t.feature)) look.features.push(t.feature);
      give("features");
      if (t.feature === "beard" || t.feature === "mustache") {
        const c = colorForSlot("hair", pend, mod);
        if (c && !look.hair) {
          look.hair = c;
          give("hair");
        }
      }
      pend = [];
      mod = null;
      continue;
    }
    if (t.pattern) {
      look.pattern = t.pattern;
      give("pattern");
      continue;
    }
    if (t.slot) {
      let slot = t.slot;
      if (t.topStyle && look.topStyle && look.topStyle !== t.topStyle && OUTER.has(look.topStyle) && INNER.has(t.topStyle)) {
        // "black jacket, red tee": the tee shows under the jacket.
        slot = "accent";
      } else if (t.topStyle && look.topStyle && OUTER.has(t.topStyle) && INNER.has(look.topStyle)) {
        if (look.top) {
          look.accent = look.top;
          give("accent");
        }
        look.topStyle = t.topStyle;
      } else if (t.topStyle) {
        look.topStyle = t.topStyle;
        give("topStyle");
      }
      if (t.pantsStyle) {
        look.pantsStyle = t.pantsStyle;
        give("pantsStyle");
      }
      if (t.shoeStyle) look.shoeStyle = t.shoeStyle;
      if (t.hairStyle) {
        look.hairStyle = t.hairStyle;
        give("hairStyle");
      } else if (t.slot === "hair" && hint && !look.hairStyle) {
        look.hairStyle = hint;
        give("hairStyle");
      }
      hint = null;
      if (t.hat) {
        look.hat = t.hat;
        give("hat");
      }
      const sameSlot = lastSlot === slot;
      if (pend.length || mod) lastSlotHadColor = flushTo(slot) || (sameSlot && lastSlotHadColor);
      else if (!sameSlot) lastSlotHadColor = false;
      lastSlot = slot;
      continue;
    }
  }
  if (pend.length || mod) {
    if (lastSlot && !lastSlotHadColor) flushTo(lastSlot);
    else if (!look.top && pend.length) flushTo("top");
    else if (pend.length && !look.accent) {
      look.accent = pend[0].rgb;
      give("accent");
    } else if (mod && !pend.length) look.mood = look.mood || { pastel: "pastel", neon: "neon", muted: "earthy", dark: "dark", bright: "vivid" }[mod] || look.mood;
  }
  if (look.pantsStyle === "jeans" && !look.pants) {
    look.pants = LOOK_COLORS.denim;
    give("pants");
  }
  if (look.topStyle === "dress" && look.top && !look.pants) {
    look.pants = look.top;
    look.pantsStyle = "skirt";
  }
  if (!look.features.length) delete look.features;
  return look;
}

/** A look given as an object ({ top: "red", hairStyle: "curly", ... }): colours parsed, rest kept. */
export function normalizeLook(obj) {
  const out = { features: [], given: [] };
  for (const [k, v] of Object.entries(obj || {})) {
    if (["top", "pants", "shoes", "hair", "skin", "eyes", "accent", "hatColor"].includes(k)) {
      const word = { hatColor: "hat", accent: "top" }[k] || k;
      const c = Array.isArray(v) ? v.slice(0, 3).map(Number) : typeof v === "string" ? parseLook(`${v} ${word}`)[k === "accent" ? "top" : k] || null : null;
      if (c) {
        out[k] = c;
        out.given.push(k);
      }
    } else if (k === "features") {
      out.features = (Array.isArray(v) ? v : String(v).split(/[,\s]+/)).filter((f) => FEATURES.includes(f));
      if (out.features.length) out.given.push("features");
    } else if (k !== "given") {
      out[k] = v;
      if (["topStyle", "pantsStyle", "hairStyle", "hat", "pattern", "build"].includes(k)) out.given.push(k);
    }
  }
  if (!out.features.length) delete out.features;
  return out;
}

// ---------- generated looks ----------
const NEUTRAL_PANTS = {
  denim: [70, 104, 156], darkdenim: [44, 62, 104], charcoal: [52, 56, 64], black: [30, 32, 36], khaki: [190, 170, 120],
  cream: [236, 228, 210], gray: [120, 124, 132], white: [236, 236, 232], olive: [96, 104, 60], brown: [104, 72, 48]
};
const SHOES = { white: [244, 244, 240], black: [32, 34, 38], brown: [110, 70, 40], gray: [130, 134, 142], cream: [236, 226, 204] };
const EYE_COLORS = { brown: [92, 58, 36], darkbrown: [58, 38, 26], blue: [70, 120, 210], green: [56, 140, 72], hazel: [140, 104, 52], gray: [110, 124, 138], violet: [110, 84, 170] };
const MOODS = { vivid: 3, pastel: 2, earthy: 2, cool: 2, warm: 2, street: 2, mono: 0.6, neon: 0.5, dark: 0.6 };

function moodTop(r, mood, h) {
  const j = (a, b) => a + (b - a) * r();
  switch (mood) {
    case "pastel":
      return hslToRgb(h, j(0.5, 0.72), j(0.74, 0.84));
    case "earthy": {
      const hh = pickW(r, [[j(18, 48), 3], [j(70, 110), 2], [j(180, 200), 1], [j(340, 360), 1]]);
      return hslToRgb(hh, j(0.26, 0.44), j(0.34, 0.5));
    }
    case "cool":
      return hslToRgb(j(170, 285), j(0.45, 0.7), j(0.36, 0.56));
    case "warm":
      return hslToRgb(pickW(r, [[j(-18, 48), 1]]), j(0.58, 0.8), j(0.46, 0.58));
    case "street":
      return pickW(r, [[[34, 36, 40], 3], [[236, 236, 232], 2], [[120, 126, 136], 2], [hslToRgb(h, 0.35, 0.32), 2]]);
    case "mono":
      return pickW(r, [[[30, 32, 36], 1], [[240, 240, 236], 1], [[128, 132, 140], 1]]);
    case "neon":
      return hslToRgb(h, 1, j(0.5, 0.58));
    case "dark":
      return hslToRgb(h, j(0.2, 0.42), j(0.16, 0.26));
    default:
      return hslToRgb(h, j(0.6, 0.82), j(0.44, 0.56));
  }
}

const SKIN_WEIGHTS = {
  roblox: { classic: 1.4, pale: 1, light: 1.4, medium: 1.2, tan: 1, olive: 0.6, brown: 1, dark: 0.8 },
  lego: { classic: 6, light: 0.8, medium: 0.6, tan: 0.5, brown: 0.5, dark: 0.4 },
  minecraft: { pale: 1, light: 1.4, medium: 1.2, tan: 1, olive: 0.6, brown: 1, dark: 0.8 }
};
const LEGO_SKIN = { classic: [254, 205, 22], light: [246, 215, 179], medium: [228, 173, 128], tan: [204, 142, 105], brown: [160, 95, 53], dark: [96, 56, 36] };

/** Skin colour of a tone on a platform (LEGO yellow and nougat tones differ from the others). */
export function skinOf(tone, platform) {
  if (platform === "lego") return LEGO_SKIN[tone] || SKIN_TONES[tone] || LEGO_SKIN.classic;
  if (tone === "classic") return platform === "minecraft" ? SKIN_TONES.light : SKIN_TONES.classic;
  return SKIN_TONES[tone] || SKIN_TONES.light;
}

/**
 * A complete, harmonious look from a seed. opts.platform ("roblox" | "lego" | "minecraft") picks
 * skin tones; opts.mood steers the palette; opts.anchor (a given top colour) sets the base hue so
 * the generated pants, shoes and accent go with it.
 */
export function autoLook(seed, opts = {}) {
  const r = rng(hashSeed(seed, "look"));
  const platform = opts.platform || "roblox";
  const mood = opts.mood || pickW(r, MOODS);
  const anchor = Array.isArray(opts.anchor) ? opts.anchor : null;
  let h = anchor ? rgbToHsl(anchor)[0] : r() * 360;
  const top = anchor || moodTop(r, mood, h);
  if (!anchor) h = rgbToHsl(top)[0];
  const [, ts, tl] = rgbToHsl(top);
  const j = (a, b) => a + (b - a) * r();

  let pants;
  if (mood === "street" || mood === "mono" || mood === "neon" || mood === "dark") {
    pants = pickW(r, [[NEUTRAL_PANTS.black, 3], [NEUTRAL_PANTS.charcoal, 2], [NEUTRAL_PANTS.darkdenim, 2], [NEUTRAL_PANTS.white, mood === "mono" ? 2 : 0.3]]);
  } else if (r() < 0.58) {
    const neutral = mood === "pastel"
      ? [[NEUTRAL_PANTS.cream, 2], [NEUTRAL_PANTS.white, 1.5], [NEUTRAL_PANTS.denim, 2], [NEUTRAL_PANTS.khaki, 1]]
      : mood === "earthy"
      ? [[NEUTRAL_PANTS.khaki, 2], [NEUTRAL_PANTS.brown, 2], [NEUTRAL_PANTS.olive, 1.5], [NEUTRAL_PANTS.charcoal, 1], [NEUTRAL_PANTS.cream, 1]]
      : [[NEUTRAL_PANTS.denim, 3], [NEUTRAL_PANTS.darkdenim, 2], [NEUTRAL_PANTS.charcoal, 2], [NEUTRAL_PANTS.black, 1.5], [NEUTRAL_PANTS.khaki, 1], [NEUTRAL_PANTS.gray, 1]];
    pants = pickW(r, neutral);
  } else {
    const dh = pickW(r, [[180, 2], [150, 1], [210, 1], [32, 1], [-32, 1]]);
    pants = hslToRgb(h + dh, ts * j(0.45, 0.7), mood === "pastel" ? j(0.6, 0.72) : j(0.22, 0.34));
  }
  if (colorDistance(pants, top) < 18) pants = tl > 0.5 ? NEUTRAL_PANTS.charcoal : NEUTRAL_PANTS.cream;

  const accent = mood === "mono" ? [200, 204, 210] : hslToRgb(h + pickW(r, [[180, 3], [150, 1], [210, 1], [120, 1]]), mood === "pastel" ? 0.55 : 0.75, mood === "pastel" ? 0.78 : 0.56);
  const shoes = r() < 0.16 ? accent : pickW(r, Object.entries(SHOES).map(([, c], i) => [c, [3, 2, 1.2, 1, 0.8][i]]));

  const dyed = r() < (mood === "pastel" || mood === "neon" || mood === "vivid" ? 0.3 : 0.12);
  const hairKey = dyed
    ? pickW(r, { pink: 2, blue: 1.5, teal: 1, purple: 1.5, mint: 1, red: 1 })
    : pickW(r, { black: 2.2, darkbrown: 2.2, brown: 1.8, lightbrown: 0.8, auburn: 0.6, ginger: 0.8, blonde: 1.2, platinum: 0.25, gray: 0.2 });
  const hair = HAIR_COLORS[hairKey];
  const hairStyle = pickW(r, { short: 2, messy: 2, spiky: 1, curly: 1.4, long: 1.4, bob: 1.2, ponytail: 1.4, pigtails: 0.6, bun: 0.9, side_part: 1.2, buzz: 0.6, bald: 0.15 });
  const skinTone = pickW(r, SKIN_WEIGHTS[platform] || SKIN_WEIGHTS.roblox);
  const skin = skinOf(skinTone, platform);
  const topStyle = pickW(r, { hoodie: 2.2, tee: 2.4, jacket: 1.4, sweater: 1.2, shirt: 1.1, jersey: 0.6, tank: 0.4, dress: 0.4, coat: 0.5, suit: 0.3 });
  let pantsStyle = pants === NEUTRAL_PANTS.denim || pants === NEUTRAL_PANTS.darkdenim ? "jeans" : pickW(r, { pants: 6, shorts: 1.4, skirt: 0.8, overalls: topStyle === "tee" || topStyle === "shirt" ? 1 : 0 });
  if (topStyle === "dress") pantsStyle = "skirt";
  const pattern = pickW(r, { plain: 8, stripes: 1.3, star: 0.4, heart: 0.4, plaid: topStyle === "shirt" ? 1.2 : 0.2 });
  const features = [];
  if (r() < 0.14) features.push("glasses");
  else if (r() < 0.04) features.push("sunglasses");
  if (r() < 0.1) features.push("freckles");
  if (r() < 0.12) features.push("blush");
  else if (r() < 0.08) features.push(r() < 0.7 ? "beard" : "mustache");
  const hat = r() < 0.2 ? pickW(r, { cap: 4, beanie: 3, headphones: 2, crown: 0.5, tophat: 0.5, bow: 0.8 }) : null;
  const hatColor = hat ? (r() < 0.5 ? accent : shiftHue(top, 180, 0.9, 0.85)) : null;
  const eyes = pickW(r, Object.entries(EYE_COLORS).map(([, c], i) => [c, [3, 2, 1.6, 1.2, 1, 0.6, 0.4][i]]));
  const look = {
    top, topStyle, pattern, accent, pants, pantsStyle, shoes, hair, hairStyle, skin, skinTone, eyes, hat, hatColor, features, mood, given: []
  };
  if (topStyle === "dress") look.pants = top;
  return look;
}

/** Keep everything the partial look names and fill the rest from autoLook, built around it. */
export function completeLook(partial = {}, seed = 0, opts = {}) {
  const p = partial && typeof partial === "object" ? partial : {};
  const auto = autoLook(seed, { ...opts, mood: p.mood || opts.mood, anchor: p.top || null });
  const out = { ...auto, given: [...(p.given || [])] };
  for (const [k, v] of Object.entries(p)) {
    if (k === "given" || v === undefined || v === null) continue;
    if (k === "features") continue;
    out[k] = v;
  }
  out.features = p.features && p.features.length ? p.features.slice() : auto.features;
  if (p.topStyle === "dress" && !(p.given || []).includes("pants")) {
    out.pants = out.top;
    out.pantsStyle = "skirt";
  }
  if (p.pantsStyle && !(p.given || []).includes("pants") && p.pantsStyle === "jeans") out.pants = LOOK_COLORS.denim;
  if ((p.features || []).includes("beard") || (p.features || []).includes("mustache")) out.features = out.features.filter((f) => f !== "blush");
  return out;
}

// ---------- the cast ----------
const AUTO_THEMES = new Set(["auto", "random", "?", "any", "随机", "自动"]);

/** True when a theme / archetype word asks for a generated look. */
export function isAutoTheme(t) {
  return AUTO_THEMES.has(String(t || "").trim().toLowerCase());
}

/** "noob~2" -> { theme: "noob", variant: 2 }. */
export function splitVariant(theme) {
  const m = String(theme || "").match(/^(.*?)~(\d+)$/);
  return m ? { theme: m[1], variant: Number(m[2]) } : { theme: String(theme || ""), variant: 0 };
}

/** Episode-wide seed: spec.lookSeed if set, else the title, so each episode dresses differently. */
export function episodeLookSeed(spec = {}) {
  if (spec.lookSeed !== undefined && spec.lookSeed !== null && spec.lookSeed !== "") return String(spec.lookSeed);
  const t = spec.title;
  return typeof t === "string" ? t : t && typeof t === "object" ? String(t.en || t.zh || "") : "";
}

/**
 * Looks for a whole cast: [{ mode: "auto" | "partial" | "variant", look, variant } | null] per
 * member, in order. A member is "auto" when its theme / archetype is auto (or its look text
 * says "auto"/"随机"); "partial" when it has look text over a preset; "variant" for "preset~n".
 * Generated looks are kept apart: a top too close to another member's top (or to
 * opts.topOf(i), a preset's own top) rotates in hue, and two generated members never share a
 * hairstyle and hair colour.
 */
export function resolveCastLooks(cast = [], opts = {}) {
  const platform = opts.platform || "roblox";
  const seed = opts.seed ?? "";
  const list = (Array.isArray(cast) ? cast : []).map((c, i) => {
    if (!c || typeof c !== "object") return null;
    const vis = c.visualDNA && typeof c.visualDNA === "object" ? c.visualDNA : {};
    const themeRaw = vis.theme3d || c.theme3d || c.theme || c.skin || vis.archetype || c.archetype || "";
    const { variant: themeVariant } = splitVariant(themeRaw);
    const variant = Number(c.variant ?? vis.variant) || themeVariant;
    const lookRaw = c.look ?? vis.look;
    const parsed = typeof lookRaw === "string" && lookRaw.trim() ? parseLook(lookRaw) : lookRaw && typeof lookRaw === "object" ? normalizeLook(lookRaw) : null;
    const auto = isAutoTheme(splitVariant(themeRaw).theme) || isAutoTheme(c.archetype) || isAutoTheme(vis.archetype) || (parsed && parsed.auto);
    const s = hashSeed(seed, c.id || i, c.name || "");
    if (auto) return { mode: "auto", look: completeLook(parsed || {}, s, { platform, mood: opts.mood }), variant: 0, seed: s };
    if (parsed && Object.keys(parsed).some((k) => k !== "given" && k !== "auto")) return { mode: "partial", look: parsed, variant, seed: s };
    if (variant) return { mode: "variant", look: null, variant, seed: s };
    return null;
  });
  // Keep generated members apart from everyone else.
  const topAt = (i) => {
    const e = list[i];
    if (e && e.look && e.look.top) return e.look.top;
    return typeof opts.topOf === "function" ? opts.topOf(i) : null;
  };
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e || e.mode !== "auto") continue;
    const L = e.look;
    if (!(L.given || []).includes("top")) {
      for (let k = 0; k < 8; k++) {
        const near = list.some((_, j) => j !== i && (j < i || !list[j] || list[j].mode !== "auto") && topAt(j) && colorDistance(topAt(j), L.top) < 26);
        if (!near) break;
        const was = L.top;
        L.top = shiftHue(was, 137.508, 1, k % 2 ? 0.86 : 1.12);
        if (L.topStyle === "dress") L.pants = L.top;
        if (colorDistance(L.pants, L.top) < 18) L.pants = rgbToHsl(L.top)[2] > 0.5 ? NEUTRAL_PANTS.charcoal : NEUTRAL_PANTS.cream;
      }
    }
    for (let j = 0; j < i; j++) {
      const o = list[j];
      if (!o || o.mode !== "auto") continue;
      if (o.look.hairStyle === L.hairStyle && colorDistance(o.look.hair, L.hair) < 20 && !(L.given || []).includes("hairStyle")) {
        const pool = HAIR_STYLES.filter((h) => h !== "bald" && !list.some((x) => x && x.look && x.look.hairStyle === h));
        L.hairStyle = pool.length ? pool[e.seed % pool.length] : L.hairStyle;
      }
    }
  }
  return list;
}

// ---------- words back out ----------
export function nearestColorName(rgb, lang = "en") {
  if (!Array.isArray(rgb)) return "";
  let best = "gray";
  let bestD = Infinity;
  for (const k of DESCRIBE_COLORS) {
    const d = colorDistance(rgb, LOOK_COLORS[k]);
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  }
  return lang === "zh" ? COLOR_NAMES_ZH[best] || best : COLOR_NAMES_EN[best] || best;
}

const TOP_ZH = { hoodie: "卫衣", tee: "T恤", shirt: "衬衫", jacket: "夹克", sweater: "毛衣", tank: "背心", dress: "连衣裙", suit: "西装", coat: "大衣", jersey: "球衣", tunic: "长衫" };
const PANTS_ZH = { jeans: "牛仔裤", pants: "长裤", shorts: "短裤", skirt: "短裙", overalls: "背带裤" };
const HAIR_ZH = { bald: "光头", buzz: "寸头", short: "短发", messy: "乱发", spiky: "刺猬头", curly: "卷发", long: "长发", bob: "波波头", ponytail: "马尾", pigtails: "双马尾", bun: "丸子头", side_part: "侧分头" };
const HAT_ZH = { cap: "鸭舌帽", beanie: "毛线帽", crown: "皇冠", hardhat: "安全帽", tophat: "礼帽", headphones: "耳机", chef: "厨师帽", bow: "蝴蝶结" };
const FEAT_ZH = { glasses: "戴眼镜", sunglasses: "戴墨镜", beard: "留胡子", mustache: "小胡子", freckles: "雀斑", blush: "腮红" };
const SKIN_ZH = { pale: "白皙皮肤", light: "浅肤色", medium: "自然肤色", tan: "小麦色皮肤", olive: "橄榄色皮肤", brown: "棕色皮肤", dark: "深肤色", classic: "经典黄色皮肤", zombie: "绿色僵尸皮肤" };
const SKIN_EN = { pale: "fair skin", light: "light skin", medium: "medium skin", tan: "tan skin", olive: "olive skin", brown: "brown skin", dark: "dark skin", classic: "classic yellow skin", zombie: "green zombie skin" };
const COLOR_NAMES_EN = { sky: "sky blue", hotpink: "hot pink", forest: "forest green", royal: "royal blue", charcoal: "charcoal gray" };
const PATTERN_ZH = { stripes: "条纹", plaid: "格子", star: "星星图案", heart: "爱心图案" };

/** "red striped hoodie, denim jeans, white sneakers, curly black hair, glasses" (or Chinese). */
export function describeLook(look, lang = "en") {
  if (!look || typeof look !== "object") return "";
  const zh = lang === "zh";
  const c = (rgb) => nearestColorName(rgb, lang);
  const bits = [];
  const pat = look.pattern && look.pattern !== "plain" ? look.pattern : "";
  if (look.top || look.topStyle) {
    const st = look.topStyle || "";
    const tc = look.top ? c(look.top) : "";
    const under = OUTER.has(st) && look.accent && (look.given || []).includes("accent") ? look.accent : null;
    bits.push(zh ? `${tc ? `${tc}色` : ""}${PATTERN_ZH[pat] || ""}${TOP_ZH[st] || "上衣"}${under ? `（内搭${c(under)}色）` : ""}` : `${[tc, pat ? (pat === "stripes" ? "striped" : pat) : "", st === "tee" ? "t-shirt" : st || "top"].filter(Boolean).join(" ")}${under ? ` over a ${c(under)} top` : ""}`);
  }
  if ((look.pants || look.pantsStyle) && look.topStyle !== "dress") {
    const ps = look.pantsStyle || "pants";
    const pc = look.pants ? c(look.pants) : "";
    bits.push(zh ? (ps === "jeans" ? "牛仔裤" : `${pc ? `${pc}色` : ""}${PANTS_ZH[ps] || "长裤"}`) : ps === "jeans" ? "denim jeans" : [pc, ps].filter(Boolean).join(" "));
  }
  if (look.shoes) bits.push(zh ? `${c(look.shoes)}色鞋` : `${c(look.shoes)} shoes`);
  if (look.hairStyle === "bald") bits.push(zh ? "光头" : "bald");
  else if (look.hair || look.hairStyle) {
    const hs = look.hairStyle || "";
    const col = look.hair ? `${c(look.hair)} ` : "";
    const en = ["ponytail", "pigtails", "bun"].includes(hs) ? `${col}hair in a ${hs === "pigtails" ? "pair of pigtails" : hs}` : hs === "side_part" ? `${col}hair with a side part` : hs === "buzz" ? `${col}buzz cut` : `${hs ? `${hs} ` : ""}${col}hair`;
    bits.push(zh ? `${look.hair ? `${c(look.hair)}色` : ""}${HAIR_ZH[hs] || "头发"}` : en);
  }
  if (look.hat) bits.push(zh ? `${look.hatColor ? `${c(look.hatColor)}色` : ""}${HAT_ZH[look.hat] || look.hat}` : `${look.hatColor ? `${c(look.hatColor)} ` : ""}${look.hat === "tophat" ? "top hat" : look.hat === "hardhat" ? "hard hat" : look.hat === "chef" ? "chef hat" : look.hat}`);
  if (look.skin && (look.given || []).includes("skin")) {
    let tone = look.skinTone;
    if (!tone) {
      let bestD = Infinity;
      for (const [k, v] of Object.entries(SKIN_TONES)) {
        const d = colorDistance(v, look.skin);
        if (d < bestD) {
          bestD = d;
          tone = k;
        }
      }
    }
    bits.push(zh ? SKIN_ZH[tone] || "肤色" : SKIN_EN[tone] || "skin");
  }
  for (const f of look.features || []) bits.push(zh ? FEAT_ZH[f] || f : f);
  if (look.build === "kid") bits.push(zh ? "小个子" : "kid-sized");
  return bits.join(zh ? "、" : ", ");
}
