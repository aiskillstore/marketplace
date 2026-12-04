export function renderValuationReport(report) {
  if (!report?.stock_id || !report.valuation_range) {
    throw new Error('输入应为已交付的个股财报估值响应或 content 对象。');
  }

  const { valuation_range: range, financial_metrics: metrics = {} } = report;
  const units = report.presentation?.unit_formats ?? {
    ratio: { multiplier: 100, suffix: '%' },
    percent: { multiplier: 1, suffix: '%' },
    multiple: { multiplier: 1, suffix: 'x' },
  };
  const legacyUnits = {
    'valuation_range.gap_mid_pct': 'ratio',
    'valuation_multiples.fcf_yield': 'ratio',
    'models[].weight': 'ratio',
    'models[].peers[].gross_margin': 'ratio',
    'models[].key_assumptions.wacc_base': 'ratio',
    'models[].key_assumptions.ke': 'ratio',
    'models[].key_assumptions.g_term': 'ratio',
    'reverse_valuation.implied_5y_rev_cagr': 'ratio',
    'financial_metrics.ttm_gross_margin': 'ratio',
    'financial_metrics.dividend_yield_ttm': 'ratio',
    'financial_metrics.roe_dt_latest': 'percent',
    'financial_metrics.roe_dt_3y_med': 'percent',
    'annual_history[].gross_margin': 'ratio',
    'annual_history[].roe_dt': 'percent',
    'recent_quarters[].yoy': 'ratio',
    'recent_quarters[].gross_margin': 'ratio',
  };
  const prices = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const escape = value => String(value ?? '—').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
  const numeric = value => typeof value === 'number' && Number.isFinite(value);
  const number = value => numeric(value) ? prices.format(value) : '—';
  const signedNumber = value => numeric(value) ? `${value > 0 ? '+' : ''}${prices.format(value)}` : '—';
  const displayUnit = (path, value, signed = false) => {
    const format = units[report.field_units?.[path] ?? legacyUnits[path]];
    if (!numeric(value) || !format || !numeric(format.multiplier)) return '—';
    const sign = signed && value > 0 ? '+' : '';
    return `${sign}${number(value * format.multiplier)}${format.suffix}`;
  };
  const stance = range.stance || '估值结论待补充';
  const name = report.stock_name || report.stock_id;
  const pct = displayUnit('valuation_range.gap_mid_pct', range.gap_mid_pct, true);
  const deltaTone = range.gap_mid_pct > 0 ? 'positive' : range.gap_mid_pct < 0 ? 'negative' : '';
  const scenarios = [
    ['悲观', range.bear_price], ['中性下沿', range.base_low_price], ['估值中枢', range.base_mid_price],
    ['中性上沿', range.base_high_price], ['乐观', range.bull_price],
  ];

  function renderRange() {
    const values = [...scenarios.map(([, value]) => value), report.close_price];
    if (!values.every(numeric) || Math.min(...values) === Math.max(...values)) return '';
    const min = Math.min(...values);
    const max = Math.max(...values);
    const position = value => (4 + (value - min) * 92 / (max - min)).toFixed(3);
    const [bear, low, mid, high, bull, close] = values.map(position);
    return `<div class="range" role="img" aria-label="综合估值区间。估值中枢 ${number(range.base_mid_price)} 元，收盘价 ${number(report.close_price)} 元。">
      <div class="axis" aria-hidden="true">
        <span class="band" style="left:${bear}%;right:${100 - Number(bull)}%"></span>
        <span class="band neutral" style="left:${low}%;right:${100 - Number(high)}%"></span>
        <span class="pin mid" style="left:${mid}%"></span>
        <span class="pin close" style="left:${close}%"></span>
      </div>
      <div class="legend" aria-hidden="true"><span><i class="mid"></i>估值中枢</span><span><i class="close"></i>收盘价</span><span><i class="neutral"></i>中性区间</span></div>
    </div>`;
  }

  const modelRows = (report.models ?? []).filter(model => model.status === 'active').map(model => {
    const role = { primary: '主模型', aux: '辅模型' }[model.model_role] ?? '—';
    const interval = [model.base_low_price, model.base_high_price].every(numeric)
      ? `${number(model.base_low_price)}–${number(model.base_high_price)}` : '—';
    const reason = typeof model.selection_reason === 'string' && model.selection_reason.trim()
      ? `<div class="unit" style="margin-left:0;margin-top:4px;white-space:normal">${escape(model.selection_reason)}</div>`
      : '';
    return `<tr><th scope="row">${escape(model.model_label ?? model.model_name)}${reason}</th>
      <td data-label="角色">${role}</td><td data-label="权重">${escape(displayUnit('models[].weight', model.weight))}</td>
      <td data-label="中性区间">${interval}</td><td class="mid-value" data-label="中枢">${number(model.base_mid_price)}</td></tr>`;
  }).join('');

  const modelDetailsHtml = (report.models ?? []).filter(model => model.status === 'active').map(model => {
    const peerTable = Array.isArray(model.peers) && model.peers.length
      ? `<div class="table-wrap"><table><thead><tr><th scope="col">可比公司</th><th scope="col">TTM营收(亿)</th><th scope="col">毛利率</th><th scope="col">EV/GP</th><th scope="col">PE</th></tr></thead><tbody>${model.peers.map(p => `<tr><th scope="row">${escape(`${p.stock_name || '—'} (${p.stock_id || '—'})`)}</th><td>${number(p.ttm_revenue_yi)}</td><td>${escape(displayUnit('models[].peers[].gross_margin', p.gross_margin))}</td><td>${numeric(p.ev_gp) ? `${number(p.ev_gp)}x` : '—'}</td><td>${numeric(p.pe) ? `${number(p.pe)}x` : '—'}</td></tr>`).join('')}</tbody></table></div>`
      : '';
    const a = model.key_assumptions || {};
    const paramChips = [];
    if (a.match_note) paramChips.push(['同业口径', a.match_note]);
    if (a.anchor_note) paramChips.push(['盈利锚', a.anchor_note]);
    if (numeric(a.wacc_base)) paramChips.push(['WACC', displayUnit('models[].key_assumptions.wacc_base', a.wacc_base)]);
    if (numeric(a.ke)) paramChips.push(['股权成本 Ke', displayUnit('models[].key_assumptions.ke', a.ke)]);
    if (numeric(a.g_term)) paramChips.push(['永续增速', displayUnit('models[].key_assumptions.g_term', a.g_term)]);
    const paramsHtml = paramChips.length
      ? `<dl class="facts">${paramChips.map(([k, v]) => `<div><dt>${escape(k)}</dt><dd>${escape(v)}</dd></div>`).join('')}</dl>`
      : '';
    if (!peerTable && !paramsHtml) return '';
    return `<details><summary>${escape(model.model_label ?? model.model_name)} · 模型参数与可比明细</summary>${paramsHtml}${peerTable}</details>`;
  }).join('');

  const financialRows = [
    ['TTM 毛利率', 'ttm_gross_margin'], ['TTM 股息率', 'dividend_yield_ttm'],
    ['最近报告期扣非 ROE', 'roe_dt_latest'], ['近三年扣非 ROE 中位数', 'roe_dt_3y_med'],
  ].map(([label, key]) => `<div><dt>${label}</dt><dd>${escape(displayUnit(`financial_metrics.${key}`, metrics[key]))}</dd></div>`).join('');

  const multiples = report.valuation_multiples;
  const cap = report.capital_structure;
  const multiplesFacts = multiples || cap
    ? [
      ['扣非 PE(TTM)', numeric(multiples?.pe_ttm_dt) ? `${number(multiples.pe_ttm_dt)}x` : '—'],
      ['市净率 PB', numeric(multiples?.pb_common) ? `${number(multiples.pb_common)}x` : '—'],
      ['EV / EBIT', numeric(multiples?.ev_ebit) ? `${number(multiples.ev_ebit)}x` : '—'],
      ['FCF 收益率', displayUnit('valuation_multiples.fcf_yield', multiples?.fcf_yield)],
      ['广义现金（亿）', number(cap?.broad_cash_yi)],
      ['有息负债（亿）', number(cap?.interest_bearing_debt_yi)],
      ['净现金（亿）', signedNumber(cap?.net_cash_yi)],
      ['精细化 EV（亿）', number(cap?.refined_ev_yi)],
    ].map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')
    : '';

  const rev = report.reverse_valuation;
  const reverseHtml = rev
    ? (() => {
      const items = [
        ['25x PE 隐含净利（亿）', number(rev.implied_np_25x_yi)],
        ['30x PE 隐含净利（亿）', number(rev.implied_np_30x_yi)],
        ['当前 / 同业 EV/GP', [rev.current_ev_gp, rev.peer_ev_gp_p50].some(numeric)
          ? `${numeric(rev.current_ev_gp) ? `${number(rev.current_ev_gp)}x` : '—'} / ${numeric(rev.peer_ev_gp_p50) ? `${number(rev.peer_ev_gp_p50)}x` : '—'}` : '—'],
        ['隐含 5 年营收 CAGR', displayUnit('reverse_valuation.implied_5y_rev_cagr', rev.implied_5y_rev_cagr, true)],
        ['第 5 年隐含营收（亿）', number(rev.implied_y5_revenue_yi)],
      ].map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('');
      const note = typeof rev.selection_reason === 'string' && rev.selection_reason.trim()
        ? `<p class="unit" style="margin:8px 0 0">${escape(rev.selection_reason)}</p>` : '';
      return `<details><summary>反向估值隐含预期</summary><dl class="facts">${items}</dl>${note}</details>`;
    })()
    : '';

  const annual = Array.isArray(report.annual_history) ? report.annual_history : [];
  const quarters = Array.isArray(report.recent_quarters) ? report.recent_quarters : [];
  const historyTablesHtml = annual.length || quarters.length
    ? (() => {
      const annualTable = annual.length
        ? `<div class="table-wrap"><table><thead><tr><th scope="col">年度</th><th scope="col">营收（亿）</th><th scope="col">毛利率</th><th scope="col">扣非净利（亿）</th><th scope="col">扣非 ROE</th></tr></thead><tbody>${annual.map(row => `<tr><th scope="row">${escape(row.year)}</th><td data-label="营收（亿）">${number(row.revenue_yi)}</td><td data-label="毛利率">${escape(displayUnit('annual_history[].gross_margin', row.gross_margin))}</td><td data-label="扣非净利（亿）">${number(row.dt_profit_yi)}</td><td data-label="扣非 ROE">${escape(displayUnit('annual_history[].roe_dt', row.roe_dt))}</td></tr>`).join('')}</tbody></table></div>`
        : '';
      const quarterTable = quarters.length
        ? `<div class="table-wrap"><table><thead><tr><th scope="col">季度期末</th><th scope="col">营收（亿）</th><th scope="col">YoY</th><th scope="col">毛利率</th><th scope="col">归母净利（亿）</th></tr></thead><tbody>${quarters.map(row => `<tr><th scope="row">${escape(row.end_date)}</th><td data-label="营收（亿）">${number(row.revenue_yi)}</td><td data-label="YoY">${escape(displayUnit('recent_quarters[].yoy', row.yoy, true))}</td><td data-label="毛利率">${escape(displayUnit('recent_quarters[].gross_margin', row.gross_margin))}</td><td data-label="归母净利（亿）">${number(row.parent_np_yi)}</td></tr>`).join('')}</tbody></table></div>`
        : '';
      return `<details><summary>历史年报与近季财报趋势（${annual.length} 年 / ${quarters.length} 季）</summary>${annualTable}${quarterTable}</details>`;
    })()
    : '';

  const excluded = Array.isArray(report.excluded_models) ? report.excluded_models.filter(m => m && (m.model_label || m.model_name)) : [];
  const excludedHtml = excluded.length
    ? `<details><summary>已排除估值模型（${excluded.length}）</summary><ul>${excluded.map(m => `<li><strong>${escape(m.model_label ?? m.model_name)}</strong>：${escape(m.exclude_reason ?? '不适用')}</li>`).join('')}</ul></details>`
    : '';

  const flags = report.financial_flags;
  const flagGroups = flags ? [['红灯', flags.red_flags], ['黄灯', flags.yellow_flags]] : [];
  const flagsHtml = flagGroups.map(([label, entries]) => Array.isArray(entries)
    ? `<div><dt>${label}</dt><dd>${entries.length} 项</dd>${entries.length ? `<ul>${entries.map(entry => `<li>${escape(entry)}</li>`).join('')}</ul>` : ''}</div>`
    : '').join('');
  const checkpoints = (flags?.checkpoints ?? []).filter(entry => typeof entry === 'string');

  return `<!doctype html>
  <html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escape(name)} · MarketVIX 财报估值快照</title>
  <style>
    :root{color-scheme:light;--paper:#f2f0e9;--card:#fbfaf6;--ink:#192821;--muted:#526057;--line:#d9dcd1;--accent:#23564f;--red:#a03029;--green:#235c45;font:16px/1.55 system-ui,"Microsoft YaHei",sans-serif}
    *{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink)}main{max-width:1080px;margin:auto;padding:36px 28px}
    header{background:#17342f;color:#f7f3e8;padding:clamp(20px,4vw,32px);border-radius:16px 16px 0 0}
    h1,h2,p,dl,dd{margin:0}h1{font-size:clamp(1.8rem,4.5vw,3rem);line-height:1.2;overflow-wrap:anywhere}h2{font-size:1.15rem}
    .brand{font-size:.8rem;color:#cfddd2;margin-bottom:10px}.symbol{font-size:.92rem;color:#cfddd2;margin-top:6px}
    .dates{display:flex;flex-wrap:wrap;gap:4px 20px;color:#d9e5dd;font-size:.8rem;margin-top:16px}
    .headline{background:var(--card);padding:18px 22px;border:1px solid var(--line);border-top:0;border-radius:0 0 16px 16px}
    .conclusion{color:var(--accent);font-weight:650}.conclusion span{font-size:.8rem;color:var(--muted);margin-right:10px}
    .kpis,.scenarios,.facts{display:grid;gap:12px;margin-top:14px}.kpis{grid-template-columns:repeat(3,minmax(0,1fr))}
    .kpis>div{border-top:1px solid var(--line);padding:12px 0 2px}.kpis dd{font-size:clamp(1.1rem,3.8vw,1.9rem);font-weight:650;line-height:1.3}
    section{min-width:0;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px 22px;margin-top:16px}
    dt,.unit,.legend,footer,details summary{color:var(--muted);font-size:.8rem}dd,td:not(:first-child){font-variant-numeric:tabular-nums}
    .positive{color:var(--red)}.negative{color:var(--green)}.range{margin:16px 0}.axis{height:28px;position:relative;margin:4px 0 7px}
    .axis::before,.band{position:absolute;top:10px;height:8px;border-radius:8px}.axis::before{content:"";inset-inline:0;background:#e7e9df}
    .band{background:#d6e0d7}.neutral,.legend i.neutral{background:#90ae9d}.pin{position:absolute;top:4px;width:4px;height:20px;border-radius:4px;transform:translateX(-50%)}
    .mid{background:#23564f}.close{background:#9c552d}.legend{display:flex;flex-wrap:wrap;gap:8px 15px}.legend i{width:9px;height:9px;border-radius:2px;display:inline-block;margin-right:5px}
    .scenarios{grid-template-columns:repeat(5,minmax(0,1fr));margin-top:0}.scenarios>div,.facts>div{background:#f2f4ec;padding:8px 10px;border-radius:8px}
    .scenarios .highlight{background:#dce8df;color:#19483c}.scenarios dd,.facts dd{font-weight:650;white-space:nowrap}.unit{margin-left:6px}
    .table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:.86rem;margin-top:10px}th,td{text-align:left;border-bottom:1px solid var(--line);padding:10px 8px}
    thead th{font-weight:500;color:var(--muted)}tbody th{font-weight:550;min-width:130px}td{white-space:nowrap}.mid-value{font-weight:650;color:var(--accent)}tr:last-child td,tr:last-child th{border-bottom:0}
    .facts{grid-template-columns:repeat(4,minmax(0,1fr))}.flags{grid-template-columns:repeat(2,minmax(0,1fr))}ul{padding-left:1.2em;margin:6px 0 0}details{margin-top:14px}summary{cursor:pointer}footer{padding:16px 2px}
    @media(max-width:580px){
      main{padding:14px 10px}section,.headline{padding:14px 12px}
      .scenarios{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
      .kpis{gap:8px}.kpis dt{font-size:.68rem}.facts{grid-template-columns:repeat(2,minmax(0,1fr))}
      table,tbody{display:block}thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
      tbody tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:10px;border-top:1px solid var(--line)}
      tbody th{grid-column:1/-1}tbody th,tbody td{border:0;padding:0}
      td::before{display:block;content:attr(data-label);color:var(--muted);font-size:.72rem;font-weight:400}
    }
  </style></head><body><main>
  <header><p class="brand">MarketVIX · 个股财报估值</p><h1>${escape(name)}</h1><p class="symbol">${escape(report.stock_id)}</p>
    <p class="dates"><span>收盘行情 ${escape(report.trade_date)}</span><span>财报期末 ${escape(report.report_end_date)}</span><span>非实时盘中行情</span></p>
  </header>
  <div class="headline"><p class="conclusion"><span>综合估值结论</span>${escape(stance)}</p>
    <dl class="kpis"><div><dt>收盘价 / 元</dt><dd>${number(report.close_price)}</dd></div>
      <div><dt>估值中枢 / 元</dt><dd>${number(range.base_mid_price)}</dd></div>
      <div><dt>相对中枢偏离</dt><dd class="${deltaTone}">${escape(pct)}</dd></div></dl></div>
  <section aria-labelledby="range-heading"><h2 id="range-heading">综合估值区间<span class="unit">元 / 股</span></h2>${renderRange()}
    <dl class="scenarios">${scenarios.map(([label, value]) => `<div${label === '估值中枢' ? ' class="highlight"' : ''}><dt>${label}</dt><dd>${number(value)}</dd></div>`).join('')}</dl></section>
  ${modelRows || excludedHtml ? `<section><h2 id="model-heading">模型对照<span class="unit">元 / 股</span></h2>${modelRows ? `<div class="table-wrap" tabindex="0" role="region" aria-labelledby="model-heading">
    <table><thead><tr><th scope="col">模型</th><th scope="col">角色</th><th scope="col">权重</th><th scope="col">中性区间</th><th scope="col">中枢</th></tr></thead>
    <tbody>${modelRows}</tbody></table></div>` : ''}${modelDetailsHtml}${reverseHtml}${excludedHtml}</section>` : (reverseHtml ? `<section><h2>估值拓展</h2>${reverseHtml}</section>` : '')}
  <section><h2>财务读数</h2><dl class="facts">${financialRows}</dl>${multiplesFacts ? `<details><summary>现行估值倍数与资本结构</summary><dl class="facts">${multiplesFacts}</dl></details>` : ''}${historyTablesHtml}</section>
  ${flagsHtml || checkpoints.length ? `<section><h2>财报红黄灯</h2><dl class="facts flags">${flagsHtml}</dl>
    ${checkpoints.length ? `<details><summary>跟踪检查点（${checkpoints.length}）</summary><ul>${checkpoints.map(entry => `<li>${escape(entry)}</li>`).join('')}</ul></details>` : ''}</section>` : ''}
  <footer>${escape(report.disclaimer ?? '')}</footer>
  </main></body></html>`;
}
