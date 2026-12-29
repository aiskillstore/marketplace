/**
 * dsh-deai 改写核心：
 *  - 本地确定性修正（库存词/套话替换、标点、句首连接词删除）——零 token、可撤销；
 *  - 深度改写提示词（发给宿主模型）——保留事实与代码，只改文字质感；
 *  - 改写结果对比（改前/改后扫描 + 字符级差异摘要）。
 */
import { maskText, scan } from './scan.js';

const CJK = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/;

/**
 * 词级替换表：[匹配, 替换]。
 * 中文按字面匹配；英文按词边界、忽略大小写匹配（保留首字母大小写）。
 * 替换为空串时，会顺带吃掉紧跟的一个中英文逗号/空格。
 */
const ZH_REPLACEMENTS = [
  // 黑话 / 行话
  ['赋能', '帮助'], ['深度赋能', '帮助'], ['抓手', '切入点'], ['闭环', '完整流程'],
  ['打法', '做法'], ['全方位', '全面'], ['多维度', '多角度'], ['助力', '帮助'],
  ['旨在', '意在'], ['致力于', '专注于'], ['保驾护航', '保障'], ['护航', '保障'],
  // 夸大与程度词
  ['显著提升', '明显提高'], ['极大提升', '大幅提高'], ['大幅提升', '明显提高'],
  ['至关重要', '很关键'], ['至关重要', '很关键'], ['尤为重要', '特别重要'],
  ['不可或缺', '少不了'], ['举足轻重', '很重要'], ['不言而喻', '很明显'],
  ['毋庸置疑', '显然'], ['毋庸置疑的是', '显然'], ['不可否认的是', '确实'],
  ['显而易见', '很明显'], ['具有里程碑意义', '意义重大'], ['里程碑式的', '重要的'],
  ['具有深远影响', '影响很大'], ['意义深远', '影响很大'], ['影响深远', '影响很大'],
  ['具有重大意义', '意义重大'], ['具有重要作用', '起重要作用'], ['发挥重要作用', '起重要作用'],
  ['发挥着重要作用', '起着重要作用'], ['具有重要意义', '很重要'], ['具有重要价值', '很有价值'],
  ['前所未有的', '少见的'], ['颠覆性', '根本性'], ['无限可能', '很多可能'],
  ['广泛关注', '很多人关注'], ['引起广泛关注', '引起很多人关注'], ['引起了广泛关注', '引起很多人关注'],
  ['引发了广泛关注', '引起很多人关注'], ['受到广泛关注', '受到很多人关注'],
  ['引发热议', '引起讨论'], ['引起热议', '引起讨论'], ['引发思考', '让人思考'],
  ['令人深思', '值得想一想'], ['发人深省', '值得想一想'], ['耐人寻味', '值得回味'],
  // 套话开头 / 结尾
  ['深入探讨', '讨论'], ['深入剖析', '分析'], ['深入探究', '研究'], ['浅谈', '谈谈'],
  ['随着科技的快速发展', '随着技术发展'], ['随着人工智能的快速发展', '随着 AI 发展'],
  ['在当今这个时代', '现在'], ['在当今时代', '现在'], ['众所周知', '大家知道'],
  ['随着时代的发展', '随着时间推移'], ['在这个日新月异的时代', '现在'],
  ['值得注意的是', '需要注意的是'], ['需要指出的是', '需要说明的是'],
  ['总而言之', '总之'], ['综上所述', '总之'], ['总的来说', '总之'],
  ['由此可见', '所以'], ['换句话说', '也就是说'], ['换言之', '也就是说'],
  ['正如前文所述', '前面说过'], ['如前所述', '前面说过'],
  ['让我们一起', '我们'], ['携手共进', '一起努力'], ['共创美好未来', '一起把事情做好'],
  ['共同迎接', '迎接'], ['谱写新篇章', '做出成绩'], ['开启新篇章', '开始新阶段'],
  ['未来可期', '以后会更好'], ['美好画卷', '好的前景'], ['画卷', '画面'], ['崭新篇章', '新阶段'],
  ['新征程', '新阶段'], ['蓝图', '规划'], ['浪潮', '潮流'],
  // 升华动词
  ['深刻变革', '大变化'], ['巨大变革', '大变化'], ['焕发出', '显出'], ['焕发新生', '重新活跃起来'],
  ['焕然一新', '变了样'], ['熠熠生辉', '闪亮'], ['璀璨夺目', '明亮'], ['生机勃勃', '有活力'],
  ['蓬勃发展', '快速发展'], ['突飞猛进', '进步很快'], ['日新月异', '变化很快'],
  ['层出不穷', '不断出现'], ['方兴未艾', '正在兴起'], ['如火如荼', '热烈'],
  ['应运而生', '随之出现'], ['纷至沓来', '纷纷到来'], ['蜂拥而至', '纷纷到来'],
  ['琳琅满目', '种类很多'], ['目不暇接', '看不完'], ['数不胜数', '很多'], ['不计其数', '很多'],
  ['翻天覆地', '巨大变化'], ['翻天覆地的变化', '巨大变化'], ['沧海桑田', '巨大变化'],
  ['脱胎换骨', '彻底改变'], ['浴火重生', '重新崛起'], ['凤凰涅槃', '重新崛起'], ['破茧成蝶', '转变'],
  ['今非昔比', '和过去不一样了'], ['有声有色', '热闹'], ['可圈可点', '不错'],
  ['淋漓尽致', '充分'], ['完美诠释', '很好地说明'], ['生动诠释', '很好地说明'],
  ['有力诠释', '很好地说明'], ['完美诠释了', '很好地说明了'], ['生动诠释了', '很好地说明了'],
  ['凝聚', '集中'], ['彰显', '显示'], ['彰显出', '显出'], ['诠释', '解释'],
  ['折射出', '反映出'], ['勾勒出', '画出'], ['描绘出', '描述'], ['赋予', '给'],
  ['承载着', '带着'], ['见证着', '看到'], ['见证了', '看到'], ['见证', '看到'],
  ['筑牢', '打好'], ['夯实', '打好'], ['擘画', '规划'], ['锚定', '确定'],
  ['精准发力', '找准重点'], ['持续发力', '继续推进'], ['再上新台阶', '再提高一步'],
  ['注入新动能', '带来新动力'], ['注入新活力', '带来新活力'], ['注入了新活力', '带来了新活力'],
  ['注入新的活力', '带来了新的活力'], ['开辟新空间', '打开新空间'], ['打开新局面', '打开新局'],
  ['引领未来', '影响未来'], ['深刻影响', '影响很大'], ['日益成为', '越来越成为'],
  ['日益凸显', '越来越明显'], ['日益增长', '不断增长'], ['飞速发展', '快速发展'],
  ['广泛认可', '很多人认可'], ['备受关注', '受到很多关注'], ['备受瞩目', '受到很多关注'],
  ['奠定了坚实基础', '打下了基础'], ['奠定了坚实的基础', '打下了基础'],
  ['提供了有力支撑', '提供了支持'], ['注入了强大动力', '带来了很大动力'],
  ['焕发出勃勃生机', '显出活力'], ['展现出', '显示出'], ['展现了', '显示出'], ['展示了', '显示出'],
  ['集中体现了', '体现了'], ['充分体现了', '体现了'], ['充分彰显', '显示出'],
  ['凸显出', '显出'], ['昭示着', '表明'], ['预示着', '意味着'], ['标志着', '说明'],
  ['深刻地改变了', '改变了'], ['深刻改变了', '改变了'], ['极大地', '大大'], ['显著地', '明显'],
];

