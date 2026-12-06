"""Render the local HTML template chooser from the published catalogue."""

from __future__ import annotations

from html import escape
from urllib.parse import urlsplit


DEFAULT_YEAR = 2026
PUBLIC_TEMPLATE_ID = "pixel"


FILE_QUESTION = "你有可用的聊天文件吗？"
FILE_OPTIONS = {"ready": "已有聊天文件", "missing": "没有微信聊天文件"}
METHOD_QUESTION = "你想怎么准备这段微信记录？"
METHODS = (
    ("ai", "用AI帮我处理", "请先问我是否同意在本机按名称找微信、导出工具和已有导出文件，只看文件名、格式和大小。本机找不到合适结果，再上网找工具。需要安装或导出时，请先问我，同意后直接替我操作。"),
    ("screenshot", "截图提供", "我会提供聊天截图，请按截图帮我整理。"),
    ("manual", "手动复制", "我会手动复制聊天内容。"),
)


STYLE = """
* { box-sizing: border-box; }
body { margin: 0; color: #252a24; background: #f7f4ec; font: 16px/1.65 "DM Sans", system-ui, sans-serif; }
main { max-width: 66rem; margin: auto; padding: clamp(24px, 5vw, 64px) 20px; }
h1 { margin: 0 0 8px; font-size: clamp(28px, 4vw, 44px); }
fieldset { margin: 18px 0; padding: 0; border: 0; min-width: 0; }
legend { margin-bottom: 6px; font-weight: 700; }
.choice { display: inline-flex; align-items: center; gap: 5px; border: 1px solid #c9c6b9; border-radius: 6px; padding: 7px 12px; margin: 0 6px 6px 0; cursor: pointer; background: #fffdf8; }
.choice:has(:checked) { border-color: #824028; background: #ffeadb; }
input { accent-color: #824028; }
input[type=text], input[type=number], select { font: inherit; max-width: 100%; padding: 6px 9px; }
input[type=text] { display: block; width: min(100%, 36rem); }
[hidden] { display: none !important; }
#help, #path-row { margin-top: 6px; }
#reply { display: block; margin: 8px 0; overflow-wrap: anywhere; }
#status { margin-left: 10px; }
h2 { margin: 0; font-size: 22px; }
p { margin: 4px 0 12px; }
a { color: #824028; text-underline-offset: 3px; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); gap: 14px; margin: 24px 0; }
article { display: flex; flex-direction: column; padding: 20px; border: 1px solid #c9c6b9; border-radius: 10px; background: #fffdf8; }
article.selected { outline: 2px solid #935036; }
code { color: #5b6258; }
.actions { display: flex; gap: 14px; flex-wrap: wrap; align-items: center; margin-top: auto; }
button { padding: 8px 14px; border: 0; border-radius: 6px; font: inherit; font-weight: 650; color: white; background: #824028; cursor: pointer; }
button:disabled { background: #676a61; cursor: default; }
form { margin-bottom: 24px; }
footer { margin-top: 26px; border-top: 1px solid #c9c6b9; padding-top: 14px; font-size: 14px; color: #535b50; }
"""

SCRIPT = """
const form = document.getElementById('choices');
const get = id => document.getElementById(id);
const theme = document.querySelector('[data-theme]')?.dataset.theme || '';
function refresh() {
  const file = form.elements.file.value;
  const custom = form.elements.period.value === 'other';
  const yearInput = get('other-year');
  const year = custom ? yearInput.value : form.elements.period.value;
  const path = get('path').value.trim();
  yearInput.disabled = file !== 'ready' || !custom;
  get('custom-year-row').hidden = !custom;
  get('path-row').hidden = file !== 'ready';
  get('help').hidden = file !== 'missing';
  get('period-field').hidden = file !== 'ready';
  const hasPublicTemplate = Boolean(theme);
  get('template-field').hidden = file !== 'ready';
  get('billing').hidden = file !== 'ready' || !hasPublicTemplate;
  get('status').textContent = '';
  const validYear = !custom || (year && yearInput.validity.valid);
  let reply = '';
  if (file === 'missing') {
    const method = form.elements.method.value;
    reply = '我没有微信聊天文件。' + (method ? get('method-' + method).dataset.reply : '');
  } else if (file === 'ready' && validYear) {
    const choices = '年报年份：' + year + ' 年。' + (theme ? '我选择模板 ' + theme + '。' : '');
    reply = '我已有聊天文件' + (path ? '，本机路径是「' + path + '」' : '，稍后提供本机路径') + '。' + choices;
  }
  get('reply').textContent = reply;
  get('copy').disabled = !reply;
}
form.addEventListener('input', refresh);
form.addEventListener('change', refresh);
form.addEventListener('submit', event => event.preventDefault());
get('copy').addEventListener('click', async () => {
  const reply = get('reply').textContent;
  try {
    await navigator.clipboard.writeText(reply);
    if (reply === get('reply').textContent) get('status').textContent = '已复制，请粘贴到对话中。';
  } catch {
    get('status').textContent = '请选中上方回复，手动复制。';
  }
});
refresh();
"""


