#!/usr/bin/env node
/**
 * shot_compiler.mjs
 * Zero-dependency CLI storyboard planner and acting-first prompt compiler for 9:16
 * LEGO-style brickfilm stop-motion short videos — featuring 6 authentic AFOL / LEGO
 * community templates plus custom declarative JSON episode compilation.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildMinifigSpec, NEGATIVE_PROMPT_EN, NEGATIVE_PROMPT_ZH } from "./minifig_spec.mjs";

export const ACTING_ANCHORS = {
  "punchy-celebration": {
    en: "punchy brickfilm stop-motion celebration beat on 12fps twos, one readable triumph instant, pupils tracking the brick prize, raised asymmetrical brows, curved arms raising C-claws overhead, readable without dialogue",
    zh: "高张力乐高定格动画庆祝瞬间（12fps拍二节奏）：单一清晰胜利读点，瞳孔锁定积木战利品，挑眉高举双侧C型爪，遮住对白秒懂"
  },
  "deadpan-misunderstanding": {
    en: "deadpan brickfilm stop-motion contrast still on 12fps twos, flat horizontal Deadpan (-_-) calm beside chaos, pupils tracking the absurd trigger, entire gag readable without dialogue",
    zh: "冷面乐高定格反差瞬间：混乱旁保持死鱼眼(-_-)淡定不动，瞳孔锁定荒诞触发源，无需字幕即可秒懂笑点"
  },
  "guilty-glance": {
    en: "guilty brickfilm micro-acting beat on 12fps twos, trapezoid torso angled away while pupils dart sideways to track the trigger brick, asymmetrical eyebrows, instant subtext without dialogue",
    zh: "心虚偷瞄乐高定格瞬间：梯形躯干侧转而瞳孔斜瞄关键积木道具，高低眉不对称，半秒读出小心思"
  },
  "overconfident-reveal": {
    en: "overconfident brickfilm setup beat on 12fps twos, forward-leaning trapezoid torso, cheeky smirk brow, key brick prop clipped cleanly inside a camera-facing C-claw, readable without dialogue",
    zh: "自信亮牌积木喜剧瞬间：梯形躯干前倾，挑眉坏笑，关键道具卡扣在朝向镜头的C型爪中清晰展示，无需台词即懂"
  },
  "competitive-hesitation": {
    en: "punchy brickfilm decision instant on 12fps twos, pupils tracking the contested brick target, asymmetrical eyebrows, forward-leaning trapezoid torso with feet still planted on baseplate studs, readable without dialogue",
    zh: "乐高定格抉择蓄力瞬间：瞳孔死盯争夺目标，高低眉不对称，身体前倾但双脚仍扣在凸粒底板上，半秒读懂下一秒要冲刺"
  },
  "frozen-realization": {
    en: "punchy brickfilm reaction still on 12fps twos, rigid trapezoid torso recoiled 10 degrees, wide O_O eyes with pupils locked on the disaster cause, readable without dialogue",
    zh: "乐高定格石化反应瞬间：梯形躯干刚性后仰10度，震惊圆圈眼(O_O)瞳孔死锁翻车源头，遮住对白也能秒懂"
  }
};

export const VALID_INTERACTION_INTENTS = new Set(["clip", "hold", "present", "tap", "slam", "point", "snap", "drop", "receive"]);

const ENGINE_PROFILES = {
  local3d: { nativeClipSeconds: 4.0, label: "Local 3D Brickfilm Engine (render_preview.mjs)" },
  kling: { nativeClipSeconds: 5.0, label: "Kling I2V (5s native -> trim to beat)" },
  seedance: { nativeClipSeconds: 5.0, label: "Seedance / Jimeng First+Last Frame I2V" },
  hailuo: { nativeClipSeconds: 6.0, label: "Hailuo Director I2V (6s native -> trim to beat)" },
  wan: { nativeClipSeconds: 5.0, label: "Wan 2.6 I2V (5s native -> trim to beat)" },
  sora: { nativeClipSeconds: 5.0, label: "Sora Stop-Motion Brickfilm I2V (5s native)" },
  runway: { nativeClipSeconds: 5.0, label: "Runway Gen-4 I2V (5s native -> trim to beat)" }
};

export const TEMPLATES = {
  "dont-push-cat": {
    titleZh: "《别推》橘猫与心形咖啡杯（6镜正反打）",
    titleEn: "Don't Push: Orange LEGO Cat vs. Heart Mug (6-Shot)",
    defaultRig: "classic-minifig",
    defaultMaterial: "stopmotion-studio",
    subjectEn: "a glossy teal-hoodie LEGO-style minifigure with swept brown molded ABS hair, yellow C-shaped claw hands, and charcoal T-hip legs, opposite a glossy molded orange tabby LEGO cat with white chest oval and expressive green eyes",
    subjectZh: "高光青色连帽卫衣乐高人仔（深棕注塑偏分假发、黄C型夹爪手、深灰双腿），对手戏搭档为高光注塑橘白条纹乐高橘猫（绿豆眼可切换半眯挑衅眼）",
    shots: [
      {
        role: "01 · Macro Trigger / 橘猫盯杯",
        durationSec: 2.2,
        actionEn: "the molded orange LEGO cat sits on the sunlit honey-wood desk edge beside a white red-heart brick mug and lifts one cream-tipped front paw subtly toward it",
        actionZh: "注塑高光橘猫端坐在暖阳照射的木书桌边缘，紧挨白色红心积木咖啡杯，悄悄抬起一只白尖前爪",
        faceEn: "wide innocent pad-printed green cat eyes staring straight into the lens",
        faceZh: "纯平2D移印无辜大绿眼直视镜头",
        cameraEn: "Tight 50mm f/2.8 macro close-up framing cat and heart mug with soft backlit sunlit window bokeh behind",
        cameraZh: "50mm f/2.8紧凑微距特写框入橘猫与红心杯，背景为柔和暖阳窗景虚化",
        hailuoTag: "[Push in]",
        sfx: "轻柔桌面寂静 + 塑料猫爪轻抬",
        caption: ""
      },
      {
        role: "02 · Reverse ECU / 主人斜眼紧盯",
        durationSec: 1.6,
        actionEn: "reverse close-up of the teal-hoodie owner turning its cylindrical yellow head slightly while holding dead suspicious eye-line contact across the desk",
        actionZh: "正反打大特写切到青卫衣主人，黄色圆柱头微转、高低眉斜眼死盯桌边橘猫",
        faceEn: "pad-printed suspicious narrowed squinting eyes with pupils darting right and asymmetrical eyebrows",
        faceZh: "纯平2D移印高低眉斜眼警惕眯视（瞳孔右锁）",
        cameraEn: "Extreme close-up reaction shot (face filling 55% of vertical frame), warm window rim light",
        cameraZh: "面部占画面过半的大特写反应镜头，暖阳轮廓光勾勒头肩",
        hailuoTag: "[Static shot]",
        sfx: "轻脆塑料转轴停顿声",
        caption: "别动……"
      },
      {
        role: "03 · Subversive Push / 半眯眼推杯",
        durationSec: 1.7,
        actionEn: "maintaining unbroken eye contact with the camera, the orange LEGO cat extends its front paw horizontally to tip the white heart mug over the desk edge",
        actionZh: "橘猫全程死盯镜头不移开目光，伸直前爪把白色红心杯稳稳推向桌沿倾倒",
        faceEn: "half-lidded smug flat-eyelid green cat eyes radiating pure feline defiance",
        faceZh: "切换为半眯平眼睑挑衅绿眼，眼神写满「我就推」",
        cameraEn: "Tight macro prop insert locking onto the paw-to-mug push contact",
        cameraZh: "紧凑微距道具特写死锁猫爪推杯瞬间",
        hailuoTag: "[Static shot]",
        sfx: "塑料杯沿刮桌清脆声",
        caption: "别推。"
      },
      {
        role: "04 · Wide Slapstick / 飞身救杯",
        durationSec: 3.5,
        actionEn: "in a wide 3/4 sunlit room shot, the teal-hoodie owner dives horizontally through the air over the honey desk and catches the falling heart mug cleanly in its right C-claw",
        actionZh: "切回3/4房间大全景，青卫衣主人腾空水平飞扑跃过木书桌，右黄C型爪凌空接住下坠红心杯",
        faceEn: "panicked wide eyes switching to triumphant grin upon landing",
        faceZh: "惊恐圆眼落地瞬间切换为得意露齿笑",
        cameraEn: "Wide 3/4 room master shot showing sunlit window, desk, coral rug, and laptop",
        cameraZh: "3/4暖阳房间全景收入书桌、珊瑚色圆地毯、笔记本与飞扑轨迹",
        hailuoTag: "[Pan right]",
        sfx: "呼啸飞扑声 + 塑料清脆接杯咔嗒",
        caption: "接住了！"
      },
      {
        role: "05 · Twist ECU / 电脑不行!!",
        durationSec: 2.5,
        actionEn: "holding the rescued white heart mug triumphantly high in its right C-claw, the owner freezes in horror realizing the cat is now eyeing the laptop on the desk",
        actionZh: "主人高举救下的红心杯正要松口气，突然眼神僵住——发现橘猫盯上了桌上的笔记本电脑",
        faceEn: "extreme wide shocked O_O ring eyes, worried brows, and open gasp mouth",
        faceZh: "极度震惊圆圈眼(O_O)、八字眉与张嘴惨叫",
        cameraEn: "Extreme close-up snap push-in isolating the terrified yellow face and raised heart mug",
        cameraZh: "极速推镜大特写锁定惊恐黄脸与高举红心杯",
        hailuoTag: "[Push in, Shake]",
        sfx: "悬疑急停重音",
        caption: "那个不行——"
      },
      {
        role: "06 · Smash Cut Payoff / 黑场→坠地",
        durationSec: 3.5,
        actionEn: "after a crisp 0.6s smash-cut to black with a plastic crash sound, the wide room returns revealing the gray laptop crashed on the floor beside the deadpan owner while the orange cat sits innocently on the desk",
        actionZh: "0.6秒干脆切黑伴随塑料摔地巨响后切回全景：灰笔记本翻倒在地，主人手举咖啡杯死鱼眼石化，橘猫在桌上无辜端坐",
        faceEn: "resigned Deadpan (-_-) eyes under worried brows on the owner; wide innocent eyes on the cat",
        faceZh: "主人八字眉配死鱼眼(-_-)生无可恋，橘猫恢复无辜大眼",
        cameraEn: "Locked-off wide master room payoff with floating title card",
        cameraZh: "固定全景定格收尾并浮现片名《别推》",
        hailuoTag: "[Static shot]",
        sfx: "黑场塑料重摔咔啦声 + 寂静余韵",
        caption: "《别推》"
      }
    ]
  },
  "rainy-night-umbrella": {
    titleZh: "雨夜，他把伞留给了陌生人",
    titleEn: "Rainy Night: Leaving the Brick Umbrella for a Stranger",
    defaultRig: "classic-minifig",
    defaultMaterial: "trans-neon-brick",
    subjectEn: "two glossy ABS LEGO-style minifigures on a dark wet studded city baseplate under falling rain streaks and glowing warm amber city bokeh lights, sharing a translucent warm-striped brick umbrella",
    subjectZh: "两位高光ABS乐高人仔立于雨夜深色凸粒街面，背景为暖金色与冷蓝色圆形城市焦外光斑及斜落雨丝，共撑一把透明条纹积木雨伞",
    shots: [
      {
        role: "01 · Hook / 雨夜独等",
        actionEn: "the red-hoodie minifigure huddles under the dark bus-stop bar as rain streaks fall past glowing warm-amber city bokeh discs",
        actionZh: "穿红卫衣的乐高人仔独自站在雨夜候车棚下，暖金焦外光斑与细密雨丝斜落",
        faceEn: "flat 2D pad-printed sleepy worried eyes glancing out at the rain",
        faceZh: "纯平2D移印委屈微垂睡眼望向雨幕",
        cameraEn: "50mm f/2.8 macro medium shot with deep cinematic warm-gold bokeh behind",
        cameraZh: "50mm f/2.8微距中景配深邃暖金圆形焦外光斑",
        hailuoTag: "[Push in]",
        sfx: "柔和雨夜滴答声",
        caption: "雨越下越大…"
      },
      {
        role: "02 · Arrival / 陌生人递伞",
        actionEn: "the teal-hoodie stranger steps smoothly into frame holding a translucent amber-and-white striped brick umbrella clipped in its left C-claw over them both",
        actionZh: "穿青卫衣的陌生人走入画幅，左C型爪稳稳撑起半透明暖黄条纹积木伞遮住两人头顶",
        faceEn: "surprised wide eyes on red-hoodie; warm classic smile on teal stranger",
        faceZh: "红卫衣惊喜瞪眼，青卫衣露出温暖微笑",
        cameraEn: "Macro two-shot holding warm amber umbrella key light against cool blue night rim",
        cameraZh: "双人微距中景以伞下暖光对撞冷蓝雨夜轮廓光",
        hailuoTag: "[Static shot]",
        sfx: "清脆伞骨咔嗒撑开音",
        caption: "进来躲会儿雨"
      },
      {
        role: "03 · Close-Up / 伞下相视一笑",
        actionEn: "in a tight warm macro close-up beneath the striped brick canopy, both minifigures turn their cylindrical heads slightly to share a gentle smile",
        actionZh: "镜头推近至伞下双人近景特写，两人微转圆柱头在暖金光斑前相视一笑",
        faceEn: "warm pad-printed Classic Smiles (:)) with directional pupils meeting each other",
        faceZh: "纯平2D移印温暖微笑(:))四目相对",
        cameraEn: "Tight cinematic macro two-shot with glowing golden bokeh circles filling background",
        cameraZh: "电影感双人近景特写，满屏暖金焦外光斑",
        hailuoTag: "[Push in]",
        sfx: "轻柔温暖钢琴和弦",
        caption: "谢谢你。"
      },
      {
        role: "04 · Payoff / 把伞留给你",
        actionEn: "the teal stranger clips the umbrella bar cleanly into the red minifigure's right C-claw and jogs cheerfully into the rain waving back",
        actionZh: "青卫衣把积木雨伞杆稳稳卡进红卫衣右C型爪，挥手轻快跑入雨幕之中",
        faceEn: "touched beaming smile on red-hoodie watching the departing stranger",
        faceZh: "红卫衣露出被治愈的灿烂微笑目送远去",
        cameraEn: "Gentle macro pull-back framing the glowing umbrella under rain streaks",
        cameraZh: "微距轻拉远定格雨幕中的温暖积木雨伞",
        hailuoTag: "[Pull out]",
        sfx: "雨声渐柔 + 治愈叮咚余音",
        caption: "伞留给你！"
      }
    ]
  },
  "moon-flower-astronaut": {
    titleZh: "宇航员在月球上种出一朵花",
    titleEn: "Astronaut Planting a Brick Flower Under Earth-Rise",
    defaultRig: "classic-minifig",
    defaultMaterial: "trans-neon-brick",
    subjectEn: "a glossy white Classic Space LEGO astronaut minifigure with open-face helmet, twin oxygen air tanks, and yellow C-shaped claw hands on dark gray lunar crater studs beneath a soft-bokeh blue-and-green Earth rising in pitch-black starry space",
    subjectZh: "纯白复古高光ABS乐高宇航员人仔（开口头盔、双联氧气瓶、黄C型夹爪手），立于深灰月面凸粒陨石坑，漆黑星空右上方悬挂柔和虚化的蔚蓝地球",
    shots: [
      {
        role: "01 · Discovery / 月面发现嫩芽",
        actionEn: "stands on dark gray studded lunar terrain holding a bright magenta brick flower in its right C-claw while spotting a lone green 3-leaf stem sprout",
        actionZh: "白头盔宇航员立于漆黑星海与地出奇观下的月面凸粒，右C型爪轻托洋红积木花，惊喜发现月面长出一株绿叶茎",
        faceEn: "pad-printed amazed O_O eyes inside the white open helmet looking down at the stem",
        faceZh: "白色头盔内移印惊喜大眼望向脚下绿茎",
        cameraEn: "Heroic lunar macro shot with glowing soft-bokeh Earth suspended upper-right",
        cameraZh: "月面微距英雄构图，右上方蔚蓝地球柔和虚化悬挂",
        hailuoTag: "[Push in]",
        sfx: "深空静谧星光叮声",
        caption: "月球上有嫩芽？"
      },
      {
        role: "02 · Macro Snap / 轻扣花瓣",
        actionEn: "leans gently forward on hinged white legs and clicks the 5-petal magenta brick flower squarely onto the green stem with its yellow C-claw",
        actionZh: "宇航员轻身前倾，用黄色C型爪将五瓣洋红积木花与明黄花芯轻脆扣上月面绿茎",
        faceEn: "warm gentle Classic Smile (:)) tracking the flower click",
        faceZh: "温柔经典微笑(:))专注盯住扣合瞬间",
        cameraEn: "Tight macro close-up isolating the yellow C-claw snapping the magenta brick flower",
        cameraZh: "超近微距特写聚焦黄C型爪轻扣洋红积木花",
        hailuoTag: "[Static shot]",
        sfx: "清脆温柔ABS卡扣声 (Click)",
        caption: "轻轻扣上……"
      },
      {
        role: "03 · Bloom / 微光绽放",
        actionEn: "steps back in awe as four glowing translucent yellow sparkle studs orbit gently around the blooming magenta lunar brick flower",
        actionZh: "宇航员惊喜后退半步，四颗发光透明黄星光圆粒环绕绽放的月球积木花轻柔漂浮",
        faceEn: "radiant Big Grin (:D) illuminated by the glowing petals",
        faceZh: "洋溢幸福的露齿大笑(:D)",
        cameraEn: "Medium lunar shot balancing glowing flower foreground and starry Earth background",
        cameraZh: "中景平衡前景发光积木花与远景璀璨地球",
        hailuoTag: "[Pull out]",
        sfx: "梦幻星光和弦叮咚声",
        caption: "开花了！"
      },
      {
        role: "04 · Payoff / 地出星空合影",
        actionEn: "raises both curved white arms overhead in pure lunar joy beside the vivid magenta brick flower under the rising blue-and-green Earth",
        actionZh: "宇航员在鲜艳洋红积木花旁高举双臂欢呼起跳，漆黑星空中蔚蓝地球静静照耀",
        faceEn: "beaming Big Grin (:D) facing camera",
        faceZh: "面向镜头绽放灿烂笑容(:D)",
        cameraEn: "Wide poetic lunar lock-off framing astronaut, brick flower, crater studs, and Earth",
        cameraZh: "诗意月面全景定格宇航员、积木花与地出奇观",
        hailuoTag: "[Static shot]",
        sfx: "温暖管弦胜利尾音",
        caption: "地球，你看！"
      }
    ]
  },
  "stepping-on-a-brick": {
    titleZh: "深夜踩到 2×4 红砖痛击",
    titleEn: "Stepping on a Lone 2x4 Red Brick at 2 AM",
    defaultRig: "classic-minifig",
    defaultMaterial: "stopmotion-studio",
    subjectEn: "a glossy ABS yellow LEGO-style minifigure in blue moon-print pajamas, molded brown swept ABS hairpiece, tapered trapezoidal torso, curved arms with yellow C-shaped claw hands, and T-hip hinged legs",
    subjectZh: "高光ABS黄色乐高人仔（穿蓝月纹睡衣梯形躯干、深棕注塑假发、弯曲手臂配黄C型夹爪手与T型髋部铰链双腿）",
    shots: [
      {
        role: "Hook / 黄金前3秒",
        actionEn: "tiptoes stiffly across a dim moonlit brick wood-tile bedroom floor unaware of a lone glossy red 2x4 studded brick dead ahead",
        actionZh: "在月光微亮的积木木纹卧室地板上以12fps定格节奏踮脚慢行，浑然不知脚前卧着一块亮红色2x4立体凸粒积木",
        faceEn: "flat 2D pad-printed sleepy half-lidded eyes with tiny yawn mouth",
        faceZh: "纯平2D移印半睁困倦睡眼与迷你哈欠嘴",
        cameraEn: "Low floor-level 50mm f/2.8 macro shot putting the glowing red 2x4 brick sharp in the foreground",
        cameraZh: "贴地50mm f/2.8微距镜头将前景亮红2x4积木清晰凸显",
        hailuoTag: "[Push in]",
        sfx: "寂静深夜脚步轻嗒声",
        caption: "凌晨两点摸黑找夜宵…"
      },
      {
        role: "Escalation 1 / 精准踩雷",
        actionEn: "plants its left hinged brick foot squarely onto the raised circular studs of the lone red 2x4 brick and freezes solid",
        actionZh: "左脚铰链积木鞋底不偏不倚重重踩上红色2x4积木顶面的立体圆凸粒，瞬间僵直定格",
        faceEn: "flat 2D pad-printed wide shocked O_O eyes with pupils darting straight down and worried brows",
        faceZh: "纯平2D移印震惊圆圈眼(O_O)瞳孔直盯脚下配八字眉",
        cameraEn: "Extreme low-angle macro snap zoom with crisp impact shake",
        cameraZh: "超低角度微距极速推镜伴随冲击抖动",
        hailuoTag: "[Push in, Shake]",
        sfx: "清脆塑料咔嗒 + 灵魂出窍急停音",
        caption: "全宇宙最痛的 2×4 红砖！"
      },
      {
        role: "Escalation 2 / 痛到升空",
        actionEn: "launches straight upward into mid-air with both curved arms and yellow C-claws flailing overhead as trans-yellow brick pain sparks pop below",
        actionZh: "原地痛到垂直弹射起飞，双侧弯曲手臂与黄C型爪高举乱舞，脚下炸开透明黄积木痛感星粒",
        faceEn: "flat 2D pad-printed streaming waterfall tears (T_T) and screaming mouth",
        faceZh: "纯平2D移印瀑布流泪(T_T)与惨叫张嘴",
        cameraEn: "Dynamic macro tilt-up following the airborne minifigure",
        cameraZh: "动态微距仰拍紧跟升空的乐高人仔",
        hailuoTag: "[Tilt up, Shake]",
        sfx: "弹簧升空音 + 塑料连环咔嗒声",
        caption: "直接痛出大气层！！"
      },
      {
        role: "Payoff & Loop / 躺平宕机",
        actionEn: "flops rigidly face-down onto the tiled floor beside the unscathed red 2x4 brick in classic 12fps stop-motion slapstick",
        actionZh: "直挺挺刚性拍倒在光滑积木地砖上，身旁那块2x4红砖依然毫发无损稳如泰山",
        faceEn: "flat 2D pad-printed KO dizzy crossed eyes (X_X)",
        faceZh: "纯平2D移印眩晕叉叉眼(X_X)宕机表情",
        cameraEn: "High-angle tabletop lock-off showing the invincible red 2x4 brick",
        cameraZh: "高角度桌面固定俯拍展现毫发无损的2x4红砖",
        hailuoTag: "[Static shot]",
        sfx: "积木散落清脆响声 (Clatter!)",
        caption: "暴击 -999 HP，彻底老实"
      }
    ]
  },
  "brick-separator-rescue": {
    titleZh: "橙色起件器神救场：死锁双薄片",
    titleEn: "The Bright Orange Brick Separator Rescue",
    defaultRig: "classic-minifig",
    defaultMaterial: "glossy-abs",
    subjectEn: "a glossy Classic Yellow LEGO-style minifigure with unbranded open hollow top stud, bright red trapezoidal torso, curved red arms with yellow C-shaped claw hands, and royal-blue T-hip dual legs on a green studded baseplate",
    subjectZh: "经典亮黄高光ABS乐高人仔（无刻字中空顶凸粒、亮红梯形躯干、弯曲红臂配黄C型夹爪手、宝蓝T型髋部双腿，立于绿色立体凸粒底板）",
    shots: [
      {
        role: "Hook / 黄金前3秒",
        actionEn: "steps confidently up to a white studded pedestal holding a royal-blue 2x4 plate welded dead-tight underneath a yellow 2x4 plate",
        actionZh: "自信走到白色积木展台前，台上是两块严丝合缝死锁在一起的宝蓝与亮黄2x4薄片",
        faceEn: "flat 2D pad-printed cheeky smirk eyeing the stuck plates",
        faceZh: "纯平2D移印挑眉自信坏笑盯住两块薄片",
        cameraEn: "Macro 50mm f/2.8 push-in highlighting the tight seam between the blue and yellow 2x4 plates",
        cameraZh: "50mm f/2.8微距推近凸显蓝黄2x4薄片严丝合缝的死锁缝隙",
        hailuoTag: "[Push in]",
        sfx: "轻快塑料脚步哒哒声",
        caption: "区区两块 2×4 薄片，徒手拆！"
      },
      {
        role: "Escalation 1 / 徒手崩牙",
        actionEn: "leans forward straining with both yellow C-shaped claw hands vibrating against the stuck plates without budging them a millimeter",
        actionZh: "梯形躯干前倾发力，双侧黄C型夹爪手死死抠住薄片剧烈颤抖，但两块薄片纹丝不动",
        faceEn: "flat 2D pad-printed fierce furrowed brows (>_<) grimacing at the stuck plates",
        faceZh: "纯平2D移印愤怒皱眉(>_<)咬牙使劲表情",
        cameraEn: "Tight macro close-up with rapid stop-motion strain shake",
        cameraZh: "紧凑微距特写伴随发力定格微震",
        hailuoTag: "[Shake, Static shot]",
        sfx: "塑料咯吱紧绷摩擦声",
        caption: "扣得比焊死还紧！！"
      },
      {
        role: "Escalation 2 / 起件器天降",
        actionEn: "stares upward in awe as a heroic Bright Orange Brick Separator descends into frame surrounded by glowing golden 1x1 studs",
        actionZh: "抬头震惊仰望——一把经典亮橙色乐高起件器伴随金色发光圆粒从天而降",
        faceEn: "flat 2D pad-printed wide shocked O_O eyes with raised brows tracking upward",
        faceZh: "纯平2D移印震惊大眼(O_O)配挑眉仰视上方",
        cameraEn: "Heroic warm studio macro shot spotlighting the Bright Orange Brick Separator",
        cameraZh: "暖光摄影棚英雄微距机位聚焦天降橙色起件器",
        hailuoTag: "[Tilt down]",
        sfx: "圣光和弦叮咚声 (Chime!)",
        caption: "AFOL 终极神器：橙色起件器！"
      },
      {
        role: "Payoff & Loop / 咔嗒弹开",
        actionEn: "raises the Bright Orange Brick Separator overhead in its right C-claw as the yellow 2x4 plate pops cleanly off the blue plate in mid-air",
        actionZh: "右C型爪高举亮橙色起件器欢呼起跳，亮黄2x4薄片伴随清脆咔嗒声干净利落弹离蓝薄片",
        faceEn: "flat 2D pad-printed triumphant Big Grin (:D)",
        faceZh: "纯平2D移印凯旋露齿大笑(:D)",
        cameraEn: "Crisp tabletop pullback celebrating the separated plates",
        cameraZh: "清脆桌面拉远展示完美分离的两块薄片",
        hailuoTag: "[Pull out]",
        sfx: "极致解压清脆咔嗒弹开音 (SNAP!)",
        caption: "咔嗒一撬，极度舒适！"
      }
    ]
  },
  "brick-ramen-cooking": {
    titleZh: "乐高定格做饭 ASMR：1×1颗粒拉面",
    titleEn: "Stop-Motion Brick Ramen ASMR Cooking",
    defaultRig: "classic-minifig",
    defaultMaterial: "stopmotion-studio",
    subjectEn: "a glossy ABS Brick Chef minifigure in a white pleated chef toque, cream double-breasted trapezoidal coat with crimson neckerchief, curved arms with yellow C-shaped claw hands, and dark-slate T-hip legs",
    subjectZh: "高光ABS乐高大厨人仔（白色注塑厨师高帽、奶油白双排扣红领巾梯形厨师服、弯曲手臂配黄C型夹爪手）",
    shots: [
      {
        role: "Hook / 积木切菜ASMR",
        actionEn: "chops a bright orange brick carrot cleanly on a wooden brick cutting board with a silver brick cleaver into popping 1x1 round orange stud slices",
        actionZh: "右C型爪握银色积木菜刀在木纹积木砧板上哒哒哒把亮橙色胡萝卜切成蹦跳的1x1圆形橙色颗粒片",
        faceEn: "flat 2D pad-printed warm Classic Smile (:)) tracking the chopping board",
        faceZh: "纯平2D移印专注微笑(:))盯住砧板",
        cameraEn: "Macro 50mm f/2.8 tabletop cooking close-up spotlighting flying 1x1 orange studs",
        cameraZh: "50mm f/2.8桌面料理微距特写凸显蹦跳的1x1橙色颗粒",
        hailuoTag: "[Push in]",
        sfx: "清脆节奏感积木切菜哒哒声 (ASMR)",
        caption: "乐高定格做饭：切出 1×1 橙粒！"
      },
      {
        role: "Escalation 1 / 颗粒下锅",
        actionEn: "drops translucent blue 1x1 water studs and yellow brick noodles into a glossy red brick pot over glowing trans-orange flame cones",
        actionZh: "将透明蓝1x1水滴颗粒与黄色积木面条倒入红色积木汤锅，锅底燃起透明橙色积木火苗锥",
        faceEn: "flat 2D pad-printed joyful smile tracking the falling studs",
        faceZh: "纯平2D移印开心微笑注视落锅颗粒",
        cameraEn: "Side-angle macro studio framing across the simmering brick pot",
        cameraZh: "侧面摄影棚微距聚焦咕嘟冒泡的积木汤锅",
        hailuoTag: "[Static shot]",
        sfx: "塑料颗粒哗啦落锅清脆ASMR音",
        caption: "透明蓝水粒 + 积木面条下锅！"
      },
      {
        role: "Escalation 2 / 积木白球冒热气",
        actionEn: "watches in delight as white round brick steam studs bubble upward from the glowing trans-orange brick burner",
        actionZh: "透明橙色火苗粒跳动加热，白色圆球积木蒸汽颗粒一串串从锅口欢快升腾",
        faceEn: "flat 2D pad-printed amazed O_O eyes with raised brows",
        faceZh: "纯平2D移印惊喜大眼配挑眉",
        cameraEn: "Crisp macro push-in through rising white brick steam spheres",
        cameraZh: "穿过升腾白色积木蒸汽球的微距推进",
        hailuoTag: "[Push in]",
        sfx: "轻快积木咕嘟冒泡咔嗒音",
        caption: "积木蒸汽粒出锅倒计时！"
      },
      {
        role: "Payoff & Loop / 积木拉面出锅",
        actionEn: "presents a glossy black brick ramen bowl topped with yellow brick noodles, a white-and-orange 1x1 round egg stud, and brick chopsticks",
        actionZh: "双侧黄C型爪自豪端出高光黑积木拉面碗：配黄面条砖、白橙1x1圆粒煎蛋与积木筷子",
        faceEn: "flat 2D pad-printed radiant Big Grin (:D) facing the viewer",
        faceZh: "纯平2D移印灿烂露齿大笑(:D)直视镜头",
        cameraEn: "Clean isometric tabletop pullback for seamless ASMR replay",
        cameraZh: "桌面等距微距拉远完美收尾循环",
        hailuoTag: "[Pull out]",
        sfx: "出锅清脆叮声 + 塑料筷子轻敲",
        caption: "一碗解压乐高积木拉面，请慢用！"
      }
    ]
  },
  "leftover-piece-panic": {
    titleZh: "说明书拼完赛车·多出一块神秘积木",
    titleEn: "Speed-Build Complete... Wait, One Leftover Brick?!",
    defaultRig: "classic-minifig",
    defaultMaterial: "glossy-abs",
    subjectEn: "a glossy ABS City Builder minifigure in a yellow ribbed hard hat, orange hi-vis vest print on a trapezoidal torso, royal-blue curved arms with yellow C-shaped claw hands, and dark-blue T-hip legs on a green studded baseplate",
    subjectZh: "高光ABS工程建筑师人仔（黄安全帽、橙色反光背心梯形躯干、宝蓝弯曲手臂配黄C型夹爪手与深蓝双腿，立于绿色凸粒底板）",
    shots: [
      {
        role: "Hook / 翻开说明书开工",
        actionEn: "inspects an open printed brick instruction booklet on the green studded baseplate beside a freshly snapped black sports-car chassis",
        actionZh: "在绿色立体凸粒底板上翻开印刷拼装说明书，手持银色积木扳手检视刚扣好的黑色赛车底盘",
        faceEn: "flat 2D pad-printed eager Classic Smile (:)) tracking the chassis",
        faceZh: "纯平2D移印兴奋微笑(:))盯住底盘",
        cameraEn: "Macro tabletop establishing shot framing instruction booklet, builder, and car chassis",
        cameraZh: "微缩桌面建立镜头完整收入说明书、人仔与赛车底盘",
        hailuoTag: "[Push in]",
        sfx: "清脆塑料扳手咔嗒声",
        caption: "翻开说明书，爆肝拼赛车！"
      },
      {
        role: "Escalation 1 / 极速咔嗒拼装",
        actionEn: "snaps the bright red brick bodywork, trans-blue windshield, white roof, and yellow rear spoiler onto the car in rapid 12fps stop-motion pop-ons",
        actionZh: "以12fps干脆定格节奏咔嗒咔嗒把大红车身、透明蓝挡风玻璃、白车顶与黄尾翼飞速拼装成型",
        faceEn: "flat 2D pad-printed cheeky smirk focused on snapping bricks",
        faceZh: "纯平2D移印挑眉自信坏笑专注拼搭",
        cameraEn: "Medium macro angle catching each glossy brick snapping cleanly into place",
        cameraZh: "微距中景捕捉每块高光积木严丝合缝咬合瞬间",
        hailuoTag: "[Static shot]",
        sfx: "连续解压ABS咬合咔嗒音 (Click-Click!)",
        caption: "咔嗒！咔嗒！丝滑成型！"
      },
      {
        role: "Escalation 2 / 完工插旗庆祝",
        actionEn: "hops joyfully raising a red victory flag in its right C-claw beside the completed sports car while one tiny cyan 1x2 brick sits unnoticed in the foreground",
        actionZh: "在完工赛车旁高举红色胜利旗欢呼起跳，却没看见前景底板上静静躺着一块神秘的青蓝1x2积木",
        faceEn: "flat 2D pad-printed triumphant Big Grin (:D)",
        faceZh: "纯平2D移印凯旋大笑(:D)",
        cameraEn: "Macro wide angle showing the celebrating builder AND the lone leftover cyan brick in foreground",
        cameraZh: "微距中全景同框展示欢呼建筑师与前景遗漏的青蓝1x2积木",
        hailuoTag: "[Pull out]",
        sfx: "完工胜利和弦叮咚声",
        caption: "大功告成！！完美收工！"
      },
      {
        role: "Payoff & Loop / 多出一块件恐慌",
        actionEn: "freezes dead still holding up the lone leftover cyan 1x2 brick in its right C-claw staring in existential dread at the finished sports car",
        actionZh: "突然全身石化，右C型爪颤巍巍举起那块多出来的青蓝1x2神秘积木，高低眉惊恐审视完工赛车",
        faceEn: "flat 2D pad-printed shocked O_O eyes with asymmetrical brows locked on the leftover brick",
        faceZh: "纯平2D移印高低眉配震惊圆圈眼(O_O)死盯多出来的零件",
        cameraEn: "Tight dramatic macro push-in isolating the leftover cyan 1x2 brick and panicked eyes",
        cameraZh: "戏剧性微距快推直击多余青蓝积木与惊恐眼神",
        hailuoTag: "[Push in]",
        sfx: "悬疑急停低音 (Drop!)",
        caption: "等等…这块到底装哪儿的?!"
      }
    ]
  },
  "classic-space-mission": {
    titleZh: "1979复古太空人：现场拼飞船升空!",
    titleEn: "1979 Classic Space: Speed-Build Spaceship Liftoff!",
    defaultRig: "classic-minifig",
    defaultMaterial: "trans-neon-brick",
    subjectEn: "a glossy white 1979-style Retro Spaceman minifigure with open-face helmet, original unbranded gold planet-orbit chest emblem on a trapezoidal torso, twin air tanks, yellow C-shaped claw hands, and white T-hip legs",
    subjectZh: "1979复古高光纯白经典太空人仔（开口头盔、梯形躯干印原创无标金色行星轨道徽章、双联氧气瓶与黄C型夹爪手）",
    shots: [
      {
        role: "Hook / 月面低重力跳",
        actionEn: "hops in 12fps low-gravity arcs across a gray studded lunar crater baseplate beside a classic blue space radar beacon",
        actionZh: "在铺满灰色立体凸粒的月面底板与复古蓝雷达塔旁以12fps低重力节奏欢快弹跳",
        faceEn: "flat 2D pad-printed Classic Smile (:)) inside the white open helmet",
        faceZh: "白色头盔内清晰呈现经典微笑(:))",
        cameraEn: "Low lunar-surface macro tracking shot against a deep starry space sky",
        cameraZh: "贴近灰凸粒月面的低角度微距跟拍，背景繁星点点",
        hailuoTag: "[Push in]",
        sfx: "低重力清脆弹跳 + 复古无线电哔声",
        caption: "1979 复古经典太空出动！"
      },
      {
        role: "Escalation 1 / 发现散件与晶矿",
        actionEn: "freezes with a glowing trans-blue crystal clipped in its right C-claw upon spotting piles of classic blue and gray spacecraft bricks",
        actionZh: "右C型爪卡扣发光透明蓝晶矿急停，惊喜发现前方散落一堆经典蓝灰太空飞船积木件",
        faceEn: "flat 2D pad-printed shocked O_O eyes sparkling with builder inspiration",
        faceZh: "纯平2D移印震惊发亮圆圈眼(O_O)",
        cameraEn: "Macro zoom linking the trans-blue crystal and classic space bricks",
        cameraZh: "微距推近串联透明蓝晶矿与蓝灰散件",
        hailuoTag: "[Push in]",
        sfx: "水晶共鸣清脆叮声",
        caption: "这么多蓝灰太空砖…能拼飞船！"
      },
      {
        role: "Escalation 2 / 现场爆改经典蓝飞船",
        actionEn: "throws both white arms overhead in pure joy beside a freshly snapped classic blue-and-gray delta-wing brick spaceship with a translucent yellow canopy",
        actionZh: "高举双臂欢呼雀跃，身旁已原地咔嗒拼出一架带标志性透明黄座舱盖的蓝灰三角翼经典飞船",
        faceEn: "flat 2D pad-printed ecstatic Big Grin (:D)",
        faceZh: "纯平2D移印狂喜露齿大笑(:D)",
        cameraEn: "Heroic low-angle macro reveal of the classic blue-and-gray wing spaceship",
        cameraZh: "低角度英雄微距全貌亮相经典蓝灰三角翼飞船",
        hailuoTag: "[Static shot]",
        sfx: "密集清脆ABS拼搭咔嗒声",
        caption: "SPACESHIP!! 经典飞船完工！"
      },
      {
        role: "Payoff & Loop / 透明橙尾焰点火升空",
        actionEn: "cheers below as the classic blue brick spaceship lifts cleanly off the gray crater studs propelled by twin glowing trans-orange flame cones",
        actionZh: "蓝灰积木飞船尾部喷出双股发光透明橙色积木火焰锥，从灰色月面凸粒垂直点火升空",
        faceEn: "flat 2D pad-printed beaming Big Grin (:D) tracking upward",
        faceZh: "仰头灿烂大笑(:D)目送飞船升空",
        cameraEn: "Dynamic macro tilt-up following the rising brick spaceship against the stars",
        cameraZh: "动态微距仰拍紧跟升空的积木飞船直冲星海",
        hailuoTag: "[Tilt up]",
        sfx: "复古火箭点火呼啸 + 胜利和弦",
        caption: "点火升空，致敬经典太空！"
      }
    ]
  },
  "castle-dragon-siege": {
    titleZh: "中世纪城堡骑士+投石机战积木龙",
    titleEn: "Medieval Castle Knight & Catapult vs. Brick Dragon",
    defaultRig: "classic-minifig",
    defaultMaterial: "trans-neon-brick",
    subjectEn: "a metallic-slate Castle Knight minifigure with red-plumed visored helmet, heraldic red-and-gold shield crest on a trapezoidal torso, yellow C-claws gripping a silver broadsword and brick shield, facing a green brick-built Castle Dragon",
    subjectZh: "金属灰中世纪城堡骑士人仔（鲜红羽饰面甲头盔、红金盾纹梯形铠甲、左右黄C型爪分持银阔剑与红金盾牌），对峙面向左侧喷火的绿色积木巨龙",
    shots: [
      {
        role: "Hook / 积木巨龙突袭石桥",
        actionEn: "braces its dual hinged gray legs on the studded stone castle bridge holding sword and shield as a green brick-built dragon swoops left over glowing lava studs",
        actionZh: "骑士持剑举盾稳扣在凸粒石桥上，面向左侧的绿色积木巨龙扇动红砖翼板掠过发光熔岩颗粒突袭而来",
        faceEn: "flat 2D pad-printed shocked eyes under the visored knight helmet tracking the dragon",
        faceZh: "面甲下震惊双眼死盯突袭的积木巨龙",
        cameraEn: "Heroic low-angle macro two-shot across the studded stone bridge and castle gate torches",
        cameraZh: "低角度微距英雄双主体构图收入石桥、城门火把与积木巨龙",
        hailuoTag: "[Push in]",
        sfx: "积木翼板拍打 + 熔岩低鸣",
        caption: "警报！积木巨龙突袭城桥！"
      },
      {
        role: "Escalation 1 / 剑盾迎战喷火",
        actionEn: "raises its heraldic brick shield against a stream of translucent orange and yellow brick flame studs while swinging the silver broadsword forward",
        actionZh: "骑士举起红金积木盾牌抵挡巨龙口中喷出的透明橙黄火焰颗粒流，右C型爪挥动银色积木阔剑迎击",
        faceEn: "flat 2D pad-printed fierce V-brows (>_<) locked onto the dragon snout",
        faceZh: "愤怒V字眉(>_<)死锁巨龙积木吻部",
        cameraEn: "Tight macro action shot spotlighting the shield, broadsword, and trans-orange brick flames",
        cameraZh: "紧凑微距动作镜头聚焦剑盾与透明橙积木火焰",
        hailuoTag: "[Shake]",
        sfx: "塑料剑盾交击 + 火焰颗粒呼啸",
        caption: "举盾顶住！守住城堡吊桥！"
      },
      {
        role: "Escalation 2 / 投石机圆石暴击",
        actionEn: "watches a 2x2 round gray brick catapult boulder arc across the stone bridge and bonk squarely into the brick dragon's snout",
        actionZh: "城楼投石机发射的灰色圆石积木划破火光弧线，精准暴击砸中积木巨龙吻部",
        faceEn: "flat 2D pad-printed determined grin tracking the flying brick boulder",
        faceZh: "自信露齿笑紧跟飞出的灰色圆石积木",
        cameraEn: "Side-angle macro pan following the flying gray brick boulder",
        cameraZh: "侧面微距横移捕捉圆石积木命中瞬间",
        hailuoTag: "[Pan right]",
        sfx: "投石机弹射 + 积木清脆砸中声 (BONK!)",
        caption: "城堡投石机，精准命中！"
      },
      {
        role: "Payoff & Loop / 巨龙退散凯旋",
        actionEn: "raises the silver brick broadsword straight overhead in victory as the brick dragon flaps hastily out of frame above the glowing torches",
        actionZh: "积木巨龙扇动红砖翼板仓皇退场，骑士右C型爪高举银色积木阔剑在城门火把前凯旋",
        faceEn: "flat 2D pad-printed victorious Big Grin (:D)",
        faceZh: "面甲内露出胜利露齿大笑(:D)",
        cameraEn: "Heroic macro pullback framing the guarded stone bridge and castle gate",
        cameraZh: "英雄微距拉远收入守卫成功的城堡石桥",
        hailuoTag: "[Pull out]",
        sfx: "中世纪胜利号角 + 积木欢呼",
        caption: "城堡石桥守卫成功！"
      }
    ]
  }
};

function buildActingPrefix(shot = {}, lang = "en") {
  const parts = [];
  if (lang === "zh") {
    if (shot.beatIntentZh || shot.beatIntent) parts.push(`镜头动机：${shot.beatIntentZh || shot.beatIntent}`);
    if (shot.performance?.gazeTarget) parts.push(`视线焦点：瞳孔明确追踪「${shot.performance.gazeTarget}」${shot.performance.eyebrows ? `（眉形：${shot.performance.eyebrows}）` : ""}`);
    if (shot.interaction?.propId) parts.push(`C型爪交互：用${shot.interaction.hand || "right"}侧C型爪朝向镜头执行「${shot.interaction.intent || "clip"}」接触「${shot.interaction.propId}」`);
    if (shot.actingAnchor && ACTING_ANCHORS[shot.actingAnchor]) parts.push(ACTING_ANCHORS[shot.actingAnchor].zh);
  } else {
    if (shot.beatIntent) parts.push(`Beat intent: ${shot.beatIntent}.`);
    if (shot.performance?.gazeTarget) {
      const browTxt = shot.performance.eyebrows ? `, ${shot.performance.eyebrows} eyebrows` : "";
      parts.push(`Attention & gaze: pupils tracking "${shot.performance.gazeTarget}"${browTxt}.`);
    }
    if (shot.interaction?.propId) {
      parts.push(`C-claw prop interaction: ${shot.interaction.hand || "right"} C-shaped claw hand executes "${shot.interaction.intent || "clip"}" on "${shot.interaction.propId}" (${shot.interaction.visibility || "camera-facing"}).`);
    }
    if (shot.actingAnchor && ACTING_ANCHORS[shot.actingAnchor]) parts.push(ACTING_ANCHORS[shot.actingAnchor].en + ".");
  }
  return parts.join(" ");
}

function formatTimeWindow(start, end, exact = false) {
  return exact ? `${start.toFixed(2)}s–${end.toFixed(2)}s` : `${start.toFixed(1)}s–${end.toFixed(1)}s`;
}

function expandShotsForDuration(baseShots, targetDuration) {
  if (targetDuration <= 20) return baseShots.slice(0, Math.min(6, baseShots.length));
  const expanded = [...baseShots];
  const extras = [
    { role: "Mid-Beat A / 停顿反差", actionEn: "freezes on the studded baseplate for a snappy 12fps double-take before pivoting its cylindrical head 45 degrees", actionZh: "在凸粒底板上干脆定格半拍，仅转动圆柱头45度做喜剧双回头", faceEn: "flat 2D pad-printed raised-brow surprise", faceZh: "纯平2D移印挑眉惊讶表情", cameraEn: "Tight macro close-up snap", cameraZh: "紧凑微距特写快切", hailuoTag: "[Static shot]", sfx: "塑料转轴轻响", caption: "等等，好像哪里不对？" },
    { role: "Mid-Beat B / 细节特写", actionEn: "tilts its right yellow C-claw toward the macro lens to inspect the clipped 3.18mm brick prop", actionZh: "抬起右侧黄色C型爪朝向微距镜头端详卡扣道具", faceEn: "flat 2D pad-printed focused squint tracking the prop", faceZh: "专注眯眼瞳孔紧盯道具", cameraEn: "Macro tabletop detail shot", cameraZh: "微缩桌面细节特写", hailuoTag: "[Push in]", sfx: "清脆积木咔嗒声", caption: "确认道具严丝合缝" },
    { role: "Mid-Beat C / 节奏蓄力", actionEn: "leans its trapezoidal torso 10 degrees forward on the baseplate studs preparing for the climax move", actionZh: "梯形躯干在凸粒底板上前倾10度蓄力准备高潮动作", faceEn: "flat 2D pad-printed determined grin with furrowed brows", faceZh: "压眉自信露齿笑", cameraEn: "Low-angle macro push-in", cameraZh: "低角度微距推进", hailuoTag: "[Push in]", sfx: "蓄力鼓点", caption: "准备放大招了！" },
    { role: "Mid-Beat D / 终局回响", actionEn: "bounces cleanly once on its hinged dual legs and settles into the final comedic tabletop beat", actionZh: "铰链双腿干脆弹跳落地，定格收尾喜剧节奏", faceEn: "flat 2D pad-printed classic smile facing camera", faceZh: "面向镜头回归经典微笑", cameraEn: "Tabletop isometric lock-off", cameraZh: "桌面等距固定机位", hailuoTag: "[Pull out]", sfx: "清脆塑料落地声", caption: "积木喜剧完美收场" }
  ];
  while (expanded.length < 8) expanded.push(extras[(expanded.length - 4) % extras.length]);
  return expanded.slice(0, 8);
}

export function compileStoryboard(rawOpts = {}) {
  const engine = ENGINE_PROFILES[rawOpts.engine] ? rawOpts.engine : "local3d";
  const engineProfile = ENGINE_PROFILES[engine];
  const specData = rawOpts.specObject
    ? rawOpts.specObject
    : rawOpts.spec
    ? JSON.parse(fs.readFileSync(path.resolve(rawOpts.spec), "utf8").replace(/^\uFEFF/, ""))
    : null;

  let titleEn, titleZh, duration, rawShots, subjectEn, subjectZh;
  let cast = [];
  let rig = rawOpts.rig || "classic-minifig";

  if (specData) {
    titleEn = specData.titleEn || "Custom LEGO-Style Brickfilm";
    titleZh = specData.titleZh || "自定义乐高风定格积木短片";
    duration = Number(specData.durationSeconds) || 15;
    rig = specData.rig || rig;
    rawShots = Array.isArray(specData.shots) && specData.shots.length > 0 ? specData.shots : TEMPLATES["stepping-on-a-brick"].shots;
    cast = (Array.isArray(specData.cast) ? specData.cast : []).map((c) => {
      const arch = c.visualDNA?.archetype || c.archetype || (c.theme3d === "smiley" ? "classic-smiley" : c.theme3d === "spaceman" ? "retro-spaceman" : "classic-builder");
      return { id: c.id || "hero", name: c.name || "Minifig", archetype: arch, rig: c.visualDNA?.rig || c.rig || rig };
    });
    const builtCast = cast.length > 0 ? cast.map((c) => buildMinifigSpec({ archetype: c.archetype, name: c.name, rig: c.rig })) : [buildMinifigSpec({ archetype: "classic-builder" })];
    subjectEn = builtCast.map((b) => `${b.name} (${b.locks.outfitEn})`).join("; ");
    subjectZh = builtCast.map((b) => `${b.name}（${b.locks.outfitZh}）`).join("；");
  } else {
    const tplKey = TEMPLATES[rawOpts.template] ? rawOpts.template : "stepping-on-a-brick";
    const tpl = TEMPLATES[tplKey];
    titleEn = tpl.titleEn;
    titleZh = tpl.titleZh;
    duration = Number(rawOpts.duration) || 15;
    rig = rawOpts.rig || tpl.defaultRig;
    rawShots = expandShotsForDuration(tpl.shots, duration);
    subjectEn = tpl.subjectEn;
    subjectZh = tpl.subjectZh;
  }

  const totalSpecSec = rawShots.reduce((acc, s) => acc + (Number(s.durationSec) || 0), 0);
  const perShotFallback = duration / rawShots.length;
  let cursor = 0;

  const geoGuardEn =
    "Canonical LEGO-style brickfilm geometry: cylindrical glossy ABS head with unbranded hollow top stud or clip-on headgear, flat 2D pad-printed face decal (no 3D nose), tapered trapezoidal torso, angled curved arms with glossy C-shaped claw hands (zero human fingers, zero Roblox flat box hands), T-hip divider with hinged dual legs, standing on raised circular studded baseplates, 12fps stop-motion animated on twos, 50mm macro tilt-shift lighting, zero official LEGO brand logos.";
  const geoGuardZh =
    "纯正乐高定格动画几何锁定：高光ABS圆柱头配无刻字中空顶凸粒或注塑头饰、纯平2D移印五官（无3D鼻子）、上窄下宽梯形躯干、弯曲手臂配高光C型夹爪手（严禁人类五指、严禁Roblox平头方柱手）、T型髋部与铰链双腿、脚踩立体圆形凸粒底板、12fps拍二定格节奏、50mm微距移轴布光、严禁官方品牌刻字。";

  const shots = rawShots.map((sh, idx) => {
    const dur = totalSpecSec > 0 && sh.durationSec ? Number(sh.durationSec) : perShotFallback;
    const start = cursor;
    const end = cursor + dur;
    cursor = end;

    const actingEn = buildActingPrefix(sh, "en");
    const actingZh = buildActingPrefix(sh, "zh");
    const hailuoPrefix = engine === "hailuo" && sh.hailuoTag ? `${sh.hailuoTag} ` : "";
    const engineHintZh =
      engine === "kling"
        ? "【可灵I2V 5s裁剪·12fps定格节奏】"
        : engine === "seedance"
        ? "【即梦首尾帧I2V·12fps积木定格】"
        : engine === "hailuo"
        ? `【海螺导演I2V ${sh.hailuoTag || "[Static shot]"}】`
        : engine === "wan"
        ? "【通义万相2.6 I2V·12fps定格】"
        : engine === "sora"
        ? "【Sora定格积木物理I2V】"
        : engine === "runway"
        ? "【Runway Gen-4 I2V】"
        : "【本地3D乐高定格渲染 render_preview.mjs】";

    const i2vPromptEn = [`${hailuoPrefix}${actingEn}`.trim(), `Cast: ${subjectEn}.`, `Single action: ${sh.actionEn} while maintaining ${sh.faceEn}.`, `Camera: ${sh.cameraEn}.`, geoGuardEn].filter(Boolean).join(" ");
    const i2vPromptZh = [engineHintZh, actingZh, `角色：${subjectZh}。`, `单镜动作：${sh.actionZh}；面部保持${sh.faceZh}。`, `镜头：${sh.cameraZh}。`, geoGuardZh].filter(Boolean).join(" ");

    return {
      index: idx + 1,
      role: sh.role || `Shot ${idx + 1}`,
      durationSec: Number(dur.toFixed(2)),
      timeWindow: formatTimeWindow(start, end, false),
      exactTimeWindow: formatTimeWindow(start, end, true),
      actionEn: sh.actionEn,
      actionZh: sh.actionZh,
      faceEn: sh.faceEn,
      faceZh: sh.faceZh,
      cameraEn: sh.cameraEn,
      cameraZh: sh.cameraZh,
      chatEn: sh.chatEn || "",
      sfx: sh.sfx || "清脆ABS积木咔嗒声",
      caption: sh.caption || "",
      beatIntent: sh.beatIntent || "",
      audienceRead: sh.audienceRead || "",
      performance: sh.performance || null,
      interaction: sh.interaction || null,
      i2vPromptEn,
      i2vPromptZh,
      negativePromptEn: NEGATIVE_PROMPT_EN,
      negativePromptZh: NEGATIVE_PROMPT_ZH
    };
  });

  return { titleEn, titleZh, engine, engineLabel: engineProfile.label, rig, aspect: "9:16", durationSeconds: duration, shotCount: shots.length, cast, shots };
}

export function formatStoryboardMarkdown(plan, lang = "en") {
  const code = String(lang || "en").toLowerCase();
  const isZh = code === "zh" || code === "zh-tw";
  const isBi = code === "zh-en";
  const lines = [
    `<!-- lang: ${code} -->`,
    `# ${isBi ? `${plan.titleEn} / ${plan.titleZh}` : isZh ? plan.titleZh : plan.titleEn}`,
    "",
    `- **Engine**: \`${plan.engine}\` (${plan.engineLabel})`,
    `- **Aspect / Duration**: \`${plan.aspect}\` · \`${plan.durationSeconds}s\` (\`${plan.shotCount}\` single-action brickfilm beats)`,
    `- **Cadence**: \`12 fps stop-motion (animated on twos)\``,
    ""
  ];
  for (const s of plan.shots) {
    lines.push(
      `## Shot ${String(s.index).padStart(2, "0")} · ${s.role} (\`${s.timeWindow}\`)`,
      "",
      `- **Action**: ${isZh ? s.actionZh : s.actionEn}`,
      `- **Pad-Printed Face**: ${isZh ? s.faceZh : s.faceEn}`,
      `- **Camera**: ${isZh ? s.cameraZh : s.cameraEn}`,
      s.chatEn ? `- **Comic Bubble**: \`${s.chatEn}\`` : null,
      `- **SFX / Caption**: ${s.sfx}${s.caption ? ` · ${s.caption}` : ""}`,
      "",
      "```text",
      isZh ? s.i2vPromptZh : s.i2vPromptEn,
      "```",
      ""
    );
  }
  return lines.filter((l) => l !== null).join("\n");
}

function parseArgs(argv) {
  const opts = { template: "stepping-on-a-brick", spec: "", duration: 15, engine: "local3d", rig: "", lang: "en", out: "", json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--json") opts.json = true;
    else if (arg === "--template" && argv[i + 1]) opts.template = argv[++i];
    else if (arg === "--spec" && argv[i + 1]) opts.spec = argv[++i];
    else if (arg === "--duration" && argv[i + 1]) opts.duration = Number(argv[++i]) || 15;
    else if (arg === "--engine" && argv[i + 1]) opts.engine = argv[++i].toLowerCase();
    else if (arg === "--rig" && argv[i + 1]) opts.rig = argv[++i].toLowerCase();
    else if (arg === "--lang" && argv[i + 1]) opts.lang = argv[++i].toLowerCase();
    else if (arg === "--out" && argv[i + 1]) opts.out = argv[++i];
  }
  return opts;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(`Usage: node scripts/shot_compiler.mjs [--template <id> | --spec <episode.json>] [--engine local3d|kling|seedance|hailuo|wan|sora|runway] [--duration 15|30] [--lang en|zh|zh-en] [--json] [--out <file>]`);
    process.exit(0);
  }
  const plan = compileStoryboard(opts);
  const output = opts.json ? JSON.stringify(plan, null, 2) : formatStoryboardMarkdown(plan, opts.lang);
  if (opts.out) {
    fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
    fs.writeFileSync(path.resolve(opts.out), output, "utf8");
  } else {
    console.log(output);
  }
}
