/**
 * 报告渲染：把 scan() 的结果转成可读 Markdown 或 JSON 文本。
 * 纯函数，供 deai_scan 工具与 CLI 共用。
 */
import { CATEGORY_META } from './lexicons.js';

const RISK = {
  zh: { low: '低', medium: '中', high: '高' },
  en: { low: 'low', medium: 'medium', high: 'high' },
};
const SEVERITY = {
  zh: { info: '提示', warn: '注意', high: '严重' },
  en: { info: 'info', warn: 'warn', high: 'severe' },
};
const LANGUAGE = {
  zh: { zh: '中文', en: '英文', mixed: '中英混排', unknown: '未知' },
  en: { zh: 'Chinese', en: 'English', mixed: 'Mixed', unknown: 'Unknown' },
};
const PROFILE = {
  zh: { general: '通用文本', academic: '学术写作', business: '商务与营销', fiction: '小说与叙事' },
  en: { general: 'general prose', academic: 'academic writing', business: 'business & marketing', fiction: 'fiction & narrative' },
};
const TEXT = {
  zh: {
    title: '去 AI 味体检报告',
    score: '模式风险分',
    disclaimer: '这个分数衡量的是模板化写作信号的密度，不是「AI 生成概率」，也不能保证通过任何检测器。',
    hits: '命中项（按扣分从高到低）',
    none: '没有发现明显的模板化模式。',
    noneHint: '文本读起来具体、有节奏变化。复扫时分数低不必再改；不要为了压低分数把好句子改坏。',
    evidence: '命中',
    advice: '建议',
    metrics: '文本指标',
    units: '字/词总数',
    sentences: '句子数',
    paragraphs: '正文段落数',
    avgSentence: '平均句长（字/词）',
    sentenceCv: '句长变异系数',
    paragraphCv: '段长变异系数',
    listRatio: '列表行占比',
    cvNote: '（低于 0.28 偏均匀）',
    pcvNote: '（低于 0.35 偏均匀）',
    next: '下一步',
    nextItems: [
      '结构性问题优先于换词：先改开头/结尾/段尾升华/对举排比，再处理库存词。',
      '把空泛抽象名词换成具体的人、事、物、动作和数字；没有的信息不要编造。',
      '改完复扫：目标是降到低风险区且原意不变，而不是追求 0 分。',
    ],
    truncated: '文本超过上限，仅扫描了前 {n} 个字符。',
    categoryTitle: { cliche: '套话与库存词', template: '模板化连接与对举', hedge: '模糊限定', hype: '营销式夸张', imagery: '意象升华', abstraction: '抽象空泛名词', structure: '公式化结构', punctuation: '标点与排版滥用' },
  },
  en: {
    title: 'De-AI-Flavor Report',
    score: 'Pattern risk score',
    disclaimer: 'This score measures the density of templated writing signals. It is not an AI-generation probability and guarantees nothing about any detector.',
    hits: 'Findings (highest deduction first)',
    none: 'No obvious templated patterns found.',
    noneHint: 'The text reads concrete and rhythmically varied. Do not rewrite good sentences just to push the score lower.',
    evidence: 'Matches',
    advice: 'Advice',
    metrics: 'Text metrics',
    units: 'Total units',
    sentences: 'Sentences',
    paragraphs: 'Prose paragraphs',
    avgSentence: 'Average sentence length',
    sentenceCv: 'Sentence-length CV',
    paragraphCv: 'Paragraph-length CV',
    listRatio: 'List-line ratio',
    cvNote: '(below 0.28 is uniform)',
    pcvNote: '(below 0.35 is uniform)',
    next: 'Next steps',
    nextItems: [
      'Fix structure before wording: opening, ending, paragraph-final elevation, and parallelism first; stock phrases second.',
      'Replace vague abstractions with specific people, things, actions, and numbers. Never invent facts.',
      'Rescan after rewriting: aim for low risk with the meaning intact, not for zero.',
    ],
    truncated: 'Text exceeded the limit; only the first {n} characters were scanned.',
    categoryTitle: { cliche: 'Clichés & stock phrases', template: 'Template connectors & parallelism', hedge: 'Hedging', hype: 'Marketing hype', imagery: 'Imagery inflation', abstraction: 'Vague abstractions', structure: 'Formulaic structure', punctuation: 'Punctuation & formatting' },
  },
};

