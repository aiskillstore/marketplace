import { esc, kpis, num, section, table } from './report-display.mjs';

const missing = '—';
const REGIME_LABELS = {
  up_add: '增仓上涨',
  up_reduce: '减仓上涨',
  down_add: '增仓下跌',
  down_reduce: '减仓下跌',
  price_flat: '价平',
  oi_flat: '仓平',
  both_flat: '价仓双平',
  unknown: missing,
};

function reading(value, suffix = '', signed = false, digits = 2) {
  if (!Number.isFinite(value)) return missing;
  return `${signed && value > 0 ? '+' : ''}${num(value, digits)}${suffix}`;
}

function volatilityChart(items) {
  const series = [['隐含波动率', 'implied_pct'], ['20 日实际波动率', 'realized_20d_pct']];
  const values = items.flatMap(item => series.map(([, key]) => item[key])).filter(value => Number.isFinite(value) && value >= 0);
  if (!values.length) return '<p>暂无可展示的波动率读数。</p>';
  const max = Math.max(5, Math.ceil(Math.max(...values) / 5) * 5);
  const rows = items.map(item => {
    const bars = series.map(([label, key]) => {
      const value = item[key];
      const width = Number.isFinite(value) && value >= 0 ? value / max * 100 : null;
      return `<div class="mv-vol-pair"><span>${label}</span><div class="mv-vol-rail" aria-hidden="true">${width === null ? '' : `<i style="width:${width}%"></i>`}</div><b>${width === null ? missing : esc(reading(value, '%'))}</b></div>`;
    }).join('');
    return `<li><div class="mv-vol-heading"><strong>${esc(item.name || item.id)}</strong><small>${esc(item.date || missing)}</small></div>${bars}</li>`;
  }).join('');
  return `<style>
    .mv-vol-bars { list-style:none; padding:0; margin:0; }
    .mv-vol-bars li { padding:12px 0; border-bottom:1px solid #d4dad4; }
    .mv-vol-bars li:last-child { border:0; }
    .mv-vol-heading { display:flex; align-items:baseline; gap:.8em; margin-bottom:4px; }
    .mv-vol-heading small,.mv-vol-pair span { color:#4f6058; }
    .mv-vol-pair { display:grid; grid-template-columns:8em minmax(20px,1fr) 4.6em; align-items:center; gap:.6em; font-size:.85rem; }
    .mv-vol-rail { height:.6em; background:#e6eae4; border-radius:4px; overflow:hidden; }
    .mv-vol-rail i { display:block; height:100%; border-radius:4px; background:#23564f; }
    .mv-vol-pair:last-child i { background:#75989f; }
    .mv-vol-pair b { text-align:right; font-variant-numeric:tabular-nums; }
    details.mv-details { margin-top:12px; }
    details.mv-details summary { cursor:pointer; color:var(--muted); font-size:.86rem; }
  </style><ul class="mv-vol-bars">${rows}</ul>`;
}