const EN_REPLACEMENTS = [
  // verbs
  ['leverage', 'use'], ['leverages', 'uses'], ['leveraging', 'using'], ['leveraged', 'used'],
  ['utilize', 'use'], ['utilizes', 'uses'], ['utilizing', 'using'], ['utilized', 'used'],
  ['delve into', 'look into'], ['delve deeper into', 'look more closely at'], ['delves into', 'looks into'],
  ['delving into', 'looking into'], ['dive into', 'look into'], ['diving into', 'looking into'],
  ['delve', 'dig'], ['delves', 'digs'], ['delving', 'digging'],
  ['embark on', 'start'], ['embark on a journey', 'start'], ['embarks on', 'starts'], ['embarking on', 'starting'],
  ['embark', 'start'], ['embarks', 'starts'], ['embarking', 'starting'],
  ['foster', 'encourage'], ['fosters', 'encourages'], ['fostering', 'encouraging'], ['fostered', 'encouraged'],
  ['facilitate', 'help'], ['facilitates', 'helps'], ['facilitating', 'helping'], ['facilitated', 'helped'],
  ['empower', 'help'], ['empowers', 'helps'], ['empowering', 'helping'], ['empowered', 'helped'],
  ['unleash', 'free'], ['unleashes', 'frees'], ['unleashing', 'freeing'],
  ['harness', 'use'], ['harnesses', 'uses'], ['harnessing', 'using'], ['harnessed', 'used'],
  ['spearhead', 'lead'], ['spearheads', 'leads'], ['spearheading', 'leading'],
  ['reimagine', 'rethink'], ['reimagines', 'rethinks'], ['reimagining', 'rethinking'],
  ['revolutionize', 'change'], ['revolutionizes', 'changes'], ['revolutionizing', 'changing'], ['revolutionized', 'changed'],
  ['supercharge', 'boost'], ['supercharges', 'boosts'], ['supercharging', 'boosting'],
  ['unlock', 'open'], ['unlocks', 'opens'], ['unlocking', 'opening'],
  ['elevate', 'raise'], ['elevates', 'raises'], ['elevating', 'raising'],
  ['underscore', 'show'], ['underscores', 'shows'], ['underscoring', 'showing'],
  ['underpin', 'support'], ['underpins', 'supports'], ['underpinning', 'supporting'],
  ['epitomize', 'show'], ['epitomizes', 'shows'], ['epitomizing', 'showing'],
  ['illuminate', 'explain'], ['illuminates', 'explains'], ['illuminating', 'explaining'],
  ['navigate', 'work through'], ['navigates', 'works through'], ['navigating', 'working through'],
  ['pave the way for', 'prepare for'], ['paves the way for', 'prepares for'], ['paving the way for', 'preparing for'],
  ['set the stage for', 'prepare for'], ['sets the stage for', 'prepares for'],
  ['shed light on', 'explain'], ['sheds light on', 'explains'], ['shedding light on', 'explaining'],
  ['stand as a', 'is a'], ['stands as a', 'is a'], ['stood as a', 'was a'],
  ['serve as a', 'is a'], ['serves as a', 'is a'], ['serve as an', 'is an'], ['serves as an', 'is an'],
  ['play a crucial role in', 'be key to'], ['plays a crucial role in', 'is key to'], ['played a crucial role in', 'was key to'],
  ['play a pivotal role in', 'be key to'], ['plays a pivotal role in', 'is key to'], ['played a pivotal role in', 'was key to'],
  ['play a vital role in', 'be key to'], ['plays a vital role in', 'is key to'], ['played a vital role in', 'was key to'],
  ['play a key role in', 'be key to'], ['plays a key role in', 'is key to'], ['played a key role in', 'was key to'],
  ['play an important role in', 'be important for'], ['plays an important role in', 'is important for'],
  ['usher in', 'bring in'], ['ushers in', 'brings in'], ['ushering in', 'bringing in'],
  ['paint a picture', 'describe'], ['paints a picture', 'describes'], ['painting a picture', 'describing'],
  ['resonate with', 'appeal to'], ['resonates with', 'appeals to'], ['resonating with', 'appealing to'],
  ['take a closer look at', 'look closely at'], ['takes a closer look at', 'looks closely at'],
  ['opens up new possibilities', 'creates new options'], ['open up new possibilities', 'create new options'],
  ['opened up new possibilities', 'created new options'], ['unlocks new possibilities', 'creates new options'],
  ['unlock new possibilities', 'create new options'], ['unleash the power of', 'make full use of'],
  ['unleash the potential of', 'make full use of'], ['unlock the potential of', 'make full use of'],
  ['unlock the full potential of', 'make full use of'],
  // adjectives / nouns
  ['cutting-edge', 'advanced'], ['state-of-the-art', 'advanced'], ['groundbreaking', 'new'],
  ['revolutionary', 'new'], ['game-changing', 'important'], ['transformative', 'far-reaching'],
  ['innovative', 'new'], ['unprecedented', 'new'], ['robust', 'strong'], ['seamless', 'smooth'],
  ['seamlessly', 'smoothly'], ['meticulous', 'careful'], ['meticulously', 'carefully'],
  ['comprehensive', 'thorough'], ['multifaceted', 'varied'], ['holistic', 'whole'],
  ['pivotal', 'key'], ['paramount', 'most important'], ['crucial', 'key'], ['vital', 'key'],
  ['nuanced', 'subtle'], ['intricate', 'complex'], ['intricacies', 'details'],
  ['the intricacies of', 'the details of'], ['vibrant', 'lively'], ['bustling', 'busy'],
  ['breathtaking', 'impressive'], ['awe-inspiring', 'impressive'], ['world-class', 'top'],
  ['best-in-class', 'top'], ['mission-critical', 'essential'], ['next-level', 'much better'],
  ['tapestry', 'mix'], ['rich tapestry', 'rich mix'], ['diverse tapestry', 'diverse mix'],
  ['the grand tapestry of', 'the mix of'], ['the tapestry of', 'the mix of'],
  ['landscape', 'field'], ['realm', 'area'], ['synergy', 'combined effect'], ['synergies', 'combined effects'],
  ['paradigm', 'model'], ['journey', 'process'], ['testament', 'proof'], ['a testament to', 'proof of'],
  ['beacon', 'guide'], ['cornerstone', 'basis'], ['bedrock', 'base'],
  ['a wide range of', 'many'], ['a variety of', 'many'], ['a plethora of', 'many'], ['a myriad of', 'many'],
  ['an array of', 'many'], ['a wealth of', 'much'], ['a treasure trove of', 'many'],
  ['ever-evolving', 'changing'], ['ever-changing', 'changing'], ['fast-paced', 'busy'],
  ['game-changer', 'big change'], ['a game-changer for', 'a big change for'], ['the game-changer', 'the big change'],
  ['in today\'s fast-paced world', 'today'], ['in today\'s digital age', 'today'], ['in today\'s world', 'today'],
  ['in the ever-evolving landscape of', 'in'], ['in an era of', 'in'], ['in the realm of', 'in'],
  ['in the field of', 'in'], ['in the world of', 'in'], ['in the landscape of', 'in'],
  ['at the forefront of', 'leading'], ['at the heart of', 'at the center of'],
  ['a new era of', 'a new period of'], ['a pivotal role', 'a key role'], ['a crucial role', 'a key role'],
  ['a vital role', 'a key role'], ['an important role', 'a key role'], ['the pivotal role', 'the key role'],
  ['the crucial role', 'the key role'], ['deep dive', 'close look'], ['let\'s dive in', 'let\'s start'],
  ['let\'s explore', 'let\'s look at'], ['let\'s delve into', 'let\'s look at'],
  ['the key takeaway is', 'the main point is'], ['the takeaway is', 'the point is'],
  ['the bottom line is', 'the point is'], ['in a nutshell', 'in short'], ['last but not least', 'finally'],
  ['without further ado', 'directly'], ['at the end of the day', 'in the end'],
  // transitions / openers (sentence-start or filler)
  ['it is worth noting that', 'note that'], ['it\'s worth noting that', 'note that'],
  ['it is important to note that', 'note that'], ['it\'s important to note that', 'note that'],
  ['it is worth noting', 'note'], ['it is important to note', 'note'],
  ['it goes without saying that', 'clearly'], ['needless to say', 'clearly'],
  ['in conclusion', ''], ['in summary', ''], ['to sum up', ''], ['ultimately', 'finally'],
  ['furthermore', 'also'], ['moreover', 'also'], ['additionally', 'also'],
  ['however', 'but'], ['therefore', 'so'], ['nevertheless', 'still'], ['nonetheless', 'still'],
  ['consequently', 'so'], ['in essence', 'basically'], ['essentially', 'basically'],
  ['fundamentally', 'basically'], ['in other words', 'that is'], ['that said', 'still'],
  ['having said that', 'still'], ['this underscores', 'this shows'], ['this highlights', 'this shows'],
  ['in this article, we will', 'we'], ['in this section, we will', 'we'],
  ['this article aims to', 'this article'], ['the purpose of this article is to', 'this article'],
  ['as such', 'so'], ['as we navigate', 'as we deal with'],
  ['navigate the complexities of', 'deal with'], ['navigating the complexities of', 'dealing with'],
  ['let\'s delve into', 'let\'s look at'], ['let\'s explore how', 'let\'s see how'],
];

