"""Public editorial guides. No runtime dependencies, tracking, or third-party copies."""
from hashlib import sha256
from base64 import b64encode
from html import escape
from pathlib import Path

BASE = "https://2011185725jk-ctrl.github.io/write-competition-application/"
REPO = "https://github.com/2011185725jk-ctrl/write-competition-application"

# A guide links straight to original publishers and explains why each source matters.
GUIDES = {
    "challenge-cup": (
        "挑战杯", "挑战杯国奖作品选读", "答辩 PPT、技术文档与讲稿",
        "同一套方案，书面材料要保留多少细节，上台又该讲到哪一步？可以把北邮团队的两份原稿并排打开，再读华中科技大学的答辩稿。",
        [
            ("cc19-bupt-deck", "从一张架构图读起",
             "先看答辩第 5 页，试着用一句话解释数据怎样流过各个模块。再翻原合订本第 11 页，圈出只在书面材料里出现的细节。本地技术节选对应第 5 页。",
             "继续读第 16–19 页。给每组结果记下对照对象、推理速度和精度。若对照对象变了，就不能只凭两个加速倍数判断哪次改进更有效。",
             [("cc19-bupt-deck", "决赛 PPTX · 27 页"), ("cc19-bupt-excerpt", "合订本来源页")]),
            ("cc19-hust-speech", "让开场的四个难点都有下文",
             "这支队伍在仓库里标明了讲稿的读法。把开头的四个质检难点写在纸上，读到一个改动，就回头标记它解决了哪一项。",
             "保留下来的材料是讲稿。演示文件没有在该页面公开，不能从文字推断幻灯片版式。",
             [("cc19-hust-speech", "团队公开讲稿")]),
            ("cc-hznu", "从城市形态追到场馆应用",
             "杭州师范大学的报道把热岛、雨岛与城市形态放到同一项研究中。先分清哪些是直接观测的数据，哪些是模型给出的判断。",
             "只有项目介绍时，可以借鉴选题。要看模型怎样验证，可以接着读数学建模专题里的公开论文。",
             [("cc-hznu", "学校项目介绍")]),
        ],
        "从自己的报告选一张最重要的图，分别写一句给评委听的结论和一句供读者复核的测试条件。"
    ),
    "innovation": (
        "国创赛", "中国国际大学生创新大赛", "国创赛金奖项目与“互联网+”路演稿",
        "商业模式写到“合作”两个字就停下，读者很难判断收入从哪里来。读《夏小满》时，先区分付钱的人、使用产品的人和提供渠道的人。",
        [
            ("inno2021-xmx", "从一次合作讲清收入来源",
             "第七届中国国际“互联网+”大学生创新创业大赛的公开路演稿有删节。读到敦煌文创合作时，把设计费、销售分成和版税分别列成三行。",
             "每一行都试着写清谁向谁付款、在什么条件下结算。讲稿没有交代的条款留空。正式结果可核对高教主赛道金奖序号 86、最佳创意奖 D11。",
             [("inno2021-xmx", "高校公开路演稿节选")]),
            ("inno-ustb", "爬壁机器人转过墙角的那一刻",
             "把动作拆成接近外凸墙角、跨过棱边和重新贴合三步。每一步都看一看，哪些部件还在接触墙面，哪些已经离开。",
             "准备自己的样机材料时，优先拍同一角度、同一负载下的连续照片。学校介绍能说明技术问题，不能替代你的试验记录。",
             [("inno-ustb", "学校项目介绍")]),
            ("inno-cau", "农业项目如何选对照地块",
             "读盐碱地改良项目时，把地块原始条件、改良措施和结果分开记录。要比较改良前后，还需要核实作物、时间和测量方法。",
             "可以用公开介绍准备访谈问题。完整申报书和商业计划书仍待核实，页面仅列出能回到原出处的内容。",
             [("inno-cau", "学校项目介绍")]),
        ],
        "选一项合作，把承诺、实际交付和已经结算的收入分开写，并为每一句标出自己能提供的证据。"
    ),
    "modeling": (
        "数学建模", "数学建模获奖论文", "同一道热浪赛题，三种建模方法",
        "2025 年 MathWorks Math Modeling Challenge 公开了三支获奖队伍的解答。把三篇论文放在一起，先比较它们怎样定义风险，再看模型。",
        [
            ("us-m31", "先辨认每个温度值代表什么",
             "从论文摘要往下找，分别记下温度变量、时间尺度和适用的城市。遇到图表时，先核对坐标轴和单位，再判断结论能用到哪里。",
             "下面三份 PDF 均来自主办方。可以先下载，再分别搜索 assumptions、validation 和 sensitivity，定位假设与模型检查。不同队伍的章节名称可能不同。",
             [("us-m31", "冠军 · 18111"), ("us-m32", "亚军 · 17928"), ("us-m33", "季军 · 17524")]),
            ("cn-gx-2009", "换一道题，检查决策标准",
             "眼科病床安排涉及患者等候和资源利用。阅读时先列出模型能调整的量，再看哪些限制无法由建模者决定。把一条建议追溯到相应的模型输出。",
             "奖项依据为高校资源页的标注。正文匿名，尚未独立核实组委会队号。",
             [("cn-gx-2009", "公开论文 PDF")]),
        ],
        "为三支队伍各记录一个关键假设、一种验证办法和一项仍未解释的误差。用自己的数据复核后再决定是否采用。"
    ),
    "cfa": (
        "CFA", "CFA 研究挑战赛", "全球冠军研究报告与答辩演示",
        "CFA Institute Research Challenge 的报告和演示可配对阅读。选一项估值假设，沿着原始指标、模型结果和答辩页逐步查找证据。",
        [
            ("cfa-rc-2026", "支付业务的增长假设",
             "从滑铁卢大学报告第 2 页的业务指标出发，在第 7–9 页标出估值、财务与风险分析中使用的假设。再看团队在演示里先回答了哪一个问题。",
             "演示 PDF 包含大量补充材料。总页数不代表正式答辩的展示页数。",
             [("cfa-rc-2026", "研究报告 PDF"), ("cfa-rc-2026-deck", "演示 PDF")]),
            ("cfa-rc-2025", "房地产项目的情景分析",
             "先读报告第 3 页的土地储备和市场范围，再翻到第 9–11 页，观察不同情景下哪些变量发生变化。试着在演示中找到对应的证据。",
             "比较不同行业的作品时，保留各自的业务定义和单位。这些往届材料供研究写作练习使用。",
             [("cfa-rc-2025", "研究报告 PDF"), ("cfa-rc-2025-deck", "演示 PDF")]),
            ("cfa-rc-2024", "货运合同怎样进入收入预测",
             "选择一个与货运合同或运力利用率相关的指标，回到第 6–9 页，检查它怎样进入收入或风险假设。",
             "结合完整报告读演示，留意团队保留了哪些假设、把哪些细节留在了附录。",
             [("cfa-rc-2024", "研究报告 PDF"), ("cfa-rc-2024-deck", "演示 PDF")]),
        ],
        "从报告里选一个预测值，用一张纸列出指标定义、数据来源和关键假设，再查答辩演示有没有交代最容易被误解的条件。"
    ),
}


