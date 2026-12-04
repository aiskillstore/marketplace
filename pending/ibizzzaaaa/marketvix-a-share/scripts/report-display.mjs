const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(value) {
  return String(value ?? '—').replace(/[&<>"']/g, char => escapes[char]);
}

export function num(value, digits = 2) {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function section(title, body) {
  return `<section><h2>${esc(title)}</h2>${body}</section>`;
}

export function kpis(items) {
  const cards = items.map(([label, value]) =>
    `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`
  );
  return `<dl class="kpis">${cards.join('')}</dl>`;
}

export function table(headers, rows) {
  if (!rows.length) return '<p class="empty">暂无数据</p>';
  const heading = headers.map(label => `<th scope="col">${esc(label)}</th>`).join('');
  const body = rows.map(row => {
    const cells = row.slice(1).map((value, index) =>
      `<td><span class="cell-label" aria-hidden="true">${esc(headers[index + 1])}</span>${esc(value)}</td>`
    );
    return `<tr><th scope="row">${esc(row[0])}</th>${cells.join('')}</tr>`;
  });
  return `<div class="table-wrap"><table><thead><tr>${heading}</tr></thead><tbody>${body.join('')}</tbody></table></div>`;
}

export function renderDocument(report, disclaimer) {
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(report.title)} · MarketVIX</title>
<style>
  :root {
    color-scheme: light;
    font: 16px/1.55 system-ui, "Microsoft YaHei", sans-serif;
    color: #192821;
    background: #f2f0e9;
    font-variant-numeric: tabular-nums;
    --muted: #526057;
    --line: #d9dcd1;
    --accent: #23564f;
  }
  * { box-sizing: border-box; }
  body, dl, dd, h1, h2 { margin: 0; }
  main { max-width: 1080px; margin: auto; padding: 28px; }
  header, section { padding: 20px 24px; border-radius: 14px; overflow-wrap: anywhere; }
  header { background: #17342f; color: #f7f3e8; }
  header .brand, header time { color: #cfddd2; font-size: .85rem; }
  h1 { font-size: clamp(1.7rem, 4vw, 2.6rem); line-height: 1.25; margin-block: 6px; }
  header p { margin: 4px 0; }
  section { background: #fbfaf6; border: 1px solid var(--line); margin-top: 14px; }
  h2 { font-size: 1.15rem; margin-bottom: 12px; }
  ul, ol { padding-left: 1.4rem; }
  p, ul, ol { margin-block: 8px; }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(155px, 100%), 1fr)); gap: 8px; }
  .kpis > div { background: #edf2e9; border-radius: 8px; padding: 10px 12px; }
  dt, .empty, footer { color: var(--muted); font-size: .85rem; }
  dd { font-weight: 650; font-size: clamp(1rem, 2.2vw, 1.45rem); }
  .table-wrap { max-width: 100%; overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: .88rem; }
  th, td { padding: 9px 7px; text-align: right; border-bottom: 1px solid var(--line); }
  thead th { color: var(--muted); font-weight: 500; }
  tr > :first-child { text-align: left; }
  tbody tr:last-child > * { border-bottom: 0; }
  .cell-label { display: none; }
  footer { padding: 15px 2px; }
  meter { accent-color: var(--accent); }
  @media (max-width: 600px) {
    main { padding: 12px 10px; }
    header, section { padding: 14px; }
    .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .kpis > div { padding: 8px; }
    .kpis > div:last-child:nth-child(odd) { grid-column: 1 / -1; }
    table, tbody { display: block; }
    thead { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
    tbody tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px 12px; border-top: 1px solid var(--line); padding-block: 9px; }
    tbody th { grid-column: 1 / -1; }
    tbody th, tbody td { border: 0; padding: 0; text-align: left; }
    .cell-label { display: block; font-size: .75rem; color: var(--muted); }
  }
</style></head><body><main>
<header><span class="brand">MarketVIX</span><h1>${esc(report.title)}</h1>
${report.subtitle ? `<p>${esc(report.subtitle)}</p>` : ''}
<time>交易日 ${esc(report.date)}</time></header>
${report.sections}
<footer>${esc(disclaimer ?? '')}</footer>
</main></body></html>`;
}