export function renderMarketSnapshot(content) {
  const volatility = Array.isArray(content.volatility) ? content.volatility : [];
  const futures = Array.isArray(content.futures) ? content.futures : [];
  const pcr = Object.values(content.pcr ?? {}).filter(item => item?.groups?.market);
  const positions = (content.option_positioning?.items ?? []).filter(item => item.near_month);
  const styleItems = Array.isArray(content.style?.items) ? content.style.items : [];
  const financing = content.financing ?? {};
  const today = volatility.filter(item => item.date && item.date === content.as_of);
  const observedTerms = today.filter(item => typeof item.term_structure?.inverted === 'boolean');
  const inverted = observedTerms.filter(item => item.term_structure.inverted);
  const currentIo = today.find(item => item.id === 'io');
  const highlights = Array.isArray(content.snapshot_summary?.highlights)
    ? content.snapshot_summary.highlights.filter(text => typeof text === 'string' && text.trim())
    : [];
  const summaryHtml = highlights.length
    ? `<ul>${highlights.map(text => `<li>${esc(text)}</li>`).join('')}</ul>`
    : '';

  const hasMultiRv = volatility.some(
    item => Number.isFinite(item.realized_5d_pct) || Number.isFinite(item.realized_60d_pct),
  );
  const rvDetailsHtml = hasMultiRv
    ? `<details class="mv-details"><summary>多周期实际波动率（RV5 / RV20 / RV60）</summary>${table(
      ['标的', '观测日', 'RV5', 'RV20', 'RV60'],
      volatility.map(item => [
        item.name || item.id,
        item.date || missing,
        reading(item.realized_5d_pct, '%'),
        reading(item.realized_20d_pct, '%'),
        reading(item.realized_60d_pct, '%'),
      ]),
    )}</details>`
    : '';

  const sections = [
    section('收盘读数', kpis([
      ['沪深 300 隐含波动率', reading(currentIo?.implied_pct, '%')],
      ['沪深 300 隐波日变化', reading(currentIo?.iv_change_1d_pp, ' 个百分点', true)],
      ['期限倒挂 / 当日可观测标的', observedTerms.length ? `${inverted.length} / ${observedTerms.length}` : missing],
    ]) + summaryHtml),
    section('三指数隐波与实际波动', volatilityChart(volatility) + rvDetailsHtml),
  ];

  if (volatility.length) {
    const rows = volatility.map(item => [item.name || item.id, item.date,
      reading(item.iv_change_1d_pp, '', true),
      item.date && Number.isFinite(item.implied_pct) && Number.isFinite(item.realized_20d_pct) ? reading(item.spread_pct, '', true) : missing,
      reading(item.term_structure?.term_spread_pp, '', true)]);
    sections.push(section('波动率差值（百分点）', table(['标的', '观测日', '隐波日变化', '隐波 − 20 日实波', '近月 − 次月'], rows)));
  }
  if (futures.length) {
    const rows = futures.map(item => [item.name || item.id, item.basis_date,
      reading(item.basis_pct, '%', true), reading(item.basis_change_1pp, '', true),
      reading(item.basis_percentile_120, '%')]);
    const hasSeatOrRegime = futures.some(item => item.seat_net_hld != null || item.regime);
    const seatDetailsHtml = hasSeatOrRegime
      ? `<details class="mv-details"><summary>价仓象限与中信席位持仓</summary>${table(
        ['标的', '价仓状态', '席位日', '净持仓（手）', '5 日净变化', '20 日净变化'],
        futures.map(item => [
          item.name || item.id,
          REGIME_LABELS[item.regime] ?? item.regime ?? missing,
          item.seat_date || missing,
          reading(item.seat_net_hld, '', true, 0),
          reading(item.seat_net_change_5d, '', true, 0),
          reading(item.seat_net_change_20d, '', true, 0),
        ]),
      )}</details>`
      : '';
    sections.push(section('股指期货基差', table(['标的', '基差日', '基差率', '日变化（百分点）', '120 日分位'], rows) + seatDetailsHtml));
  }
  if (pcr.length) {
    const rows = pcr.map(item => [item.name, item.date, reading(item.groups.market.vol_pcr),
      reading(item.groups.market.oi_pcr), reading(item.groups.market.amount_pcr)]);
    sections.push(section('全市场期权 Put / Call 比值（倍）', table(['标的', '观测日', '成交量 PCR', '持仓量 PCR', '成交额 PCR'], rows)));
  }
  if (positions.length) {
    const rows = positions.map(({ name, date, near_month: near }) => [name, date, near.expiry,
      reading(near.oi_share_pct, '%'), near.max_call_oi > 0 ? num(near.max_call_oi_strike, 0) : missing,
      near.max_put_oi > 0 ? num(near.max_put_oi_strike, 0) : missing]);
    sections.push(section('近月期权持仓分布', table(['标的', '观测日', '到期日', '近月持仓占比', '认购峰值行权价', '认沽峰值行权价'], rows)));
  }
  if (styleItems.length) {
    const windowDays = Number.isFinite(content.style?.window_days) && content.style.window_days > 0
      ? content.style.window_days
      : 60;
    sections.push(section(`宽基指数表现（近 ${windowDays} 日）`, table(
      ['指数', '收盘', '5 日%', '20 日%', '60 日%', '最大回撤%'],
      styleItems.map(item => [
        item.name || item.id,
        reading(item.close),
        reading(item.return_5d_pct, '%', true),
        reading(item.return_20d_pct, '%', true),
        reading(item.return_60d_pct, '%', true),
        reading(item.max_drawdown_pct, '%', true),
      ]),
    )));
  }

  const balances = kpis([
    ['融资余额（亿元）', reading(financing.balance_yi)],
    ['较上一交易日（亿元）', reading(financing.change_1d_yi, '', true)],
    ['近 5 个交易日（亿元）', reading(financing.change_5d_yi, '', true)],
  ]);
  sections.push(section('融资余额', `<p>两融数据日 ${esc(financing.date || missing)}</p>${balances}`));
  return { title: '市场情绪快照', subtitle: '股指期权、股指期货与融资余额', date: content.as_of, sections: sections.join('') };
}