const ZH_PUNCT_FIXES = [
  { re: /\*\*([^*\n]{1,80})\*\*/g, replace: (_m, inner) => inner, reason: '去掉加粗，重点交给内容和句式' },
  { re: /！/g, replace: () => '。', reason: '感叹号改句号，情绪靠事实和动作' },
];

const EN_PUNCT_FIXES = [
  { re: /\*\*([^*\n]{1,80})\*\*/g, replace: (_m, inner) => inner, reason: 'remove bold emphasis' },
  { re: /!(?=\s|$)/g, replace: () => '.', reason: 'replace exclamation marks with periods' },
];

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 把中文词表编译为字面量正则；英文编译为带边界的忽略大小写正则。 */
function compileReplacementRules() {
  const rules = [];
  for (const [from, to] of ZH_REPLACEMENTS) {
    if (!CJK.test(from)) continue;
    rules.push({ from, to, re: new RegExp(escapeRegExp(from), 'g'), lang: 'zh' });
  }
  for (const [from, to] of EN_REPLACEMENTS) {
    const body = from.split(/\s+/).map(escapeRegExp).join('\\s+');
    rules.push({
      from,
      to,
      re: new RegExp(`\\b${body}\\b`, 'gi'),
      lang: 'en',
    });
  }
  // 长短语优先，避免 "a pivotal role" 被 "pivotal" 抢先替换
  return rules.sort((a, b) => b.from.length - a.from.length);
}