function pick(table, key, fallback) {
  return table[key] ?? fallback ?? key;
}

/** 中文 Markdown 报告（默认）。 */
export function renderReport(result, options = {}) {
  const locale = options.locale === 'en' ? 'en' : 'zh';
  const t = TEXT[locale];
  const r = result || {};
  const score = Number.isFinite(r.score) ? r.score : 0;
  const risk = pick(RISK[locale], r.risk, r.risk);
  const lang = pick(LANGUAGE[locale], r.language, r.language || 'unknown');
  const profile = pick(PROFILE[locale], r.profile, r.profile || 'general');
  const m = r.metrics || {};
  const findings = Array.isArray(r.findings) ? r.findings : [];

  const out = [];
  out.push(`# ${t.title}`);
  out.push('');
  const meta = locale === 'zh'
    ? `**${t.score}：${score}/100**（风险：${risk}）· 语言：${lang} · 文体：${profile} · ${m.units ?? 0} 字/词`
    : `**${t.score}: ${score}/100** (risk: ${risk}) · language: ${lang} · profile: ${profile} · ${m.units ?? 0} units`;
  out.push(meta);
  out.push('');
  out.push(`> ${t.disclaimer}`);
  if (r.note) out.push(`>\n> ${r.note}`);
  out.push('');

  if (findings.length === 0) {
    out.push(`## ${t.none}`);
    out.push('');
    out.push(t.noneHint);
    out.push('');
  } else {
    out.push(`## ${t.hits}`);
    out.push('');
    findings.forEach((f, i) => {
      const cat = f.category === 'structure' && f.title ? f.title : pick(t.categoryTitle, f.category, f.title || f.category);
      const sev = pick(SEVERITY[locale], f.severity, f.severity);
      out.push(`### ${i + 1}. ${cat} · −${f.deduction} ${locale === 'zh' ? '分' : 'pts'}（${sev}）`);
      out.push('');
      const evidence = Array.isArray(f.evidence) ? f.evidence : [];
      if (f.category === 'structure') {
        if (f.detail) out.push(`- ${f.detail}`);
      } else if (evidence.length > 0) {
        const list = evidence.map((e) => `\`${String(e.text).replace(/`/g, 'ˋ')}\` ×${e.count}`).join('、');
        out.push(`- ${t.evidence}：${list}`);
      }
      if (f.advice) out.push(`- ${t.advice}：${f.advice}`);
      out.push('');
    });
  }

  out.push(`## ${t.metrics}`);
  out.push('');
  const rows = [
    [t.units, m.units ?? 0],
    [t.sentences, m.sentences ?? 0],
    [t.paragraphs, m.paragraphs ?? 0],
    [t.avgSentence, m.avgSentence ?? 0],
    [t.sentenceCv, m.sentenceCv == null ? '—' : `${m.sentenceCv}${m.sentenceCv < 0.28 ? ` ${t.cvNote}` : ''}`],
    [t.paragraphCv, m.paragraphCv == null ? '—' : `${m.paragraphCv}${m.paragraphCv < 0.35 ? ` ${t.pcvNote}` : ''}`],
    [t.listRatio, `${Math.round((m.listRatio ?? 0) * 100)}%`],
  ];
  out.push(`| ${locale === 'zh' ? '指标' : 'Metric'} | ${locale === 'zh' ? '数值' : 'Value'} |`);
  out.push('|---|---|');
  for (const [k, v] of rows) out.push(`| ${k} | ${v} |`);
  out.push('');
  out.push(`## ${t.next}`);
  out.push('');
  for (const line of t.nextItems) out.push(`- ${line}`);
  out.push('');
  return out.join('\n');
}

/** JSON 文本（2 空格缩进，便于人读也便于程序解析）。 */
export function renderJson(result) {
  return JSON.stringify(result, null, 2);
}

export { CATEGORY_META };
