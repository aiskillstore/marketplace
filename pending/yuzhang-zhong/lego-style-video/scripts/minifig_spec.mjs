#!/usr/bin/env node
/**
 * minifig_spec.mjs
 * Zero-dependency CLI generator for LEGO-style brickfilm minifigure DNA cards,
 * multi-minifigure Cast Lock sheets, Brick-Built Pet companions, and
 * 3-view turnaround / Cast Acting Sheet prompts.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_PERFORMANCE_DNA = {
  "classic-smiley": {
    defaultTemperament: "unbothered-classic-optimist",
    signatureGaze: "calm-peripheral-stare-amid-chaos",
    signatureGesture: "zero-telegraph-90-degree-brick-snap",
    conflictReaction: "complete-deadpan-classic-smile-immunity",
    actingMomentEn: "holds an unchanging Classic Smile (:)) while calmly snapping onto the coveted brick seat",
    actingMomentZh: "在混乱现场保持毫无波澜的经典微笑(:))淡定咔嗒截胡"
  },
  "classic-builder": {
    defaultTemperament: "overconfident-master-builder",
    signatureGaze: "squinted-measure-of-stud-alignment",
    signatureGesture: "confident-wrench-raise-in-c-claw",
    conflictReaction: "brief-smirk-before-tower-wobbles",
    actingMomentEn: "leans forward with a cheeky smirk while clipping a silver brick wrench in its right C-claw",
    actingMomentZh: "挑眉自信前倾、右C型爪稳稳卡住银色积木扳手瞄准搭接点"
  },
  "retro-spaceman": {
    defaultTemperament: "wide-eyed-cosmic-enthusiast",
    signatureGaze: "excited-lock-on-glowing-trans-neon-brick",
    signatureGesture: "both-c-claws-raised-in-zero-g-celebration",
    conflictReaction: "bouncy-low-gravity-double-take",
    actingMomentEn: "bounces off lunar crater studs with wide eyes tracking a glowing translucent blue crystal",
    actingMomentZh: "在月面凸点底板微重力跃起、眼神发亮锁定透明蓝晶矿"
  },
  "city-commuter": {
    defaultTemperament: "eager-anxious-commuter",
    signatureGaze: "side-eye-target-then-rival",
    signatureGesture: "lean-forward-with-c-claw-aimed-at-seat",
    conflictReaction: "freeze-in-shock-then-hang-from-strap",
    actingMomentEn: "spots the last empty brick subway seat with asymmetrical brows and pupils locked right",
    actingMomentZh: "紧盯车厢最后一个积木空座、高低眉前倾蓄势待发"
  },
  "brick-chef": {
    defaultTemperament: "proud-perfectionist-baker",
    signatureGaze: "proudly-tracks-croissant-for-viewer",
    signatureGesture: "present-pastry-in-camera-facing-c-claw",
    conflictReaction: "keeps-cheerful-smile-even-when-oven-smokes",
    actingMomentEn: "presents a fresh glossy brick croissant toward the lens with proud eyes locked on the viewer",
    actingMomentZh: "用C型爪朝镜头展示刚出炉的积木羊角包、眼神骄傲发亮"
  },
  "city-officer": {
    defaultTemperament: "by-the-book-pursuer",
    signatureGaze: "laser-locked-on-fleeing-robber",
    signatureGesture: "megaphone-aimed-forward-in-c-claw",
    conflictReaction: "instant-stiff-chase-stride-with-furrowed-brows",
    actingMomentEn: "raises a brick megaphone in its right C-claw with furrowed brows locked on the getaway trail",
    actingMomentZh: "右C型爪举起积木大喇叭、怒眉死锁逃窜方向"
  },
  "street-skater": {
    defaultTemperament: "cheeky-trickster",
    signatureGaze: "side-eye-check-over-shoulder",
    signatureGesture: "casual-lean-with-loot-or-prop-in-c-claw",
    conflictReaction: "overconfident-smirk-before-hydrant-trip",
    actingMomentEn: "glances back over one sloped trapezoid shoulder with a cheeky smirk mid-sprint",
    actingMomentZh: "冲刺中斜肩回头坏笑挑眉、自信满满却没看见前方消防栓"
  },
  "castle-knight": {
    defaultTemperament: "heroic-brick-defender",
    signatureGaze: "determined-lock-on-brick-dragon",
    signatureGesture: "broadsword-held-upright-in-right-c-claw",
    conflictReaction: "braces-feet-on-bridge-studs-with-fierce-brows",
    actingMomentEn: "plants dual hinged legs onto stone bridge studs and raises a silver brick broadsword against the dragon",
    actingMomentZh: "双脚稳稳扣紧石桥凸粒、右C型爪高举银色积木阔剑迎战积木巨龙"
  },
  "fire-rescue": {
    defaultTemperament: "calm-under-trans-orange-flames",
    signatureGaze: "focused-scan-of-brick-hazard",
    signatureGesture: "two-c-claw-hose-brace",
    conflictReaction: "crisp-stop-motion-pivot-into-action",
    actingMomentEn: "braces a brick rescue nozzle forward while tracking flickering trans-orange flame studs",
    actingMomentZh: "双C型爪稳稳架起积木水枪、冷静锁定前方透明橙色火焰颗粒"
  },
  "brick-zombie": {
    defaultTemperament: "single-minded-stop-motion-pursuer",
    signatureGaze: "unblinking-lock-on-nearest-snack",
    signatureGesture: "both-curved-arms-locked-90-degrees-forward",
    conflictReaction: "tips-sideways-as-one-rigid-abs-piece",
    actingMomentEn: "reaches both sand-green C-claws 90 degrees forward with asymmetrical dazed eyes",
    actingMomentZh: "双侧沙绿色C型爪平举90度向前、大小眼呆滞锁定前方目标"
  }
};

export const ARCHETYPES = {
  "classic-smiley": {
    labelZh: "经典红蓝黄人仔 (Classic Smiley)",
    labelEn: "Authentic Classic Yellow Minifigure",
    defaultRig: "classic-minifig",
    defaultMaterial: "glossy-abs",
    headColor: "Classic Bright Yellow #FECD16",
    primaryColor: "Bright Red #DC2626 (Trapezoid Torso)",
    secondaryColor: "Royal Blue #1D4ED8 (T-Hip & Dual Legs)",
    accentColor: "Bright Red #DC2626 (Brick Mug)",
    outfitEn: "unprinted glossy Bright Red (#DC2626) trapezoidal minifigure torso with angled curved red sleeves, yellow C-shaped claw hands, and Royal Blue (#1D4ED8) T-shaped hip divider with dual hinged legs and front toe steps",
    outfitZh: "经典亮红色(#DC2626)梯形上窄下宽躯干配弯曲红袖、亮黄色C型夹爪手、宝蓝色(#1D4ED8)T型髋部挡板与双脚带前脚趾台阶的铰链双腿",
    accessoriesEn: "unbranded open hollow cylindrical top head stud (no hat) and a glossy red brick coffee mug clipped cleanly into the right C-claw",
    accessoriesZh: "无品牌刻字的经典中空圆柱头顶凸粒（无帽）与右C型爪卡扣握持的亮红积木咖啡杯",
    faceEn: "iconic classic 2D pad-printed minifigure smile face with two glossy black round eyes, white catchlight dots, and a curved black smile line",
    faceZh: "标志性纯平2D移印乐高人仔经典笑脸（双黑圆豆眼带白高光点与上扬弧线嘴）"
  },
  "classic-builder": {
    labelZh: "城市工程大师人仔 (City Master Builder)",
    labelEn: "City Construction Builder Minifigure",
    defaultRig: "classic-minifig",
    defaultMaterial: "glossy-abs",
    headColor: "Classic Bright Yellow #FECD16",
    primaryColor: "Safety Orange #F97316 (Hi-Vis Vest Print)",
    secondaryColor: "Dark Blue #1E3A8A (Work Overalls)",
    accentColor: "Safety Yellow #FACC15 (Ribbed Hard Hat & Silver Wrench)",
    outfitEn: "safety-orange trapezoidal torso with printed silver reflective hi-vis vest stripes and belt buckle, royal-blue angled curved arms with yellow C-claws, dark-blue T-hip and dual legs",
    outfitZh: "亮橙色梯形躯干印银色反光背心条纹与腰带扣、宝蓝弯曲双臂配亮黄C型夹爪手、深蓝T型髋部与铰链双腿",
    accessoriesEn: "glossy yellow ribbed molded ABS construction hard hat snapped onto the head stud, silver 3.18mm brick wrench clipped in the right C-claw",
    accessoriesZh: "头戴亮黄棱纹ABS工程安全帽、右C型爪卡扣银色3.18mm标准杆积木扳手",
    faceEn: "flat 2D pad-printed minifigure Cheeky Smirk face with angled eyebrows and confident side grin",
    faceZh: "纯平2D移印挑眉自信坏笑人仔五官"
  },
  "retro-spaceman": {
    labelZh: "复古经典太空人仔 (Retro Brick Spaceman)",
    labelEn: "Retro Classic Brick Spaceman Minifigure",
    defaultRig: "classic-minifig",
    defaultMaterial: "glossy-abs",
    headColor: "Classic Bright Yellow #FECD16",
    primaryColor: "Bright White #F4F6FA (Space Suit)",
    secondaryColor: "Bright White #F4F6FA (Hips & Legs)",
    accentColor: "Gold Planet Orbit #FACC15 + Trans-Blue Crystal",
    outfitEn: "glossy white trapezoidal space-suit torso with an original unbranded gold planet-and-orbit chest emblem, angled white curved arms with yellow C-claws, white T-hip and dual legs",
    outfitZh: "高光纯白梯形宇航服躯干（胸前印原创无品牌金色行星轨道徽章）、白色弯曲手臂配黄C型爪、纯白T型髋部与双腿",
    accessoriesEn: "classic molded open-face white retro space helmet with slim chin strap, twin white oxygen air tanks clipped behind the neck peg, glowing trans-light-blue brick crystal clipped in the right C-claw",
    accessoriesZh: "复古开口式纯白注塑太空头盔配细下巴带、颈后挂双联白色氧气瓶、右C型爪卡扣发光透明蓝积木晶矿",
    faceEn: "flat 2D pad-printed classic minifigure big grin (:D) face visible cleanly inside the open helmet frame",
    faceZh: "复古头盔开口内清晰可见的纯平2D移印人仔露齿大笑(:D)五官"
  },
  "city-commuter": {
    labelZh: "城市通勤积木人仔 (City Commuter Minifigure)",
    labelEn: "Modern Brick City Commuter Minifigure",
    defaultRig: "classic-minifig",
    defaultMaterial: "stopmotion-studio",
    headColor: "Classic Bright Yellow #FECD16",
    primaryColor: "Pastel Pink #F472B6 (Printed Hoodie)",
    secondaryColor: "Light Cool White #F1F5F9 (Trousers)",
    accentColor: "Sky Cyan #38BDF8 (Brick Backpack)",
    outfitEn: "pastel-pink trapezoidal minifigure torso with printed white hoodie drawstrings and triangle badge, curved pink arms with yellow C-claws, cool-white T-hip and dual hinged legs",
    outfitZh: "蜜桃粉梯形躯干印白色卫衣抽绳与几何三角徽章、粉色弯曲手臂配亮黄C型夹爪、浅白T型髋部与双腿",
    accessoriesEn: "glossy molded chocolate-brown ABS bob hairpiece snapped cleanly over the head stud",
    accessoriesZh: "头顶扣合高光深棕注塑ABS波波头积木假发件",
    faceEn: "flat 2D pad-printed minifigure face with expressive asymmetrical brows and pupil-tracked eyes",
    faceZh: "纯平2D移印高表现力人仔表情（支持高低眉与瞳孔视线追踪）"
  },
  "brick-chef": {
    labelZh: "治愈系积木烘焙主厨 (Brick Bakery Chef)",
    labelEn: "Cozy Brick Bakery Chef Minifigure",
    defaultRig: "classic-minifig",
    defaultMaterial: "stopmotion-studio",
    headColor: "Classic Bright Yellow #FECD16",
    primaryColor: "Cream White #FCFAF5 (Double-Breasted Coat)",
    secondaryColor: "Dark Slate #334155 (Chef Trousers)",
    accentColor: "Crimson Red #DC2626 (Neckerchief) & Golden Croissant",
    outfitEn: "cream-white trapezoidal torso with printed double-breasted buttons and crimson neckerchief, angled white curved arms with yellow C-claws, dark-slate T-hip and dual legs",
    outfitZh: "奶油白双排扣与红领巾移印梯形躯干、白色弯曲手臂配黄C型爪、深灰T型髋部与双腿",
    accessoriesEn: "molded glossy white pleated chef toque snapped over the head stud, molded golden brick croissant clipped into the right C-claw",
    accessoriesZh: "高光白色注塑厨师高帽、右C型爪卡扣金黄积木羊角包",
    faceEn: "flat 2D pad-printed minifigure cheerful smile face with glossy black dot eyes and white catchlights",
    faceZh: "纯平2D移印带白高光的温暖微笑人仔五官"
  },
  "city-officer": {
    labelZh: "积木城市警官 (Brick City Police Officer)",
    labelEn: "Brick City Police Officer Minifigure",
    defaultRig: "classic-minifig",
    defaultMaterial: "glossy-abs",
    headColor: "Classic Bright Yellow #FECD16",
    primaryColor: "Navy Blue #1E3A8A (Uniform Print)",
    secondaryColor: "Midnight Navy #172554 (Trousers)",
    accentColor: "Gold Star Badge #FACC15 & Megaphone",
    outfitEn: "navy-blue trapezoidal torso with printed gold 5-point star badge, silver tie, and utility belt, curved navy arms with yellow C-claws, midnight-navy T-hip and legs",
    outfitZh: "藏青色梯形制服躯干印金色五角星徽章与银领带、藏青弯曲手臂配黄C型爪、深海蓝T型髋部与双腿",
    accessoriesEn: "molded navy peaked police cap with gold crest dot, dark-gray brick megaphone clipped in the right C-claw",
    accessoriesZh: "藏青注塑大檐警帽配金点徽章、右C型爪卡扣深灰积木喇叭",
    faceEn: "flat 2D pad-printed fierce determined minifigure face with angled scowling eyebrows",
    faceZh: "纯平2D移印严肃皱眉人仔表情"
  },
  "street-skater": {
    labelZh: "条纹机灵鬼/街头跑酷人仔 (Striped Trickster Minifigure)",
    labelEn: "Striped Brick City Trickster / Skater Minifigure",
    defaultRig: "classic-minifig",
    defaultMaterial: "glossy-abs",
    headColor: "Classic Bright Yellow #FECD16",
    primaryColor: "Charcoal #1E293B & White Stripes",
    secondaryColor: "Really Black #0F172A",
    accentColor: "Emerald Loot Sack #22C55E",
    outfitEn: "charcoal-and-white horizontal striped trapezoidal torso with belt print, dark curved arms with yellow C-claws, black T-hip and dual hinged legs",
    outfitZh: "黑白横条纹梯形躯干配腰带移印、深灰弯曲手臂配黄C型爪、纯黑T型髋部与双腿",
    accessoriesEn: "molded black knit beanie cap snapped onto the head stud",
    accessoriesZh: "黑色注塑针织冷帽扣合于头顶凸粒",
    faceEn: "flat 2D pad-printed cheeky smirk minifigure face with one raised brow",
    faceZh: "纯平2D移印挑眉坏笑人仔五官"
  },
  "castle-knight": {
    labelZh: "中世纪积木城堡骑士 (Medieval Castle Knight)",
    labelEn: "Medieval Brick Castle Knight Minifigure",
    defaultRig: "classic-minifig",
    defaultMaterial: "glossy-abs",
    headColor: "Classic Bright Yellow #FECD16",
    primaryColor: "Metallic Slate #64748B (Armor Print)",
    secondaryColor: "Dark Bluish Gray #475569",
    accentColor: "Crimson Plume #DC2626 & Silver Broadsword",
    outfitEn: "metallic-slate trapezoidal armor torso with printed red-and-gold shield crest and belt, dark-gray curved arms with yellow C-claws, dark-gray T-hip and dual legs",
    outfitZh: "金属深灰铠甲梯形躯干印红金盾纹徽章与腰带、深灰弯曲手臂配黄C型爪、深灰T型髋部与双腿",
    accessoriesEn: "molded slate knight helmet with raised visor and bright red plume, silver brick broadsword with gold crossguard clipped into the right C-claw",
    accessoriesZh: "注塑金属灰面甲骑士头盔配鲜红羽饰、右C型爪竖直卡扣金护手银色积木阔剑",
    faceEn: "flat 2D pad-printed heroic determined grin face framed cleanly beneath the open helmet visor",
    faceZh: "面甲下方清晰可见的纯平2D移印英勇露齿笑表情"
  },
  "fire-rescue": {
    labelZh: "积木消防救援队员 (Brick Fire Rescue)",
    labelEn: "Brick City Fire Rescue Minifigure",
    defaultRig: "classic-minifig",
    defaultMaterial: "glossy-abs",
    headColor: "Classic Bright Yellow #FECD16",
    primaryColor: "Charcoal Turnout Coat #181C26",
    secondaryColor: "Charcoal #181C26",
    accentColor: "Crimson Fire Helmet #DC2626 & Yellow Reflective Stripes",
    outfitEn: "charcoal trapezoidal fire-rescue jacket with printed yellow-silver reflective stripes and belt, dark curved arms with yellow C-claws, charcoal T-hip and legs",
    outfitZh: "炭黑消防服梯形躯干印黄银反光带、弯曲手臂配黄C型爪、炭黑T型髋部与双腿",
    accessoriesEn: "molded bright-red flared fire helmet with gold front shield",
    accessoriesZh: "亮红色注塑后延消防头盔配金色前盾牌",
    faceEn: "flat 2D pad-printed focused minifigure face with determined brows",
    faceZh: "纯平2D移印冷静专注人仔表情"
  },
  "brick-zombie": {
    labelZh: "沙绿积木丧尸人仔 (Sand-Green Brick Zombie)",
    labelEn: "Classic Sand-Green Brick Zombie Minifigure",
    defaultRig: "classic-minifig",
    defaultMaterial: "glossy-abs",
    headColor: "Sand Green #86AC74",
    primaryColor: "Reddish Brown #784A2C (Tattered Suit)",
    secondaryColor: "Dark Slate #334155",
    accentColor: "Lime #A3E635",
    outfitEn: "weathered reddish-brown trapezoidal torso with printed torn lapel, sand-green C-shaped claw hands held stiffly forward at 90 degrees, dark-slate T-hip and legs",
    outfitZh: "做旧红棕破西装梯形躯干、沙绿色C型夹爪手平举向前90度、深灰蓝T型髋部与双腿",
    accessoriesEn: "unbranded sand-green open hollow top head stud (zero hairpiece for clean crowd silhouettes)",
    accessoriesZh: "无发无帽的纯沙绿色中空头顶凸粒（群体追逐镜头轮廓清晰）",
    faceEn: "flat 2D pad-printed comedic dazed minifigure zombie face with asymmetrical ring eyes and wavy line mouth",
    faceZh: "纯平2D移印喜剧呆滞大小眼与波浪嘴人仔表情"
  }
};

export const FACE_OVERRIDES = {
  smile: {
    en: "iconic classic 2D pad-printed minifigure Smile (:)) with glossy black dot eyes, crisp white catchlights, and curved smile arc",
    zh: "经典纯平2D移印人仔微笑(:))（黑豆眼带白高光点与弧线嘴）"
  },
  deadpan: {
    en: "flat 2D pad-printed minifigure Deadpan (-_-) with flat horizontal line eyes and tiny straight mouth line",
    zh: "纯平2D移印淡定死鱼眼(-_-)人仔表情"
  },
  smirk: {
    en: "flat 2D pad-printed Cheeky Smirk with asymmetrical raised brow and confident sideways grin",
    zh: "纯平2D移印挑眉坏笑人仔表情"
  },
  grin: {
    en: "flat 2D pad-printed Big Grin (:D) with glossy round eyes and open D-shaped smile with white teeth bar",
    zh: "纯平2D移印活力露齿大笑(:D)人仔表情"
  },
  shocked: {
    en: "flat 2D pad-printed Shocked (O_O) with wide white sclera rings, directional black pupils, worried brows, and O-shaped gasp mouth",
    zh: "纯平2D移印震惊圆圈眼(O_O)配定向黑瞳孔与惊呼圆嘴"
  },
  tears: {
    en: "flat 2D pad-printed Crying (T_T) with worried brows and cyan waterfall tear stripes",
    zh: "纯平2D移印委屈八字眉与青蓝瀑布眼泪条纹"
  },
  angry: {
    en: "flat 2D pad-printed Fierce (>_<) with sharp V-angled brows and clenched grimace",
    zh: "纯平2D移印V字皱眉愤怒人仔表情"
  },
  dizzy: {
    en: "flat 2D pad-printed KO Dizzy (X_X) with crossed ink eyes and flat stunned mouth",
    zh: "纯平2D移印眩晕叉叉眼(X_X)宕机表情"
  },
  sleepy: {
    en: "flat 2D pad-printed sleepy half-lidded commuter eyes with tiny yawn mouth",
    zh: "纯平2D移印半睁困倦眼与迷你哈欠嘴"
  },
  suspicious: {
    en: "flat 2D pad-printed suspicious narrowed side-eye squint with asymmetrical left-up-right-down brows and tight flat mouth",
    zh: "纯平2D移印高低眉斜眼警惕眯视配紧抿平嘴"
  }
};

export const COMPANIONS = {
  "orange-cat": {
    nameEn: "Molded Glossy Orange LEGO Cat",
    nameZh: "高光注塑乐高橘猫",
    specEn:
      "glossy injection-molded ABS sitting orange tabby LEGO cat companion with sculpted pointed ears, creamy white chest oval, curved white-tipped tail, poseable swiping front paw, and flat 2D pad-printed green eyes capable of switching from innocent wide stare to half-lidded smug defiance (zero realistic fur strands)",
    specZh:
      "高光注塑ABS坐姿乐高橘白条纹小猫（立体尖耳、奶油白肚皮、白尖卷尾、可抬起推杯的前爪，纯平2D移印绿豆眼支持无辜大眼与半眯挑衅眼切换；零真实毛发丝）"
  },
  "brick-dragon": {
    nameEn: "Brick-Built Green Castle Dragon",
    nameZh: "积木拼搭绿色城堡小龙",
    specEn:
      "brick-built interlocking plastic dragon companion assembled strictly from glossy ABS bricks, wedge slopes, exposed circular top studs, 1x1 yellow round stud eyes, hinged flat red brick wing plates, and a translucent trans-orange flame stud burst (zero realistic scales, zero organic bat membrane wings, non-voxel)",
    specZh:
      "纯正高光ABS积木拼搭城堡小龙（带顶面外露圆形凸粒、斜坡砖吻部、1x1黄色圆粒豆眼、铰链扇动的红色扁平积木翼板与透明橙色火焰颗粒；严禁真实爬行动物鳞片或写实皮膜翼，非MC体素）"
  },
  "brick-dog": {
    nameEn: "Brick-Built Golden Puppy",
    nameZh: "积木拼搭小黄犬",
    specEn:
      "compact brick-built interlocking plastic puppy constructed from warm-tan glossy ABS 1x2 bricks, slope ears, exposed back studs, and 1x1 black round tile eyes (zero realistic fur strands or wet animal nose)",
    specZh: "微缩暖棕高光ABS积木小狗（斜坡砖小耳、背部带经典凸粒、1x1黑色圆片眼；无写实毛发与湿鼻头）"
  },
  "brick-cat": {
    nameEn: "Brick-Built Calico Cat",
    nameZh: "积木拼搭三花猫",
    specEn:
      "miniature brick-built glossy ABS cat built from stacked white, orange, and charcoal 1x1 plates, triangular cheese-slope ears, exposed circular studs, and pad-printed dot eyes (zero realistic fur)",
    specZh: "白橘黑三色1x1积木薄片拼搭的三花猫（奶酪斜坡三角耳、外露圆粒、移印豆眼；无写实毛发）"
  },
  "micro-drone": {
    nameEn: "Brick-Built Space Camera Drone",
    nameZh: "积木拼搭太空跟拍无人机",
    specEn:
      "miniature white-and-trans-blue glossy ABS brick hovering drone built from a 2x2 round brick body, trans-cyan 1x1 radar dish eye, exposed top studs, and twin clip-hinged thruster cones",
    specZh: "白青配色高光ABS圆砖拼搭悬浮无人机（透明蓝1x1雷达圆片镜头眼、顶面外露圆粒、卡扣铰链双推进器）"
  }
};

export const RIGS = {
  "classic-minifig": {
    label: "Classic Minifigure (4-brick-tall canonical proportions: hollow top stud, trapezoid torso, curved arms + C-claws, T-hip + dual legs)",
    geometryEn:
      "canonical interlocking-brick minifigure proportions (cylindrical glossy ABS head with unbranded open hollow top stud or clip-on headgear, tapered trapezoidal torso narrower at shoulders and wider at waist, angled curved arms ending in glossy C-shaped claw hands, distinct T-shaped hip pelvis divider with dual hinged rectangular legs and front toe steps)",
    geometryZh:
      "纯正经典积木人仔比例（高光ABS圆柱头配无标中空顶凸粒或注塑头饰、上窄下宽的梯形躯干、弯曲斜展手臂配高光C型夹爪手、独立T型髋部腰带与带前脚趾台阶的铰链双腿）"
  },
  "short-legs": {
    label: "Short-Legs Kid Minifigure (3.5-brick-tall unhinged short legs, trapezoid torso, C-claws)",
    geometryEn:
      "compact short-leg brick minifigure proportions (cylindrical glossy ABS head with open top stud, tapered trapezoidal torso, angled curved arms with C-shaped claw hands, T-hip bar above stubby unhinged short brick legs)",
    geometryZh: "短腿萌版积木人仔比例（中空顶凸粒圆柱头、梯形躯干、弯曲手臂配C型夹爪手、T型髋部配不可折弯短款积木腿）"
  },
  "brick-built-mech": {
    label: "Minifigure-Scale Brick-Built Mech (exposed studs, ball/clip joints, C-claw manipulators)",
    geometryEn:
      "minifigure-scale brick-built articulated mech assembled from glossy ABS plates, wedge slopes, exposed circular brick studs, mechanical ball-and-clip joints, and large C-shaped claw manipulators",
    geometryZh: "人仔比例高光ABS积木拼搭机甲（外露圆形颗粒、斜坡护甲、球形卡扣机械关节与C型机械爪）"
  }
};

export const MATERIALS = {
  "glossy-abs": {
    label: "High-Gloss Injection-Molded ABS + Studded Baseplate (高光注塑ABS与立体凸粒底板)",
    shaderEn:
      "high-gloss injection-molded ABS plastic bricks with crisp specular highlights on rounded bevels and raised circular baseplate studs (zero embossed brand text on studs), authentic tabletop macro depth of field and clean contact shadows",
    shaderZh:
      "高光注塑ABS塑料积木材质（圆角与立体圆形底板凸粒边缘带清脆高光反射、凸粒顶面纯平无品牌刻字），微缩桌面微距景深与扎实接触阴影"
  },
  "stopmotion-studio": {
    label: "Tabletop Brickfilm Stop-Motion Studio (桌面定格动画摄影棚质感)",
    shaderEn:
      "authentic tabletop brickfilm stop-motion photography aesthetic, 50mm f/2.8 macro shallow depth of field, glossy ABS minifigure sheen, subtle plastic seam lines between stacked bricks and studded baseplates, warm studio key light",
    shaderZh:
      "纯正桌面定格积木电影摄影棚质感，50mm f/2.8微距浅景深，高光ABS人仔与积木层缝清晰可见，脚踩立体凸粒底板，暖调摄影棚主光"
  },
  "trans-neon-brick": {
    label: "Glossy Dark ABS + Translucent Trans-Neon Polycarbonate Bricks (高光深色ABS与透明霓虹积木)",
    shaderEn:
      "glossy dark ABS brick architecture paired with glowing translucent polycarbonate Trans-Light-Blue and Trans-Orange round 1x1 studs and crystals, crisp rim lighting on exposed circular studs",
    shaderZh: "高光深色ABS积木建筑配发光透明蓝/透明橙聚碳酸酯1x1圆粒与晶矿，外露圆形颗粒边缘带清脆轮廓光"
  },
  "vintage-matte": {
    label: "Classic 1980s Satin Tabletop ABS (复古80年代柔光桌面ABS质感)",
    shaderEn:
      "nostalgic 1980s satin-gloss ABS interlocking bricks on classic green or gray studded baseplates, warm tungsten tabletop bounce lighting, crisp pad-printed minifigure faces",
    shaderZh: "复古80年代经典绿/灰凸粒底板配柔光ABS积木，暖调钨丝桌面布光，经典移印人仔表情"
  }
};

export const NEGATIVE_PROMPT_EN =
  "official LEGO wordmark, LEGO logo text embossed on studs, red square LEGO brand badge, copyrighted logos, watermarks, human fingers, five fingers, realistic human hands, knuckles, Roblox R6 flat box torso, Roblox studless barrel head, Roblox fingerless flat rectangular block hands, smooth studless Roblox baseplate, Minecraft sharp voxel cube head, 8x8 pixel texture, realistic human face, 3D protruding nose, skin pores, rubbery noodle limbs, melted soft plastic, motion blur smearing";

export const NEGATIVE_PROMPT_ZH =
  "官方LEGO商标Logo文字，积木凸粒顶面刻字水印，红色方块品牌标志，任何版权水印，人类五指，真实人手，Roblox方形2x2x1直筒箱体躯干，Roblox无凸粒平滑桶状头，Roblox平头无爪实心方柱手，无凸粒平滑Roblox地面，我的世界直角像素方块头，8x8像素贴图，真实人类面部，3D凸起高鼻梁，皮肤毛孔，橡胶面条状弯曲四肢，软化变形塑料，过度运动模糊";

function printHelp() {
  console.log(`Usage: node scripts/minifig_spec.mjs [options]

Generate a geometry-locked LEGO-style Minifigure DNA card, multi-minifigure Cast Lock sheet,
optional Brick-Built Companion DNA, and 3-view turnaround / Cast Acting Sheet prompts.

Options:
  --archetype <id>         Preset: ${Object.keys(ARCHETYPES).join(" | ")} (default: classic-builder)
  --rig <id>               Rig: classic-minifig | short-legs | brick-built-mech
  --material <id>          Shader: ${Object.keys(MATERIALS).join(" | ")}
  --face <id>              Override 2D pad-printed face: ${Object.keys(FACE_OVERRIDES).join(" | ")}
  --name <string>          Minifigure name (default: "Bricky")
  --accessory <str>        Extra English brick accessory to append
  --accessory-zh <str>     Extra Chinese brick accessory to append
  --replace-accessory <s>  Replace preset default accessories completely
  --no-accessories         Strip headgear/accessories to show open hollow top head stud
  --temperament <str>      Performance DNA default temperament
  --signature-gaze <str>   Performance DNA gaze habit
  --signature-gesture <s>  Performance DNA C-claw/body habit
  --conflict-reaction <s>  Performance DNA reaction under pressure
  --acting-moment <str>    Signature one-beat acting moment for Cast Acting Sheets
  --companion <id>         Attach Brick-Built Companion DNA: ${Object.keys(COMPANIONS).join(" | ")}
  --cast <list>            Multi-minifigure cast lock, e.g. "city-commuter:Mo:classic-minifig:sleepy,classic-smiley:Smiley:classic-minifig:deadpan"
  --lang <code>            Output language: en | zh | zh-tw | ja | ko | es | fr | de | pt | ru | zh-en (default: en)
  --out <path>             Write UTF-8 output directly to file
  --json                   Output structured JSON
  --help                   Show this help message`);
}

const SUPPORTED_LANGS = new Set(["en", "zh", "zh-tw", "ja", "ko", "es", "fr", "de", "pt", "ru", "zh-en"]);

export function normalizeLang(code = "en") {
  const clean = String(code || "en").toLowerCase().trim();
  if (clean === "zh-cn") return "zh";
  if (clean === "pt-br") return "pt";
  return SUPPORTED_LANGS.has(clean) ? clean : "en";
}

const HEADERS = {
  en: { title: "Minifigure DNA Card", field: "Field", spec: "Specification", neg: "Anti-Drift Negative Prompt" },
  zh: { title: "积木人仔设定卡", field: "字段", spec: "锁定参数", neg: "负向防串味词" },
  "zh-tw": { title: "積木人偶設定卡", field: "欄位", spec: "鎖定參數", neg: "負向防串味詞" },
  ja: { title: "ミニフィグDNAカード", field: "項目", spec: "固定仕様", neg: "スタイル崩れ防止ネガティブプロンプト" },
  ko: { title: "미니피겨 DNA 카드", field: "항목", spec: "고정 사양", neg: "스타일 왜곡 방지 네거티브 프롬프트" },
  es: { title: "Ficha ADN de Minifigura", field: "Campo", spec: "Especificación", neg: "Prompt Negativo Anti-Deriva" },
  fr: { title: "Fiche ADN de Minifigurine", field: "Champ", spec: "Spécification", neg: "Prompt Négatif Anti-Dérive" },
  de: { title: "Minifigur-DNA-Karte", field: "Feld", spec: "Spezifikation", neg: "Negativ-Prompt gegen Stilabweichung" },
  pt: { title: "Ficha de DNA da Minifigura", field: "Campo", spec: "Especificação", neg: "Prompt Negativo Anti-Desvio" },
  ru: { title: "Карта ДНК минифигурки", field: "Поле", spec: "Спецификация", neg: "Негативный промпт против искажений" },
  "zh-en": { title: "Minifigure DNA Card / 积木人仔设定卡", field: "Field / 字段", spec: "Specification / 锁定参数", neg: "Anti-Drift Negative Prompt / 负向防串味词" }
};

export function parseArgs(argv) {
  const opts = {
    archetype: "classic-builder",
    rig: "",
    material: "",
    face: "",
    name: "Bricky",
    accessory: "",
    accessoryZh: "",
    replaceAccessory: "",
    replaceAccessoryZh: "",
    noAccessories: false,
    temperament: "",
    signatureGaze: "",
    signatureGesture: "",
    conflictReaction: "",
    actingMoment: "",
    companion: "",
    cast: "",
    out: "",
    strict: false,
    lang: "en",
    json: false,
    help: false
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--json") opts.json = true;
    else if (arg === "--strict") opts.strict = true;
    else if (arg === "--no-accessories") opts.noAccessories = true;
    else if (arg === "--archetype" && argv[i + 1]) opts.archetype = argv[++i];
    else if (arg === "--rig" && argv[i + 1]) opts.rig = argv[++i];
    else if (arg === "--material" && argv[i + 1]) opts.material = argv[++i];
    else if (arg === "--face" && argv[i + 1]) opts.face = argv[++i].toLowerCase();
    else if (arg === "--name" && argv[i + 1]) opts.name = argv[++i];
    else if (arg === "--accessory" && argv[i + 1]) opts.accessory = argv[++i];
    else if (arg === "--accessory-zh" && argv[i + 1]) opts.accessoryZh = argv[++i];
    else if (arg === "--replace-accessory" && argv[i + 1]) opts.replaceAccessory = argv[++i];
    else if (arg === "--replace-accessory-zh" && argv[i + 1]) opts.replaceAccessoryZh = argv[++i];
    else if (arg === "--temperament" && argv[i + 1]) opts.temperament = argv[++i];
    else if (arg === "--signature-gaze" && argv[i + 1]) opts.signatureGaze = argv[++i];
    else if (arg === "--signature-gesture" && argv[i + 1]) opts.signatureGesture = argv[++i];
    else if (arg === "--conflict-reaction" && argv[i + 1]) opts.conflictReaction = argv[++i];
    else if (arg === "--acting-moment" && argv[i + 1]) opts.actingMoment = argv[++i];
    else if (arg === "--companion" && argv[i + 1]) opts.companion = argv[++i].toLowerCase();
    else if (arg === "--cast" && argv[i + 1]) opts.cast = argv[++i];
    else if (arg === "--out" && argv[i + 1]) opts.out = argv[++i];
    else if (arg === "--lang" && argv[i + 1]) opts.lang = normalizeLang(argv[++i]);
  }
  return opts;
}

export function buildMinifigSpec(rawOpts = {}) {
  const visIn = rawOpts.visualDNA && typeof rawOpts.visualDNA === "object" ? rawOpts.visualDNA : {};
  const perfIn = rawOpts.performanceDNA && typeof rawOpts.performanceDNA === "object" ? rawOpts.performanceDNA : {};
  const mergedArchetype = visIn.archetype || rawOpts.archetype;
  const mergedRig = visIn.rig || rawOpts.rig;
  const mergedMaterial = visIn.material || rawOpts.material;
  const mergedFace = visIn.face || rawOpts.face;

  if (rawOpts.strict) {
    if (mergedArchetype && !ARCHETYPES[mergedArchetype]) throw new Error(`Unknown --archetype "${mergedArchetype}"`);
    if (mergedRig && !RIGS[mergedRig]) throw new Error(`Unknown --rig "${mergedRig}"`);
    if (mergedMaterial && !MATERIALS[mergedMaterial]) throw new Error(`Unknown --material "${mergedMaterial}"`);
    if (mergedFace && !FACE_OVERRIDES[mergedFace]) throw new Error(`Unknown --face "${mergedFace}"`);
    if (rawOpts.companion && !COMPANIONS[rawOpts.companion]) throw new Error(`Unknown --companion "${rawOpts.companion}"`);
  }

  const archetypeKey = ARCHETYPES[mergedArchetype] ? mergedArchetype : "classic-builder";
  const preset = ARCHETYPES[archetypeKey];
  const rigKey = RIGS[mergedRig] ? mergedRig : preset.defaultRig;
  const materialKey = MATERIALS[mergedMaterial] ? mergedMaterial : preset.defaultMaterial;
  const rig = RIGS[rigKey];
  const material = MATERIALS[materialKey];
  const name = rawOpts.name || "Bricky";

  const faceOverride = mergedFace && FACE_OVERRIDES[mergedFace] ? FACE_OVERRIDES[mergedFace] : null;
  const faceEn = faceOverride ? faceOverride.en : preset.faceEn;
  const faceZh = faceOverride ? faceOverride.zh : preset.faceZh;

  const noAcc = Boolean(visIn.noAccessories ?? rawOpts.noAccessories);
  let accessoriesEn;
  let accessoriesZh;
  if (noAcc) {
    accessoriesEn = "none (bare yellow cylindrical head with exposed unbranded open hollow top stud, zero hats or held gear)";
    accessoriesZh = "无头饰与手持配件（露出经典无刻字中空圆柱头顶凸粒）";
  } else if (rawOpts.replaceAccessory) {
    accessoriesEn = rawOpts.replaceAccessory;
    accessoriesZh = rawOpts.replaceAccessoryZh || rawOpts.replaceAccessory;
  } else {
    accessoriesEn = rawOpts.accessory ? `${preset.accessoriesEn}, ${rawOpts.accessory}` : preset.accessoriesEn;
    accessoriesZh = rawOpts.accessoryZh || rawOpts.accessory ? `${preset.accessoriesZh}，${rawOpts.accessoryZh || rawOpts.accessory}` : preset.accessoriesZh;
  }

  const defaultPerf = DEFAULT_PERFORMANCE_DNA[archetypeKey] || DEFAULT_PERFORMANCE_DNA["classic-builder"];
  const performanceDNA = {
    defaultTemperament: perfIn.defaultTemperament || rawOpts.temperament || defaultPerf.defaultTemperament,
    signatureGaze: perfIn.signatureGaze || rawOpts.signatureGaze || defaultPerf.signatureGaze,
    signatureGesture: perfIn.signatureGesture || rawOpts.signatureGesture || defaultPerf.signatureGesture,
    conflictReaction: perfIn.conflictReaction || rawOpts.conflictReaction || defaultPerf.conflictReaction,
    actingMomentEn: perfIn.actingMomentEn || rawOpts.actingMoment || defaultPerf.actingMomentEn,
    actingMomentZh: perfIn.actingMomentZh || rawOpts.actingMoment || defaultPerf.actingMomentZh
  };

  const visualDNA = {
    archetype: archetypeKey,
    rig: rigKey,
    material: materialKey,
    face: mergedFace || "preset-default",
    noAccessories: noAcc,
    palette: {
      head: preset.headColor,
      primary: preset.primaryColor,
      secondary: preset.secondaryColor,
      accent: preset.accentColor
    }
  };

  const companion = rawOpts.companion && COMPANIONS[rawOpts.companion] ? { id: rawOpts.companion, ...COMPANIONS[rawOpts.companion] } : null;

  const turnaroundPromptEn = [
    `3-view LEGO-style minifigure turnaround reference sheet (front 0°, 3/4 45°, side profile 90°) of "${name}"`,
    rig.geometryEn,
    `wearing ${preset.outfitEn}`,
    `accessories: ${accessoriesEn}`,
    faceEn,
    material.shaderEn,
    "standing on a clean green studded brick baseplate against a soft studio backdrop, zero embossed brand wordmarks on studs, consistent proportions across all three angles --ar 16:9"
  ].join(", ");

  const turnaroundPromptZh = [
    `乐高风积木人仔「${name}」三视图设定表（正面0度、斜侧45度、纯侧面90度）`,
    rig.geometryZh,
    `穿搭：${preset.outfitZh}`,
    `配件：${accessoriesZh}`,
    faceZh,
    material.shaderZh,
    "站在平整绿色立体凸粒底板上（凸粒顶面无品牌刻字），三视图比例与C型爪轮廓完全一致"
  ].join("，");

  return {
    name,
    archetype: archetypeKey,
    labelEn: preset.labelEn,
    labelZh: preset.labelZh,
    rig: rigKey,
    rigLabel: rig.label,
    material: materialKey,
    materialLabel: material.label,
    visualDNA,
    performanceDNA,
    companion,
    locks: {
      geometryEn: rig.geometryEn,
      geometryZh: rig.geometryZh,
      outfitEn: preset.outfitEn,
      outfitZh: preset.outfitZh,
      accessoriesEn,
      accessoriesZh,
      faceEn,
      faceZh,
      shaderEn: material.shaderEn,
      shaderZh: material.shaderZh
    },
    turnaroundPromptEn,
    turnaroundPromptZh,
    negativePromptEn: NEGATIVE_PROMPT_EN,
    negativePromptZh: NEGATIVE_PROMPT_ZH
  };
}

export function buildCastSpec(castString = "", sharedOpts = {}) {
  const tokens = String(castString || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const members = tokens.map((tok, idx) => {
    const [arch, name, rig, face] = tok.split(":").map((s) => (s || "").trim());
    return buildMinifigSpec({
      ...sharedOpts,
      archetype: arch || "classic-builder",
      name: name || `Minifig${idx + 1}`,
      rig: rig || "",
      face: face || ""
    });
  });

  const actingSheetPanelsEn = members.map(
    (m, i) =>
      `Panel ${i + 1} (${m.name} — ${m.rig}): ${m.locks.outfitEn}, ${m.locks.accessoriesEn}; Instant acting beat: ${m.performanceDNA.actingMomentEn}`
  );
  const actingSheetPanelsZh = members.map(
    (m, i) =>
      `第${i + 1}格（${m.name} · ${m.rig}）：${m.locks.outfitZh}，${m.locks.accessoriesZh}；瞬间表演：${m.performanceDNA.actingMomentZh}`
  );

  return {
    castCount: members.length,
    members,
    actingSheetPromptEn: `Cast Acting Reference Sheet for ${members.length} LEGO-style interlocking-brick minifigures on a shared studded studio canvas (identical glossy ABS material, cylindrical stud-top heads, trapezoidal torsos, curved arms with C-shaped claw hands, and T-hip legs across all panels; zero official LEGO wordmarks): ${actingSheetPanelsEn.join(" | ")}`,
    actingSheetPromptZh: `同画幅积木人仔群像表演设定表（共${members.length}位，统一高光ABS材质、中空顶凸粒圆柱头、梯形躯干、弯曲手臂+C型夹爪手与T型髋部双腿，严禁任何官方商标刻字）：${actingSheetPanelsZh.join("｜")}`
  };
}

export function formatMinifigSpecMarkdown(spec, lang = "en") {
  const code = normalizeLang(lang);
  const h = HEADERS[code] || HEADERS.en;
  const isZh = code === "zh" || code === "zh-tw";
  const isBi = code === "zh-en";
  const pick = (en, zh) => (isBi ? `${en} / ${zh}` : isZh ? zh : en);

  const lines = [
    `<!-- lang: ${code} -->`,
    `# ${h.title}: ${spec.name}`,
    "",
    `| ${h.field} | ${h.spec} |`,
    "| --- | --- |",
    `| Archetype | ${pick(spec.labelEn, spec.labelZh)} (\`${spec.archetype}\`) |`,
    `| Rig | \`${spec.rig}\` — ${spec.rigLabel} |`,
    `| Shader | \`${spec.material}\` — ${spec.materialLabel} |`,
    `| Head Color | ${spec.visualDNA.palette.head} |`,
    `| Primary Torso | ${spec.visualDNA.palette.primary} |`,
    `| Hips & Legs | ${spec.visualDNA.palette.secondary} |`,
    `| Accent & Gear | ${spec.visualDNA.palette.accent} |`,
    `| Temperament | \`${spec.performanceDNA.defaultTemperament}\` |`,
    `| Signature Gaze | \`${spec.performanceDNA.signatureGaze}\` |`,
    `| Signature Gesture | \`${spec.performanceDNA.signatureGesture}\` |`,
    `| Conflict Reaction | \`${spec.performanceDNA.conflictReaction}\` |`,
    `| Acting Moment | ${pick(spec.performanceDNA.actingMomentEn, spec.performanceDNA.actingMomentZh)} |`,
    "",
    "## 3-View Turnaround Prompt",
    "",
    "```text",
    isZh ? spec.turnaroundPromptZh : spec.turnaroundPromptEn,
    "```"
  ];

  if (isBi) {
    lines.push("", "```text", spec.turnaroundPromptZh, "```");
  }

  if (spec.companion) {
    lines.push(
      "",
      `## Brick-Built Companion: ${pick(spec.companion.nameEn, spec.companion.nameZh)}`,
      "",
      pick(spec.companion.specEn, spec.companion.specZh)
    );
  }

  lines.push(
    "",
    `## ${h.neg}`,
    "",
    "```text",
    isZh ? spec.negativePromptZh : spec.negativePromptEn,
    "```",
    ""
  );
  return lines.join("\n");
}

export function formatCastSpecMarkdown(cast, lang = "en") {
  const code = normalizeLang(lang);
  const isZh = code === "zh" || code === "zh-tw";
  const parts = [
    `<!-- lang: ${code} -->`,
    `# Brickfilm Cast Lock & Acting Reference Sheet (${cast.castCount} Minifigures)`,
    "",
    "## Shared Cast Acting Sheet Prompt",
    "",
    "```text",
    isZh ? cast.actingSheetPromptZh : cast.actingSheetPromptEn,
    "```",
    ""
  ];
  for (const m of cast.members) {
    parts.push(formatMinifigSpecMarkdown(m, code));
  }
  return parts.join("\n");
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    process.exit(0);
  }
  const result = opts.cast ? buildCastSpec(opts.cast, opts) : buildMinifigSpec(opts);
  const output = opts.json
    ? JSON.stringify(result, null, 2)
    : opts.cast
    ? formatCastSpecMarkdown(result, opts.lang)
    : formatMinifigSpecMarkdown(result, opts.lang);
  if (opts.out) {
    fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
    fs.writeFileSync(path.resolve(opts.out), output, "utf8");
  } else {
    console.log(output);
  }
}