const REPLACEMENT_RULES = compileReplacementRules();

function matchCase(original, replacement) {
  if (!replacement) return replacement;
  if (/^[A-Z]/.test(original) && /^[a-z]/.test(replacement)) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function collectPhraseCandidates(text) {
  const masked = maskText(text);
  const candidates = [];
  for (const rule of REPLACEMENT_RULES) {
    rule.re.lastIndex = 0;
    let m;
    while ((m = rule.re.exec(masked)) !== null) {
      if (m[0].length === 0) { rule.re.lastIndex++; continue; }
      const start = m.index;
      const end = start + m[0].length;
      let replacement = matchCase(m[0], rule.to);
      if (replacement === '') {
        // 吃掉紧跟的逗号/空格，避免留下悬空标点
        let e = end;
        while (e < text.length && /[，,、\s]/.test(text[e])) e++;
        candidates.push({ start, end: e, original: text.slice(start, end), replacement: '', rule });
      } else {
        candidates.push({ start, end, original: m[0], replacement, rule });
      }
    }
  }
  // 选最长、最靠前的候选，丢弃重叠
  candidates.sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start);
  const chosen = [];
  for (const c of candidates) {
    if (chosen.some((x) => c.start < x.end && x.start < c.end)) continue;
    chosen.push(c);
  }
  return chosen.sort((a, b) => a.start - b.start);
}

