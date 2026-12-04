import { esc, kpis, num, section, table } from './report-display.mjs';

const list = value => Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];

function reading(value, unit, digits = 2, signed = false) {
  if (!Number.isFinite(value)) return '—';
  return `${signed && value > 0 ? '+' : ''}${num(value, digits)}${unit}`;
}

function breadthBar(breadth) {
  const { up, down } = breadth;
  if (![up, down].every(n => Number.isInteger(n) && n >= 0) || up + down === 0) return '';
  return `<figure class="review-breadth">
    <figcaption>上涨 ${num(up, 0)} 家　下跌 ${num(down, 0)} 家</figcaption>
    <div class="review-breadth-track" aria-hidden="true"><i style="width:${100 * up / (up + down)}%"></i></div>
  </figure>`;
}

function sectorComparison(sectors) {
  const rows = sectors.filter(s => s.name && [s.change_pct, s.turnover_yi].some(Number.isFinite));
  if (!rows.length) return '';
  const maxChange = Math.max(0, ...rows.map(s => Number.isFinite(s.change_pct) ? Math.abs(s.change_pct) : 0));
  return section('行业涨跌与成交', `<div class="review-sector-grid">
    <div class="review-sector-key"><span>行业</span><span>涨跌幅</span><span>成交（亿元）</span></div>
    ${rows.map(s => {
      const width = maxChange && Number.isFinite(s.change_pct) ? Math.abs(s.change_pct) / maxChange * 50 : 0;
      const side = s.change_pct < 0 ? 'down' : 'up';
      return `<div class="review-sector-row"><strong>${esc(s.name)}</strong>
        <span class="review-sector-track" aria-hidden="true"><i class="${side}" style="width:${width}%"></i></span>
        <span>${reading(s.change_pct, '%', 2, true)}</span><span>${num(s.turnover_yi)}</span></div>`;
    }).join('')}
  </div>`);
}

function observationNotes(content, breadthChange) {
  const points = list(content.insights?.summary_points).filter(item => typeof item.text === 'string' && item.text.trim());
  if (points.length) {
    const useful = points.filter(point => point.id !== 'breadth_change' || !Number.isFinite(breadthChange?.delta));
    return useful.length ? `<ul>${useful.map(point => `<li>${esc(point.text)}</li>`).join('')}</ul>` : '';
  }
  if (typeof content.summary === 'string' && content.summary.trim()) return `<p>${esc(content.summary)}</p>`;
  const evidence = Array.isArray(content.market_state?.evidence) ? content.market_state.evidence : [];
  const notes = evidence.filter(item => typeof item === 'string' && item.trim()).slice(0, 2);
  if (notes.length) return `<ul>${notes.map(note => `<li>${esc(note)}</li>`).join('')}</ul>`;
  const fallback = content.headline || content.market_state?.risk;
  return fallback ? `<p>${esc(fallback)}</p>` : '';
}

const styles = `<style>
  .review-breadth { margin: 16px 0 0; }
  .review-breadth figcaption { margin-bottom: 6px; font-size: .86rem; }
  .review-breadth-track { height: 8px; background: #407b63; border-radius: 5px; overflow: hidden; }
  .review-breadth-track i { display: block; height: 100%; background: #ab5546; }
  .review-sector-row, .review-sector-key { display: grid; align-items: center; grid-template-columns: minmax(4.2em,1fr) minmax(1.8em,3fr) 4.9em minmax(5.7em,1fr); gap: 8px; }
  .review-sector-row { padding: 6px 0; border-top: 1px solid #dce0d6; font-variant-numeric: tabular-nums; }
  .review-sector-key { color: #556459; font-size: .79rem; padding: 7px 0; }
  .review-sector-key span:nth-child(2) { grid-column: span 2; }
  .review-sector-key span:not(:first-child), .review-sector-row span { text-align: right; }
  .review-sector-track { position: relative; height: 1.15em; }
  .review-sector-track::before { content: ''; position: absolute; left: 50%; height: 100%; border-left: 1px solid #a5ada4; }
  .review-sector-track i { position: absolute; top: 30%; height: 40%; border-radius: 2px; }
  .review-sector-track .up { left: 50%; background: #ab5546; }
  .review-sector-track .down { right: 50%; background: #407b63; }
  .review-baselines, .review-limits { padding-left: 1.3em; }
  @media(max-width: 520px) { .review-sector-row { font-size: .85rem; } }
</style>`;

