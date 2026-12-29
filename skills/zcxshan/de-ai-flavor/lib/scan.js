/**
 * dsh-deai 扫描核心：把「AI 味」拆成可解释、可校准的风格信号。
 *
 * 纯函数、零依赖、零网络。它不判断作者，也不承诺绕过任何检测器；
 * 只回答：这段文字在哪些维度上显得模板化、空泛、过度工整。
 */
import {
  CATEGORY_META,
  RULES,
  PROFILE_WEIGHTS,
  STRUCTURE_WEIGHTS,
  ELEVATION,
} from './lexicons.js';

const CJK_RE = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/g;
const WORD_RE = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
const NUM_RE = /\d+(?:\.\d+)?%?/g;
const PROFILES = ['general', 'academic', 'business', 'fiction'];

const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

function countMatches(text, re) {
  return (text.match(re) || []).length;
}

function blank(match) {
  return match.replace(/[^\n]/g, ' ');
}

/**
 * 把代码、行内代码、URL、HTML 标签替换成等长空白，保留换行与下标。
 * 这些区域里的词不应计入风格命中。
 */
export function maskText(text) {
  if (typeof text !== 'string' || text.length === 0) return '';
  let out = text;
  out = out.replace(/```[\s\S]*?```/g, blank);
  out = out.replace(/~~~[\s\S]*?~~~/g, blank);
  out = out.replace(/`[^`\n]*`/g, blank);
  out = out.replace(/https?:\/\/[^\s<>"')\]]+/g, blank);
  out = out.replace(/<\/?[A-Za-z][^>]*>/g, blank);
  out = out.replace(/!\[[^\]]*\]\([^)]*\)/g, blank);
  return out;
}

/** 中文 / 英文 / 中英混排 / 未知。 */
export function detectLanguage(text) {
  if (typeof text !== 'string' || text.trim() === '') return 'unknown';
  const cjk = countMatches(text, CJK_RE);
  // 全大写短缩写（AI、GPT、API…）不算英文词，避免把中文技术文章误判为 mixed。
  const words = (text.match(WORD_RE) || []).filter((w) => !/^[A-Z]{2,6}$/.test(w)).length;
  if (cjk === 0 && words === 0) return countMatches(text, WORD_RE) > 0 ? 'en' : 'unknown';
  if (cjk >= 2 && words >= 2) return 'mixed';
  if (cjk > 0) return 'zh';
  if (words > 0) return 'en';
  return 'unknown';
}

/** 长度单位：一个汉字 / 一个英文词 / 一个数字各算 1。 */
export function countUnits(text) {
  if (typeof text !== 'string' || text.length === 0) return 0;
  return (
    countMatches(text, CJK_RE) +
    countMatches(text, WORD_RE) +
    countMatches(text, NUM_RE)
  );
}

/** 按中英文句末标点、换行切句；去掉分隔符，保留句子文本。 */
export function splitSentences(text) {
  if (typeof text !== 'string' || text.length === 0) return [];
  const parts = text.split(/([。！？!?…]+[”’」』"')]*|\.(?=\s|$)|\n+)/);
  const out = [];
  for (let i = 0; i < parts.length; i += 2) {
    const s = (parts[i] || '').trim();
    if (s) out.push(s);
  }
  return out;
}

function mean(nums) {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function cvOf(nums) {
  if (nums.length < 2) return null;
  const m = mean(nums);
  if (m === 0) return null;
  const variance = mean(nums.map((n) => (n - m) ** 2));
  return Math.sqrt(variance) / m;
}

function isProseBlock(block) {
  const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return false;
  if (/^#{1,6}\s/.test(lines[0])) return false;
  if (lines.every((l) => /^(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|\||>)/.test(l))) return false;
  return countUnits(block) >= 8;
}

function truncate(s, n) {
  return s.length > n ? s.slice(0, n) + '…' : s;
}

function severityOf(deduction, cap) {
  if (deduction >= cap * 0.6) return 'high';
  if (deduction >= cap * 0.3) return 'warn';
  return 'info';
}

/** 统计某类别下所有正则的命中，合并为可读证据。 */
function collectCategory(category, masked) {
  const evidence = new Map();
  let totalHits = 0;
  for (const rule of RULES) {
    if (rule.category !== category) continue;
    for (const pattern of rule.patterns) {
      const matches = masked.match(pattern) || [];
      for (const raw of matches) {
        const text = raw.trim().replace(/\s+/g, ' ');
        if (!text) continue;
        const key = text.toLowerCase();
        evidence.set(key, { text, count: (evidence.get(key)?.count || 0) + 1 });
        totalHits++;
      }
    }
  }
  const list = [...evidence.values()].sort((a, b) => b.count - a.count || b.text.length - a.text.length);
  return { totalHits, evidence: list };
}

function evaluatePunctuation(masked, units, profile) {
  const meta = CATEGORY_META.punctuation;
  const evidence = [];
  let deduction = 0;

  const exclaim = countMatches(masked, /[!！]/g);
  const sentenceCount = splitSentences(masked).length;
  if (exclaim >= 3 || (exclaim >= 2 && sentenceCount <= 6)) {
    const d = 3 + Math.min(3, exclaim - 2);
    deduction += d;
    evidence.push({ text: `感叹号 ×${exclaim}`, count: exclaim });
  }
  const dash = countMatches(masked, /—|--/g);
  if (dash >= 3) {
    deduction += 4;
    evidence.push({ text: `破折号 ×${dash}`, count: dash });
  }
  const bold = countMatches(masked, /\*\*[^*\n]+\*\*/g);
  if (bold >= 4) {
    deduction += 4;
    evidence.push({ text: `加粗 ×${bold}`, count: bold });
  }
  const ellipsis = countMatches(masked, /…+|\.{3,}/g);
  if (ellipsis >= 4) {
    deduction += 3;
    evidence.push({ text: `省略号 ×${ellipsis}`, count: ellipsis });
  }

  if (deduction === 0) return null;
  const weight = PROFILE_WEIGHTS[profile].punctuation ?? 1;
  const d = round1(Math.min(meta.cap, deduction * weight));
  if (d < 0.5) return null;
  return {
    category: 'punctuation',
    title: meta.title,
    severity: severityOf(d, meta.cap),
    deduction: d,
    hits: evidence.reduce((a, e) => a + e.count, 0),
    density: round1((evidence.reduce((a, e) => a + e.count, 0) / (units + 200)) * 1000),
    evidence: evidence.slice(0, 8),
    advice: meta.advice,
  };
}

function evaluateStructure({ masked, proseParagraphs, proseSentences, profile }) {
  const out = [];
  const weights = STRUCTURE_WEIGHTS[profile] || {};
  const add = (id, title, deduction, detail, advice) => {
    const d = round1(deduction * (weights[id] ?? 1));
    if (d < 0.5) return;
    out.push({
      category: 'structure',
      id,
      title,
      severity: severityOf(d, 10),
      deduction: d,
      hits: 1,
      detail,
      evidence: [{ text: detail, count: 1 }],
      advice,
    });
  };

  const firstSentence = proseSentences[0] || '';
  const firstParagraph = proseParagraphs[0] || '';
  const lastParagraph = proseParagraphs[proseParagraphs.length - 1] || '';
  const lastSentences = splitSentences(lastParagraph);
  const lastSentence = lastSentences[lastSentences.length - 1] || '';

  // 1. 公式化开头
  if (/^(?:在当今|随着[^，。]{0,16}的(?:发展|普及|到来|兴起)|在这个[^，。]{0,10}的时代|众所周知|近年来|如今[，,]?随着|In today'?s|In recent years|As we all know|In an era of|In the (?:modern|digital|current) (?:era|age|world))/i.test(firstSentence)) {
    add('formula-opening', '公式化开头', 6, `开头句：「${truncate(firstSentence, 40)}」`, '把开头从「时代背景/众所周知」换成具体场景、事实或问题。');
  }

  // 2. 公式化结尾
  if (/(?:让我们(?:携手|共同|一起)|共同迎接|携手共进|未来可期|谱写|新篇章|美好画卷|paving the way for a brighter|work together to build|toward a brighter|let us embrace|embrace this era|build a more connected world)/i.test(lastSentence)) {
    add('formula-ending', '公式化结尾', 8, `结尾句：「${truncate(lastSentence, 40)}」`, '把结尾从「展望/号召」换成具体细节、动作或一句留白。');
  }

  // 3. 段尾升华
  if (proseParagraphs.length >= 2) {
    const elevated = proseParagraphs.filter((p) => {
      const ss = splitSentences(p);
      const last = ss[ss.length - 1] || '';
      return ELEVATION.test(last) && !/\d/.test(last);
    });
    if (elevated.length >= 2 && elevated.length / proseParagraphs.length >= 0.4) {
      add('ending-elevation', '段尾升华', Math.min(8, 3 * elevated.length), `${elevated.length}/${proseParagraphs.length} 个段落以抽象升华收尾`, '让段落停在具体的事、物或动作上，不要每段都抬到「价值/未来/新篇章」。');
    }
  }

  // 4. 对举、排比与三连式
  const parallelPatterns = [
    /不仅[^。！？\n]{0,30}?而且/g,
    /不仅[^。！？\n]{0,30}?还/g,
    /不是[^。！？\n]{0,25}?而是/g,
    /并非[^。！？\n]{0,25}?而是/g,
    /既[^。！？\n]{0,20}?又/g,
    /从[^，。！？\n]{1,12}到[^，。！？\n]{1,12}[，,]\s*从[^，。！？\n]{1,12}到/g,
    /\bnot only\b[^.]{0,60}?\bbut also\b/gi,
    /\bnot merely\b[^.;]{0,40}?[;,]?\s*it is\b/gi,
    /\bnot just\b[^.;]{0,40}?[;,]?\s*(?:it is|it's|but)\b/gi,
    /\b[A-Za-z]+ing\b[^,.;\n]{0,24},\s*[A-Za-z]+ing\b[^,.;\n]{0,24},\s*and\s+[A-Za-z]+ing\b/gi,
  ];
  let parallelCount = 0;
  for (const p of parallelPatterns) parallelCount += countMatches(masked, p);
  if (parallelCount >= 2) {
    add('parallel', '对举与排比', Math.min(10, 3 * parallelCount), `命中 ${parallelCount} 处对举/排比/三连式`, '拆掉成对的句式，改成不对称的自然陈述：该短的短，该断的断。');
  }

  // 5. 段首连接词
  const transitionRe = /^(?:然而|因此|此外|与此同时|另外[，,]?|另一方面|值得注意的是|总而言之|综上所述|总之|首先|其次|最后|展望未来|Moreover|Furthermore|Additionally|However|Therefore|Ultimately|In conclusion|Indeed|Notably|Importantly|In addition)/i;
  if (proseSentences.length >= 4) {
    const starts = proseSentences.filter((s) => transitionRe.test(s)).length;
    if (starts >= 4 && starts / proseSentences.length >= 0.25) {
      add('transition-start', '段首连接词', 5, `${starts}/${proseSentences.length} 句以连接词开头`, '删掉句子开头的连接词，让前后句靠内容衔接；多数「然而/此外」删了并不影响理解。');
    }
  }

  const lens = proseSentences.map(countUnits).filter((n) => n > 0);

  // 6. 句长过于均匀
  if (lens.length >= 8) {
    const cv = cvOf(lens);
    if (cv !== null && cv < 0.28) {
      add('sentence-uniformity', '句长过于均匀', Math.min(12, 4 + Math.round((0.28 - cv) * 40)), `${lens.length} 句的句长变异系数 ${cv.toFixed(2)}（低于 0.28）`, '有意打散句子长度：长句之后接短句，甚至一句话成段。');
    }
  }

  // 7. 段落长度过于均匀
  const plens = proseParagraphs.map(countUnits).filter((n) => n > 0);
  if (plens.length >= 4) {
    const cv = cvOf(plens);
    if (cv !== null && cv < 0.35) {
      add('paragraph-uniformity', '段落长度过于均匀', Math.min(8, 3 + Math.round((0.35 - cv) * 20)), `${plens.length} 段的长度变异系数 ${cv.toFixed(2)}（低于 0.35）`, '让段落有长有短：该展开的展开，该一句收束的就一句。');
    }
  }

  // 8. 清单体堆砌
  const lines = masked.split('\n').map((l) => l.trim()).filter(Boolean);
  const listLines = lines.filter((l) => /^(?:[-*+]|\d+[.)])\s+/.test(l)).length;
  if (listLines >= 5 && listLines / Math.max(1, lines.length) >= 0.35) {
    add('list-heavy', '清单体堆砌', 8, `${listLines}/${lines.length} 行是列表项`, '能用自然段说清的别列清单；必须列时，每项写成完整、有信息量的句子。');
  }

  // 9. 设问式开头
  const q = /^([^。！？!?\n]{1,40})[？?]/.exec(firstParagraph);
  if (q && countUnits(q[1]) <= 25) {
    add('opening-question', '设问式开头', 4, `开头：「${truncate(q[0], 40)}」`, '不要用「为什么……？」「你有没有想过……？」起手；直接给场景或结论。');
  }

  // 10. 句首重复
  if (proseSentences.length >= 8) {
    const starts = new Map();
    for (const s of proseSentences) {
      const key = /^[A-Za-z]/.test(s)
        ? (s.match(/^[A-Za-z']+/) || [''])[0].toLowerCase()
        : s.slice(0, 2);
      starts.set(key, (starts.get(key) || 0) + 1);
    }
    const top = [...starts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] >= 5 && top[1] / proseSentences.length >= 0.35) {
      add('sentence-start-repeat', '句首重复', 5, `${top[1]}/${proseSentences.length} 句以「${top[0]}」开头`, '换掉重复的句首词，把最关键的词放到句首。');
    }
  }

  // 11. 长句过载
  const longCount = lens.filter((n) => n > 45).length;
  if (lens.length >= 6 && longCount / lens.length > 0.45) {
    add('long-sentence-overload', '长句过载', 5, `${longCount}/${lens.length} 句超过 45 个单位`, '把长句拆开，中间插入短句和句号。');
  }

  return out;
}

/**
 * 扫描一段文本。
 * @param {string} text
 * @param {{profile?: 'general'|'academic'|'business'|'fiction'}} [options]
 */
export function scan(text, options = {}) {
  const raw = typeof text === 'string' ? text : '';
  const profile = PROFILES.includes(options.profile) ? options.profile : 'general';
  const masked = maskText(raw);
  const language = detectLanguage(masked);
  const cjkChars = countMatches(masked, CJK_RE);
  const latinWords = countMatches(masked, WORD_RE);
  const units = countUnits(masked);

  const allSentences = splitSentences(masked);
  const paragraphs = masked.split(/\n\s*\n+/).map((s) => s.trim()).filter(Boolean);
  const proseParagraphs = paragraphs.filter(isProseBlock);
  const proseSentences = proseParagraphs.flatMap((p) => splitSentences(p));
  const sentenceLens = proseSentences.map(countUnits).filter((n) => n > 0);
  const paragraphLens = proseParagraphs.map(countUnits).filter((n) => n > 0);
  const lines = masked.split('\n').map((l) => l.trim()).filter(Boolean);
  const listLines = lines.filter((l) => /^(?:[-*+]|\d+[.)])\s+/.test(l)).length;

  const metrics = {
    units,
    cjkChars,
    latinWords,
    sentences: proseSentences.length || allSentences.length,
    paragraphs: proseParagraphs.length,
    avgSentence: sentenceLens.length ? round1(mean(sentenceLens)) : 0,
    sentenceCv: sentenceLens.length >= 3 ? round2(cvOf(sentenceLens)) : null,
    paragraphCv: paragraphLens.length >= 2 ? round2(cvOf(paragraphLens)) : null,
    listRatio: lines.length ? round2(listLines / lines.length) : 0,
  };

  if (units === 0) {
    return {
      language: 'unknown',
      profile,
      score: 0,
      risk: 'low',
      findings: [],
      metrics,
      note: '文本为空，或只包含代码/链接/标签，没有可分析的自然语言。',
    };
  }

  const findings = [];

  for (const category of ['cliche', 'template', 'hedge', 'hype', 'imagery', 'abstraction']) {
    const meta = CATEGORY_META[category];
    const { totalHits, evidence } = collectCategory(category, masked);
    if (totalHits < meta.minHits) continue;
    const density = (totalHits / (units + 200)) * 1000;
    const weight = PROFILE_WEIGHTS[profile][category] ?? 1;
    const deduction = round1(Math.min(meta.cap, density * meta.factor * weight));
    if (deduction < 0.5) continue;
    findings.push({
      category,
      title: meta.title,
      severity: severityOf(deduction, meta.cap),
      deduction,
      hits: totalHits,
      density: round1(density),
      evidence: evidence.slice(0, 8),
      advice: meta.advice,
    });
  }

  const punct = evaluatePunctuation(masked, units, profile);
  if (punct) findings.push(punct);

  let structure = evaluateStructure({ masked, proseParagraphs, proseSentences, profile });
  const structureTotal = structure.reduce((a, f) => a + f.deduction, 0);
  const structureCap = CATEGORY_META.structure.cap;
  if (structureTotal > structureCap) {
    const k = structureCap / structureTotal;
    structure = structure.map((f) => ({ ...f, deduction: round1(f.deduction * k) }));
  }
  findings.push(...structure);

  findings.sort((a, b) => b.deduction - a.deduction);

  let total = findings.reduce((a, f) => a + f.deduction, 0);
  if (findings.length >= 5) total += 4;
  const score = clamp(Math.round(total), 0, 100);
  const risk = score >= 50 ? 'high' : score >= 25 ? 'medium' : 'low';

  return { language, profile, score, risk, findings, metrics };
}

export { CATEGORY_META };