function collectPunctCandidates(text, language) {
  const masked = maskText(text);
  const fixes = language === 'en' ? EN_PUNCT_FIXES : ZH_PUNCT_FIXES;
  const out = [];
  for (const fix of fixes) {
    if (!fix.reason) continue;
    fix.re.lastIndex = 0;
    let m;
    while ((m = fix.re.exec(masked)) !== null) {
      if (m[0].length === 0) { fix.re.lastIndex++; continue; }
      const replacement = typeof fix.replace === 'function' ? fix.replace(...m) : m[0].replace(fix.re, fix.replace);
      if (replacement === m[0]) continue;
      out.push({ start: m.index, end: m.index + m[0].length, original: text.slice(m.index, m.index + m[0].length), replacement, rule: { from: m[0], to: replacement, reason: fix.reason } });
    }
  }
  return out.filter((c, i, arr) => arr.findIndex((x) => x.start === c.start && x.end === c.end) === i);
}

/**
 * 为文本生成改写问题清单。
 * 带 replacement 的问题可本地确定性应用；不带的是给模型/作者的改写建议。
 * @param {string} text
 * @param {{profile?: string, maxSuggestions?: number}} [options]
 */
export function analyze(text, options = {}) {
  const raw = typeof text === 'string' ? text : '';
  const base = scan(raw, { profile: options.profile });
  const language = base.language;
  const maxSuggestions = options.maxSuggestions ?? 12;

  const phraseCands = collectPhraseCandidates(raw);
  const punctCands = collectPunctCandidates(raw, language);

  // 合并替换候选（同一 span 只留一个，词级优先）
  const fixMap = new Map();
  for (const c of phraseCands) fixMap.set(`${c.start}:${c.end}`, c);
  for (const c of punctCands) {
    const key = `${c.start}:${c.end}`;
    if (!fixMap.has(key)) fixMap.set(key, c);
  }
  const fixes = [...fixMap.values()].sort((a, b) => a.start - b.start || a.end - b.end);

  const issues = [];
  let id = 0;
  for (const c of fixes) {
    const isPunct = punctCands.includes(c);
    issues.push({
      id: `fix-${id++}`,
      kind: 'auto',
      type: isPunct ? 'punctuation' : 'wording',
      title: isPunct ? '标点/强调' : '套话替换',
      span: { start: c.start, end: c.end },
      original: c.original,
      replacement: c.replacement,
      explanation: isPunct
        ? c.rule.reason
        : `「${c.rule.from}」→「${c.rule.to || '删去'}」：${c.rule.from}是模板化表达，换成更朴素的说法。`,
      advice: '可直接应用，也可只应用其中一部分。',
    });
  }

  // 结构性/不可自动替换的问题：附上证据位置
  const manualFindings = base.findings
    .filter((f) => {
      if (f.category === 'structure' || f.category === 'punctuation') return true;
      return f.evidence.some((e) => !fixes.some((c) => c.original.toLowerCase() === e.text.toLowerCase() || c.original.toLowerCase().includes(e.text.toLowerCase())));
    })
    // 结构性建议名额优先，避免被前面的词级建议挤掉
    .sort((a, b) => Number(b.category === 'structure') - Number(a.category === 'structure'));
  let suggestionCount = 0;
  for (const f of manualFindings) {
    if (suggestionCount >= maxSuggestions) break;
    const spans = [];
    if (f.category === 'structure' && f.detail) {
      const m = /「([^」]{2,40})」/.exec(f.detail);
      if (m) {
        const idx = raw.indexOf(m[1]);
        if (idx >= 0) spans.push({ start: idx, end: idx + m[1].length, original: m[1] });
      }
    }
    if (spans.length === 0) {
      for (const e of f.evidence || []) {
        const idx = raw.toLowerCase().indexOf(String(e.text).toLowerCase());
        if (idx >= 0) spans.push({ start: idx, end: idx + String(e.text).length, original: raw.slice(idx, idx + String(e.text).length) });
        if (spans.length >= 3) break;
      }
    }
    if (spans.length === 0 && raw.length > 0) {
      // 结构性建议没有具体引文时，挂到首句上作为整体改写提示
      const firstEnd = (() => {
        const m = /[。！？!?.\n]/.exec(raw);
        return m ? m.index + 1 : raw.length;
      })();
      spans.push({ start: 0, end: firstEnd, original: raw.slice(0, firstEnd) });
    }
    for (const s of spans) {
      if (suggestionCount >= maxSuggestions) break;
      issues.push({
        id: `sug-${id++}`,
        kind: 'suggestion',
        type: f.category,
        title: f.title,
        span: { start: s.start, end: s.end },
        original: s.original,
        replacement: null,
        explanation: f.detail || f.evidence.map((e) => e.text).join('、'),
        advice: f.advice,
      });
      suggestionCount++;
    }
  }

  issues.sort((a, b) => a.span.start - b.span.start || a.span.end - b.span.end);

  return { scan: base, issues, stats: { autoFixable: fixes.length, suggestions: suggestionCount } };
}