def card(template: dict[str, str]) -> str:
    theme = escape(template["id"])
    url = template["preview_url"]
    parsed = urlsplit(url)
    if parsed.scheme not in {"https", "http"} or not parsed.netloc:
        raise ValueError("试读地址需要有效的 HTTP 或 HTTPS 网址")
    name = escape(template["name"])
    return f"""<article data-theme="{theme}">
  <h2>{name}</h2>
  <code>{theme}</code>
  <p>{escape(template["description"])}</p>
  <div class="actions">
    <a href="{escape(url)}" target="_blank" rel="noreferrer" aria-label="试读{name}">免费试读 ↗</a>
  </div>
</article>"""


def render(templates: list[dict[str, str]], price: int, year: int = DEFAULT_YEAR) -> str:
    if not 2000 <= year <= 2100:
        raise ValueError("年份必须在 2000 到 2100 之间")
    public_templates = [template for template in templates if template.get("id") == PUBLIC_TEMPLATE_ID]
    if public_templates:
        cards = "\n".join(card(template) for template in public_templates)
        options = f'<div class="grid">{cards}</div>'
    else:
        options = "<p>当前聊天类型暂无已发布模板。</p>"
    methods = "\n".join(
        f'<label class="choice"><input type="radio" name="method" id="method-{key}" '
        f'value="{key}" data-reply="{escape(reply)}">{escape(label)}</label>'
        for key, label, reply in METHODS
    )
    return f"""<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>选择聊天年报模板 · chatsummary</title>
  <style>{STYLE}</style>
</head>
<body><main>
  <h1>准备你的聊天年报</h1>
  <p>选好后，把回复复制给 Agent。</p>
  <form id="choices">
    <fieldset><legend>{FILE_QUESTION}</legend>
      <label class="choice"><input type="radio" name="file" value="ready">{FILE_OPTIONS["ready"]}</label>
      <label class="choice"><input type="radio" name="file" value="missing">{FILE_OPTIONS["missing"]}</label>
      <div id="path-row" hidden><label>本机文件路径（也可稍后在对话中提供）<input type="text" id="path" autocomplete="off" spellcheck="false"></label></div>
      <div id="help" hidden><p>{METHOD_QUESTION}</p>
        {methods}
        <p><a href="https://chatsummary.fulleen.com/preview.html#wechat" target="_blank" rel="noreferrer">查看微信准备指南 ↗</a></p>
      </div>
    </fieldset>
    <fieldset id="period-field" hidden><legend>年报年份</legend>
      <label class="choice"><input type="radio" name="period" value="{DEFAULT_YEAR}" {'checked' if year == DEFAULT_YEAR else ''}>{DEFAULT_YEAR} 年</label>
      <label class="choice"><input type="radio" name="period" value="other" {'checked' if year != DEFAULT_YEAR else ''}>其他年份</label>
      <label id="custom-year-row" hidden>输入年份 <input id="other-year" type="number" min="2000" max="2100" step="1" required value="{year if year != DEFAULT_YEAR else ''}"></label>
    </fieldset>
    <fieldset id="template-field" hidden><legend>公开模板</legend>{options}</fieldset>
    <output id="reply" aria-label="发给 Agent 的回复"></output>
    <button type="button" id="copy" disabled>复制选项给 Agent</button><span id="status" role="status"></span>
  </form>
  <section id="billing" hidden><h2>每份年报 {price} 积分</h2>
  <p>下载基础客户端、自检和选模板免费。授权时只检查余额。首次领取所选模板时，从 Fulleen 钱包扣款，随后在本机生成 HTML。同一份年报重试免费。</p>
  </section>

  <footer>本服务由深圳市弗临人工智能有限责任公司提供。</footer>
</main><script>{SCRIPT}</script></body>
</html>"""
