import { esc, kpis, num, section, table } from './report-display.mjs';

const missing = '—';
const TENOR_LABELS = {
  '3m': '3 个月',
  '6m': '6 个月',
  '1y': '1 年',
  '3y': '3 年',
  '5y': '5 年',
  '7y': '7 年',
  '10y': '10 年',
  '30y': '30 年',
};
const QUADRANT_LABELS = {
  equity_up_yield_up: '股涨债收益率升',
  equity_up_yield_down: '股涨债收益率降',
  equity_down_yield_up: '股跌债收益率升',
  equity_down_yield_down: '股跌债收益率降',
  flat: '平盘',
};

function reading(value, suffix = '', signed = false, digits = 2) {
  if (!Number.isFinite(value)) return missing;
  return `${signed && value > 0 ? '+' : ''}${num(value, digits)}${suffix}`;
}

export function renderMacroRatesValuation(content = {}) {
  const bc = content.bond_curve ?? {};
  const ty = content.ten_year_bond ?? {};
  const q = content.bond_equity_quadrant ?? {};
  const iv = content.index_valuation ?? {};
  const tenors = Array.isArray(bc.tenors) && bc.tenors.length
    ? bc.tenors
    : ['3m', '6m', '1y', '3y', '5y', '7y', '10y', '30y'];
  const items = Array.isArray(iv.items) ? iv.items : [];
  const hs300 = items.find(it => it.id === 'csi300');
  const y10 = bc.yields_pct?.['10y'] ?? ty.yield_pct;
  const highlights = Array.isArray(content.summary?.highlights)
    ? content.summary.highlights.filter(text => typeof text === 'string' && text.trim())
    : [];

  const summaryHtml = highlights.length
    ? `<ul>${highlights.map(text => `<li>${esc(text)}</li>`).join('')}</ul>`
    : '';

  const comp = bc.comparison_dates ?? {};
  const curveMeta = `<p>曲线观测日 ${esc(bc.date || missing)}（前一周对照 ${esc(comp.week_actual || missing)} ｜ 前一月对照 ${esc(comp.month_actual || missing)}）</p>`;

  const qc = q.counts ?? {};
  const rng = ty.observed_range ?? {};
  const tenYearHtml = `
    <p>10 年期国债水平（股票共同日历 ${esc(ty.date || missing)}）：${esc(reading(ty.yield_pct, '%', false, 4))} ｜ 1 / 5 / 20 日变动：${esc(reading(ty.changes_bp?.['1d'], ' BP', true))} / ${esc(reading(ty.changes_bp?.['5d'], ' BP', true))} / ${esc(reading(ty.changes_bp?.['20d'], ' BP', true))}</p>
    <p>观察窗口区间（非历史分位数）：${esc(rng.start_date || missing)} 至 ${esc(rng.end_date || missing)}，${esc(reading(rng.low_pct, '%', false, 4))} – ${esc(reading(rng.high_pct, '%', false, 4))}</p>
  `;
  const quadrantHtml = q.calendar_verified
    ? table(
        ['股债四象限分类（沪深 300 涨跌 × 10Y 收益率升降）', `近 ${q.window_days ?? 20} 日天数`],
        [
          ['股涨债收益率升', `${num(qc.equity_up_yield_up ?? 0, 0)} 日`],
          ['股涨债收益率降', `${num(qc.equity_up_yield_down ?? 0, 0)} 日`],
          ['股跌债收益率升', `${num(qc.equity_down_yield_up ?? 0, 0)} 日`],
          ['股跌债收益率降', `${num(qc.equity_down_yield_down ?? 0, 0)} 日`],
          ['单边或双边平盘', `${num(qc.flat ?? 0, 0)} 日`],
        ],
      ) + (q.latest?.quadrant
        ? `<p>最近共同日（${esc(q.latest.date || missing)}）：沪深 300 ${esc(reading(q.latest.csi300_return_pct, '%', true))}，10Y 变动 ${esc(reading(q.latest.bond_10y_change_bp, ' BP', true))}，归属「${esc(QUADRANT_LABELS[q.latest.quadrant] || q.latest.quadrant)}」。</p>`
        : '')
    : '<p>经核验交易日历暂未覆盖当前日期，暂不计算股债四象限。</p>';

  const indexNotice = iv.status === 'stale' && iv.as_of && iv.requested_as_of
    ? `<p>请求日期 ${esc(iv.requested_as_of)} 暂无当日快照，回退显示最近可用估值日 ${esc(iv.as_of)}。</p>`
    : '';

  const sections = [
    section('核心读数与摘要', kpis([
      ['10 年期国债收益率', reading(y10, '%', false, 4)],
      ['10Y − 1Y 期限利差', reading(bc.spreads_bp?.['10y_1y'], ' BP', true)],
      ['30Y − 10Y 期限利差', reading(bc.spreads_bp?.['30y_10y'], ' BP', true)],
      ['沪深 300 PE(TTM) / PB', hs300 ? `${reading(hs300.pe_ttm, 'x')} / ${reading(hs300.pb, 'x')}` : missing],
    ]) + summaryHtml),
    section('中国国债收益率曲线（8 期限）', curveMeta + table(
      ['期限', '当前收益率(%)', '较前一周(BP)', '较前一月(BP)'],
      tenors.map(id => [
        TENOR_LABELS[id] || id,
        reading(bc.yields_pct?.[id], '', false, 4),
        reading(bc.weekly_change_bp?.[id], '', true),
        reading(bc.monthly_change_bp?.[id], '', true),
      ]),
    )),
    section('10 年期国债变动与股债四象限', tenYearHtml + quadrantHtml),
    section(`主要 A 股宽基指数估值（截至 ${esc(iv.as_of || missing)}）`, indexNotice + table(
      ['指数名称', '指数代码', '静态 PE', '滚动 PE(TTM)', '市净率 PB', '换手率'],
      items.map(it => [
        it.name || it.id,
        it.code || missing,
        reading(it.pe, 'x'),
        reading(it.pe_ttm, 'x'),
        reading(it.pb, 'x'),
        reading(it.turnover_rate, '%'),
      ]),
    )),
  ];

  return {
    title: '国债收益率曲线与宽基估值',
    subtitle: '中债 8 期限国债曲线、20 日股债四象限与四大宽基指数日度估值',
    date: content.as_of,
    sections: sections.join(''),
  };
}