/**
 * 应用选中的自动修正。selected 为 issue.id 数组；不传则应用全部自动修正。
 * @returns {{text: string, applied: Array<{id: string, original: string, replacement: string}>}}
 */
export function applyFixes(text, analysis, selectedIds) {
  const raw = typeof text === 'string' ? text : '';
  const issues = (analysis?.issues || []).filter((i) => i.kind === 'auto' && i.replacement !== null);
  const selected = selectedIds ? new Set(selectedIds) : null;
  const chosen = issues
    .filter((i) => !selected || selected.has(i.id))
    .sort((a, b) => b.span.start - a.span.start);

  let out = raw;
  const applied = [];
  let lastStart = Infinity;
  for (const i of chosen) {
    if (i.span.end > lastStart) continue; // 防御：跳过重叠
    out = out.slice(0, i.span.start) + i.replacement + out.slice(i.span.end);
    lastStart = i.span.start;
    applied.push({ id: i.id, original: i.original, replacement: i.replacement });
  }
  return { text: out, applied: applied.reverse() };
}

const PROFILE_LABELS = {
  general: '通用文本（文章、邮件、说明、日常写作）',
  academic: '学术写作（论文、综述、报告）',
  business: '商务与营销（方案、文案、汇报）',
  fiction: '小说与叙事（故事、散文、人物对白）',
};