export function renderCloseReview(content) {
  const breadth = content.breadth || {};
  const changes = content.changes || {};
  const insights = content.insights || {};
  const breadthChange = list(changes.metrics).find(m => m.key === 'breadth');
  const pct = content.historical_percentiles || {};
  const secStruct = content.sector_structure || {};
  const kpiItems = [
    ['上涨占比', reading(breadth.up_ratio_pct, '%')],
    ['涨停 / 跌停（家）', `${num(breadth.limit_up, 0)} / ${num(breadth.limit_down, 0)}`],
    ['11 行业成交额', reading(content.total_sector_turnover_yi, ' 亿元')],
  ];
  if (Number.isFinite(pct.up_ratio_pct_percentile)) {
    kpiItems.push([`广度近 ${pct.window_days || 60} 日分位`, reading(pct.up_ratio_pct_percentile, ' 分位')]);
  }
  if (Number.isFinite(secStruct.top3_turnover_share_pct)) {
    kpiItems.push(['前 3 行业成交占比', reading(secStruct.top3_turnover_share_pct, '%')]);
  }
  if (Number.isFinite(breadthChange?.delta) && changes.previous_date) {
    kpiItems.splice(1, 0, [`较 ${changes.previous_date} 上涨占比变化`, reading(breadthChange.delta, ' 个百分点', 2, true)]);
  }
  const notes = observationNotes(content, breadthChange);
  const sections = [styles + section('收盘概况', kpis(kpiItems) + breadthBar(breadth) + notes)];
  sections.push(sectorComparison(list(content.sectors)));
  const indices = list(content.indices);
  if (indices.length) sections.push(section('宽基指数', table(['指数', '收盘点位', '涨跌幅'],
    indices.map(i => [i.name, num(i.close), reading(i.change_pct, '%', 2, true)]))));

  const deriv = content.derivatives_context;
  if (deriv && typeof deriv === 'object') {
    const dParts = [];
    if (deriv.options_iv?.items?.length) {
      dParts.push(table(['期权标的', '观测日', '隐波', '日变(pp)', '近次月差(pp)'],
        deriv.options_iv.items.map(v => [v.name, v.date || '—', reading(v.implied_pct, '%'), reading(v.iv_change_1d_pp, '', 2, true), reading(v.term_spread_pp, '', 2, true)])));
    }
    if (deriv.pcr?.summary) dParts.push(`<p><strong>期权持仓 PCR（${esc(deriv.pcr.source_date || '—')}）：</strong>${esc(deriv.pcr.summary)}</p>`);
    if (deriv.volatility?.summary) dParts.push(`<p><strong>多周期实际波动率（${esc(deriv.volatility.source_date || '—')}）：</strong>${esc(deriv.volatility.summary)}</p>`);
    if (deriv.futures?.summary) dParts.push(`<p><strong>股指期货基差与价仓（${esc(deriv.futures.source_date || '—')}）：</strong>${esc(deriv.futures.summary)}</p>`);
    if (deriv.financing?.summary) dParts.push(`<p><strong>两融交易热度（${esc(deriv.financing.source_date || '—')}）：</strong>${esc(deriv.financing.summary)}</p>`);
    if (dParts.length) sections.push(section('跨市场衍生品与杠杆交叉验证', dParts.join('')));
  }

  const ladderLabels = { first: '首板', second: '二板', third: '三板', fourthPlus: '四板及以上' };
  const ladder = list(breadth.ladder_summary).filter(g => Object.hasOwn(ladderLabels, g.key));
  if (ladder.length || Number.isFinite(breadth.broken_board)) {
    const ladderRows = ladder.map(g => [ladderLabels[g.key], num(g.count, 0)]);
    const scope = breadth.excludes_st === true ? '涨停梯队（剔除 ST）' : '涨停梯队';
    sections.push(section(scope, kpis([
      ['炸板家数', num(breadth.broken_board, 0)],
      ['炸板率', reading(breadth.broken_board_rate_pct, '%')],
      ['最高连板', reading(breadth.max_consecutive_limit, ' 板', 0)],
    ]) + (ladderRows.length ? table(['板数', '家数'], ladderRows) : '')));
  }
  const stocks = list(content.active_stocks);
  if (stocks.length) sections.push(section('成交活跃股', table(['证券', '成交额（亿元）', '连续入榜', '较上期新进'],
    stocks.map(s => [`${s.name} · ${s.code}`, num(s.turnover_yi), reading(s.appearance_streak, ' 日', 0),
      typeof s.new_to_top5 === 'boolean' ? (s.new_to_top5 ? '是' : '否') : '—']))));

  const retro = insights.retrospective;
  if (retro?.available && list(retro.items).length) {
    const statuses = { continued: '延续', not_continued: '未延续', unavailable: '待核验' };
    sections.push(section(`前期观察核验 · ${retro.baseline_date || '—'}`, table(['观察项', '结果', '当日依据'],
      list(retro.items).map(item => [item.title, statuses[item.status] || '待核验', item.detail || '—']))));
  }
  const baselines = list(insights.next_day_baselines?.items).filter(i => i.condition);
  if (baselines.length) sections.push(section('下一交易日观察条件',
    `<ul class="review-baselines">${baselines.map(i => `<li>${esc(i.condition)}</li>`).join('')}</ul>`));
  const limits = Array.isArray(insights.limitations) ? insights.limitations.filter(s => typeof s === 'string' && s) : [];
  if (limits.length) sections.push(section('数据覆盖',
    `<ul class="review-limits">${limits.map(s => `<li>${esc(s)}</li>`).join('')}</ul>`));

  return {
    title: 'A 股收盘复盘',
    subtitle: [content.market_state?.label, content.market_state?.bias].filter(Boolean).join(' · ') || '收盘行情',
    date: content.trade_date,
    sections: sections.join(''),
  };
}