def list_guides():
    return "".join(f'<a href="{BASE}{slug}/">{escape(spec[0])}</a>' for slug, spec in GUIDES.items())


def page(slug, sources, mark, css):
    short, title, subtitle, intro, entries, practice = GUIDES[slug]
    name = f"{title} · {subtitle}"
    digest = b64encode(sha256(css.encode()).digest()).decode()
    url = BASE + slug + "/"
    chunks = [f'''<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'sha256-{digest}'">
<title>{escape(name)} | 竞赛助手</title>
<link rel="canonical" href="{url}">
<meta name="description" content="{escape(intro)}">
<meta property="og:locale" content="zh_CN">
<meta property="og:type" content="article">
<meta property="og:site_name" content="竞赛助手">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{escape(name)}">
<meta property="og:description" content="{escape(intro)}">
<meta property="og:image" content="{BASE}share.png">
<meta property="og:image:alt" content="竞赛助手 · 公开作品检索">
<meta name="twitter:card" content="summary_large_image">
<style>{css}</style></head>
<body><header><div class="wrap">
<nav><a href="../" class="brand">{mark}竞赛助手</a><a href="../">检索所有作品 ↗</a></nav>
<h1>{escape(title)}</h1><p>{escape(subtitle)}</p>
</div></header>
<main class="wrap"><p class="lead">{escape(intro)}</p>''']
    for i, (key, heading, paragraph, note, links) in enumerate(entries, 1):
        row = sources[key]
        identity = " · ".join(str(row.get(k) or "") for k in ("year", "school", "award") if row.get(k))
        label = row["title"] if slug != "modeling" or key != "us-m31" else "2025 M3 Challenge · Heat wave modeling"
        chunks.append(f'''<article id="{key}">
<small>{i:02d}　 /　{escape(identity)}</small><h2>{escape(heading)}</h2>
<h3>{escape(label)}</h3><p>{escape(paragraph)}</p>
<p class="note">{escape(note)}</p><div class="links">''')
        for target, caption in links:
            src = sources[target]
            href = src.get("url") or src["page"]
            chunks.append(f'<a class="file" href="{escape(href)}">{escape(caption)} ↗</a>')
        chunks.append(f'''<a href="{escape(row["proof_url"])}">核对奖项 ↗</a>
<a href="../#case-{key}">查看资料和出处</a></div></article>''')
    chunks.append(f'''<section><h2>用自己的项目试一次</h2>
<p>{escape(practice)}</p><div class="links"><a class="file" href="{REPO}#安装">安装竞赛助手</a>
<a href="{REPO}/releases/latest/download/engineering-example.docx">下载可编辑的 Word 教学样张</a></div></section>
<footer><p>更多专题</p><div class="links">{list_guides()}</div>
<p>原稿与奖项以发布方为准。引用作品请注明原始来源，并遵守当届竞赛规则。</p>
<a href="{REPO}">GitHub</a>　<a href="{REPO}#引用与分享">引用工具</a></footer>
</main></body></html>''')
    return "\n".join(chunks)


def build_guides(folder, rows, mark):
    sources = {r["key"]: r for r in rows}
    css = Path(__file__).with_name("collections.css").read_text(encoding="utf-8").strip()
    locations = [BASE]
    for slug in GUIDES:
        target = folder / slug / "index.html"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(page(slug, sources, mark, css).encode())
        locations.append(BASE + slug + "/")
    body = "".join(f"  <url><loc>{escape(loc)}</loc></url>\n" for loc in locations)
    sitemap = ('<?xml version="1.0" encoding="UTF-8"?>\n'
               '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
               + body + '</urlset>\n')
    (folder / 'sitemap.xml').write_bytes(sitemap.encode())