/** 系统提示词：告诉宿主模型怎么改、什么绝对不能动。 */
export function buildSystemPrompt(profile = 'general') {
  const label = PROFILE_LABELS[profile] || PROFILE_LABELS.general;
  return [
    '你是一位挑剔的文字编辑，擅长把「一眼像模型写的」草稿改成具体、有节奏、像人写的文字。',
    `当前文本类型：${label}。`,
    '',
    '改写原则：',
    '1. 保留原意与全部事实：数字、日期、人名、机构、引用、结论、限定条件一律不改；不新增任何事实、数据或例子。',
    '2. 保持原语言（中文仍是中文，英文仍是英文，中英混排保持混排）与原有 Markdown 结构（标题、列表、表格）。',
    '3. 代码块、行内代码、URL、HTML 标签、命令行、专有名词原样保留，一个字符都不改。',
    '4. 优先删：套话与库存词（赋能、抓手、闭环、至关重要、综上所述、随着……的发展、让我们携手……）、空泛排比与对举、段尾升华、公式化开头结尾、段首连接词、感叹号与加粗强调。',
    '5. 用具体替代抽象：能用动作、细节、例子说清的就不要用形容词；没有具体信息时，宁可把话说短、说平，不要编造细节。',
    '6. 打散节奏：有意混合长句与短句，该一句话成段就一句话成段；避免每段长度、每句长度都差不多。',
    '7. 不要矫枉过正：不要为了「像人」加口头禅、网络流行语、错别字、emoji 或故意的不通顺；原文严谨的地方保持严谨。',
    '8. 只输出改写后的完整文本。不要解释、不要列出改动、不要加任何前言或后记，不要用代码围栏包裹全文。',
  ].join('\n');
}

/** 用户提示词：诊断摘要 + 问题清单 + 原文 + 输出要求。 */
export function buildRewritePrompt(text, analysis, options = {}) {
  const a = analysis || analyze(text, options);
  const lines = [];
  lines.push(`【诊断】AI 味评分 ${a.scan.score}/100（${a.scan.risk}），检测到 ${a.scan.findings.length} 类问题。`);
  for (const f of a.scan.findings.slice(0, 8)) {
    lines.push(`- ${f.title}（扣 ${f.deduction} 分）：${f.advice}`);
  }
  const auto = a.issues.filter((i) => i.kind === 'auto').slice(0, 30);
  if (auto.length > 0) {
    lines.push('');
    lines.push('【建议替换的套话/标点】（可参考，不必逐条照搬；整体改写优先）');
    for (const i of auto) lines.push(`- 「${i.original}」→「${i.replacement || '删去'}」`);
  }
  const sug = a.issues.filter((i) => i.kind === 'suggestion').slice(0, 10);
  if (sug.length > 0) {
    lines.push('');
    lines.push('【重点改写位置】');
    for (const i of sug) lines.push(`- 「${i.original}」：${i.advice}`);
  }
  lines.push('');
  lines.push('【原文】');
  lines.push('<<<');
  lines.push(text);
  lines.push('>>>');
  lines.push('');
  lines.push('请按要求输出改写后的完整文本，只输出正文。');
  return lines.join('\n');
}

/** 比较改写前后：评分变化、命中变化、字符级相似度。 */
export function compareRewrite(before, after, options = {}) {
  const a = scan(before, options);
  const b = scan(after, options);
  const maxLen = Math.max(before.length, after.length, 1);
  const lenDelta = after.length - before.length;
  // 简单编辑距离（Levenshtein，滚动数组）用于估算改动比例；超长文本截断到 6000 字符
  const s1 = before.slice(0, 6000);
  const s2 = after.slice(0, 6000);
  const dist = levenshtein(s1, s2);
  const changeRatio = Math.min(1, dist / Math.max(s1.length, s2.length, 1));
  return {
    before: { score: a.score, risk: a.risk, findings: a.findings.length },
    after: { score: b.score, risk: b.risk, findings: b.findings.length },
    delta: b.score - a.score,
    lengthDelta: lenDelta,
    lengthDeltaPct: Math.round((lenDelta / maxLen) * 1000) / 10,
    changeRatio: Math.round(changeRatio * 1000) / 1000,
    improved: b.score < a.score,
  };
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[b.length];
}
