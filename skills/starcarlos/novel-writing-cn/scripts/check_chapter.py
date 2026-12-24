#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""章节体检：只出数字和原文位置，不替人下「写得好不好」的判断。

    python3 check_chapter.py 正文/第012章-进城.md --book . --stamp     # 最常用
    python3 check_chapter.py 第三章.md --prev 第一章.md 第二章.md --pov 阿渡 --anchor 文风.md
    python3 check_chapter.py 正文/第*.md --book .          # 多章：每章一行汇总，看漂移

--book    书稿目录。给了它，下面几项没写的会自动补上：
            --prev    正文/ 里章号比本章小的最近三章（按文件名里的第一个数字认章号）
            --config  写作配置.json（有的话）
            --anchor  文风.md（里面有「样本」小节且够 300 字的话）
            --pov     账本.json 里的「主角」
--prev    之前的章节（按顺序），查跨章重复、开头结尾是否连着几章一个样。第一章不用给
--pov     主角名，统计他是在「看」还是在「做」
--anchor  文风样本。给整份 文风.md 就行，脚本只取「样本」开头的小节
--config  覆盖默认阈值的 JSON（键见 DEFAULTS）
--stamp   末尾输出一行自检行，可单独交付给作者（以 > 开头，脚本重跑时会跳过它）
--json    机器可读输出

三档结果：
  超限  超过当前配置的阈值。脚本退出码 1。
  留意  成片出现才报，逐处回到上下文判断，不要求清零。
  信息  只是数字，供对比。

词表在同目录 ai_phrases.txt。只依赖标准库，Python 3.8+。
阈值是可调整的写作偏好，不能用来判定文章来源。
"""
import argparse
import collections
import json
import os
import re
import statistics
import sys

DEFAULTS = {
    "min_han": 1800,            # 每章汉字下限
    "max_han": 2200,            # 超过只提醒
    "hard_max_han": 2500,       # 超过算超限
    "dialogue_line_min": 40,    # 对话行占比（%）低于提醒
    "dialogue_line_max": 70,    # 高于提醒
    "simile_per_k": 4.0,        # 比喻标记词每千字上限
    "simile_min_hits": 4,       # 少于这个数不判（短章不误伤）
    "not_x_but_y_max": 1,       # 「不是X，是Y」每章上限（含跨句变体）
    "title_min": 2,
    "title_max": 4,
    "single_sentence_para_max": 45,  # 叙述段里一句一段的占比上限（%）
    "long_para_han": 180,       # 单段超过提醒
    "stutter_len": 6,           # 短句：不超过几个汉字
    "stutter_run": 7,           # 连续几句短句算电报体
    "sentence_cv_min": 0.45,    # 句长变异系数低于此值：节奏匀速
    "para_opening_max": 30,     # 同一个字开头的叙述段占比上限（%）
    "dash_min_hits": 5,
    "dash_per_k": 2.0,          # 破折号每千字
    "filter_per_k": 4.0,        # 过滤词（看到/听到/意识到…）每千字
    "pov_perception_max": 30,   # 主角作主语时感知动词占比上限（%）
    "repeat_sentence_len": 12,  # 这么长的句子章内重复就报
    "ending_same_run": 3,       # 连续几章同一种结尾/开头就提醒
    "golden_line_max": 1,       # 段末金句每章上限
    "connective_per_k_min": 4.0,  # 叙述里口语连接词每千字低于此值：只有动作没有判断
}

HAN = re.compile(r"[一-鿿]")
QUOTE_RE = re.compile(r"「[^」\n]*」|『[^』\n]*』|“[^”\n]*”")
SENT_END = re.compile(r"[。！？!?…]+[」』”]?")

# 比喻标记词。排除「画像/现象/不像话」等非比喻用法。只是候选，需人眼确认。
SIMILE_RE = re.compile(
    r"仿佛|宛如|宛若|好似|犹如|如同|恍若|恍如|好像|像是|似的|"
    r"(?<![好不头图画影录摄肖偶雕塑佛铜神蜡遗现印迹气星万想])像(?![头像素样话是章模极])|"
    r"(?:死|水|冰|火|潮水|石头|木头|机器|纸|铁|鬼|死人|刀|针|网|墙)一[样般]"
)
# 「不是X，是Y」单句版与跨句版；排除「是不是」「不是吗」「不是因为/说/以为」。
NOT_X_BUT_Y = re.compile(
    r"(?<!是)(?:不是|并非|不再是)(?!吗|因为|说|听说|以为|觉得|认为|不)"
    r"[^。！？!?\n]{1,24}?"
    r"(?:[，,、；;]\s*(?:而是|是|而)(?!什么|假的|真的|谁|哪|怎么)|[。！？!?]\s*(?:而)?是(?!什么|谁|哪|怎么|不是))"
)
NEGATION_PARADE = re.compile(
    r"(?:没有[^。！？!?\n，,]{1,12}[，,]){2}|"
    r"没有[^。！？!?\n，,]{1,14}[。！？!?]\s*(?:也)?没有[^。！？!?\n，,]{1,14}[。！？!?]\s*[^。！？!?\n，,]{0,6}只有"
)
TRIPLE_PARALLEL = re.compile(
    r"([一-鿿]{2})[^，。！？!?\n、；]{1,12}[，、；]\1[^，。！？!?\n、；]{1,12}[，、；]\1"
)
ACTION_VERB = re.compile(
    r"伸手|抬手|探手|拿起|拿过|取出|取过|掏出|摸出|抓起|攥住|握住|捏住|按住|推开|拉开|打开|关上|"
    r"放下|递给|挑开|掀开|扯开|拧开|倒出|端起|转身|回头|抬头|低头|弯腰|俯身|走到|走向|坐下|站起|"
    r"看向|看着|盯着|扫过"
)
# 判断和因果的线索，只提供频次。
CONNECTIVE = re.compile(r"好歹|幸亏|索性|凭什么|犯不着|合着|万幸|也罢|倒不如|要不|不然|否则|再说|这么一来|照这么说|谁让|那就|这才|为的是|可惜|亏得|既然|宁可|没准|保不齐|横竖|哪怕|即便|总归|想必|难道|偏要|顶多|敢情|按理说")
FILTER_WORD = re.compile(r"(?:看到|看见|听到|听见|感觉到|感到|意识到|注意到|发现|察觉到?)")
PERCEPTION = re.compile(r"看|望|盯|瞥|瞧|打量|注视|观察|听|闻到|注意到|发现|察觉|意识到|感觉")
GOLDEN_KEY = re.compile(r"才是|终究|从来|永远|注定|不过如此|而已")
FUNCTION_WORDS = list(
    "的了着过就也还又都却便才只很太更最在是有把被给让向从对和与跟但可而"
    "吧呢啊嘛呀么这那哪谁什怎没不别"
)


def han_len(s):
    return len(HAN.findall(s))


def load_text(path):
    with open(path, encoding="utf-8") as f:
        raw = f.read()
    title = ""
    lines = []
    in_selfcheck = False
    for line in raw.splitlines():
        s = line.strip()
        if s.startswith("#"):
            # 正文之前的标题里，优先取「第X章 …」，否则取离正文最近的一个
            h = s.lstrip("#").strip()
            if not lines and not re.match(r"^第?\s*[0-9零一二三四五六七八九十百千两]+\s*[章节回]", title):
                title = h
            continue
        if s.startswith(">") or s in ("---", "***", "") or s.startswith("<!--"):
            continue
        if re.match(r"^(自检|【自检|\*\*自检)", s):
            in_selfcheck = True
        if in_selfcheck:
            continue
        lines.append(s)
    return title, lines


def load_anchor(path):
    """文风样本。文件里有「样本」开头的小节就只取那些小节的正文，否则取全文。"""
    with open(path, encoding="utf-8") as f:
        raw = f.read().splitlines()
    picked, taking, found = [], False, False
    for line in raw:
        s = line.strip()
        m = re.match(r"^(#+)\s*(.*)$", s)
        if m:
            taking = m.group(2).startswith("样本")
            found = found or taking
            continue
        if taking and s and not s.startswith(">") and not s.startswith("|") and s not in ("---", "***"):
            picked.append(s)
    if found:
        return picked
    return load_text(path)[1]


def clean_title(title):
    t = re.sub(r"^第?\s*[0-9零一二三四五六七八九十百千两]+\s*[章节回卷]?\s*[：:·、.\-—\s]*", "", title)
    return t.strip()


def split_sentences(paragraph):
    parts, last = [], 0
    for m in SENT_END.finditer(paragraph):
        seg = paragraph[last:m.end()].strip()
        if han_len(seg):
            parts.append(seg)
        last = m.end()
    tail = paragraph[last:].strip()
    if han_len(tail):
        parts.append(tail)
    return parts


def has_quote(p):
    return bool(QUOTE_RE.search(p))


def starts_with_quote(p):
    return p[:1] in "「『“"


def strip_quotes(text):
    return QUOTE_RE.sub("", text)


def per_k(count, total):
    return count * 1000.0 / total if total else 0.0


def context(text, start, end, width=14):
    a = max(0, start - width)
    b = min(len(text), end + width)
    return text[a:b].replace("\n", "／")


def ngrams(text, n):
    han = "".join(HAN.findall(text))
    return collections.Counter(han[i:i + n] for i in range(len(han) - n + 1))


def dedup_sliding(pairs):
    kept = []
    for g, c in pairs:
        if not any(g[1:] == k[:-1] or g[:-1] == k[1:] for k, _ in kept):
            kept.append((g, c))
    return kept


def load_lexicon(path):
    """ai_phrases.txt：
        [类别名] mode=hard limit=0 scope=all note=提示
        [类别名] mode=density min=4 per_k=1.5 scope=narr note=提示
        字面串
        re:正则
    mode=hard     命中数 > limit 即超限
    mode=density  命中数 >= min 且 每千字 >= per_k 才留意
    mode=info     只统计
    scope  all 全文 / narr 去掉引号内台词 / tail 章末 180 字符
    """
    cats = []
    if not os.path.exists(path):
        print("没找到词表 %s，词表类检查全部跳过。" % path, file=sys.stderr)
        return cats
    cur = None
    with open(path, encoding="utf-8") as f:
        for line in f:
            s = line.strip()
            if not s or s.startswith("#"):
                continue
            m = re.match(r"^\[(.+?)\]\s*(.*)$", s)
            if m and not s.startswith("re:"):
                rest = m.group(2)
                note = ""
                nm = re.search(r"note=(.*)$", rest)
                if nm:
                    note = nm.group(1).strip()
                    rest = rest[:nm.start()]
                opts = dict(re.findall(r"(\w+)=(\S+)", rest))
                cur = {
                    "name": m.group(1),
                    "mode": opts.get("mode", "hard"),
                    "limit": int(opts.get("limit", 0)),
                    "min": int(opts.get("min", 1)),
                    "per_k": float(opts.get("per_k", 0)),
                    "scope": opts.get("scope", "all"),
                    "note": note,
                    "patterns": [],
                }
                cats.append(cur)
                continue
            if cur is None:
                continue
            if s.startswith("re:"):
                try:
                    cur["patterns"].append(re.compile(s[3:]))
                except re.error as e:
                    print("词表里的正则有误，已跳过：%s（%s）" % (s, e), file=sys.stderr)
            else:
                cur["patterns"].append(re.compile(re.escape(s)))
    return cats


def find_hits(patterns, text):
    """多条正则的命中，按位置去重叠。"""
    hits = []
    for pat in patterns:
        for m in pat.finditer(text):
            if m.end() > m.start():
                hits.append((m.start(), m.end(), m.group(0)))
    hits.sort()
    out, last_end = [], -1
    for s, e, w in hits:
        if s >= last_end:
            out.append((s, e, w))
            last_end = e
    return out


def ending_type(paras):
    if not paras:
        return ""
    last = paras[-1]
    if has_quote(last):
        return "台词"
    if re.search(r"(?:……|——)[」』”]?$", last):
        return "半句"
    return "叙述"


def opening_type(paras):
    if not paras:
        return ""
    first = paras[0]
    if starts_with_quote(first):
        return "台词"
    return "「%s」字起" % first[:1]


def function_profile(text):
    total = han_len(text)
    if not total:
        return {}
    cnt = collections.Counter(ch for ch in text if ch in FUNCTION_WORDS)
    return {w: cnt.get(w, 0) * 1000.0 / total for w in FUNCTION_WORDS}


def style_distance(a, b):
    """功能字频率的相对差均值。0 = 一样，越大越远。只和本书自己的历史值比。"""
    diffs = []
    for w in FUNCTION_WORDS:
        x, y = a.get(w, 0.0), b.get(w, 0.0)
        if x + y < 2.0:   # 两边都很少出现的字不参与，免得噪声放大
            continue
        diffs.append((abs(x - y) / (x + y), w, x, y))
    if not diffs:
        return 0.0, []
    diffs.sort(reverse=True)
    return sum(d[0] for d in diffs) / len(diffs), diffs[:3]


def analyze(path, cfg, prev_paths, lex, pov=None, anchor=None):
    title, paras = load_text(path)
    body = "\n".join(paras)
    narr_text = strip_quotes(body)
    total = han_len(body)
    narr_total = han_len(narr_text)
    rows, details = [], []

    def add(level, item, value, note=""):
        rows.append((level, item, value, note))

    res = {"file": path, "title": title, "rows": rows, "details": details, "han": total}
    if total == 0:
        add("超限", "正文", "0 汉字", "没读到正文")
        return res

    # 字数
    if total < cfg["min_han"]:
        add("超限", "汉字数", total, "低于 %d：补一场戏，不要注水" % cfg["min_han"])
    elif total > cfg["hard_max_han"]:
        add("超限", "汉字数", total, "超过 %d：拆章" % cfg["hard_max_han"])
    elif total > cfg["max_han"]:
        add("留意", "汉字数", total, "超过 %d，断章位置再看一眼" % cfg["max_han"])
    else:
        add("通过", "汉字数", total)

    # 章节名
    ct = clean_title(title)
    tl = han_len(ct)
    if not ct:
        add("留意", "章节名", "（无）", "没找到 # 标题行")
    else:
        bad = []
        if tl < cfg["title_min"] or tl > cfg["title_max"]:
            bad.append("%d 字，约定 %d–%d" % (tl, cfg["title_min"], cfg["title_max"]))
        if re.search(r"[，,。？?！!：:、；;—…]", ct):
            bad.append("带标点")
        add("超限" if bad else "通过", "章节名", ct, "；".join(bad))

    # 对话
    dlg_chars = sum(han_len(m.group(0)) for m in QUOTE_RE.finditer(body))
    dlg_lines = sum(1 for p in paras if has_quote(p))
    line_pct = dlg_lines * 100 // max(1, len(paras))
    char_pct = dlg_chars * 100 // total
    val = "%d%%（按行，判的是这个） %d%%（按字）" % (line_pct, char_pct)
    if line_pct < cfg["dialogue_line_min"]:
        add("留意", "对话占比", val, "低于 %d%%：独处/赶路章可以低，否则看是不是作者在讲解" % cfg["dialogue_line_min"])
    elif line_pct > cfg["dialogue_line_max"]:
        add("留意", "对话占比", val, "高于 %d%%：人在哪、手上在干什么，有没有写" % cfg["dialogue_line_max"])
    else:
        add("通过", "对话占比", val)
    res.update(dialogue_line_pct=line_pct, dialogue_char_pct=char_pct)

    # 一句一段、长段
    narr_paras = [p for p in paras if not starts_with_quote(p)]
    single = [p for p in narr_paras if len(split_sentences(p)) <= 1]
    sp = len(single) * 100 // max(1, len(narr_paras))
    val = "%d%%（%d/%d 个叙述段）" % (sp, len(single), len(narr_paras))
    if sp > cfg["single_sentence_para_max"]:
        add("超限", "一句一段", val, "超过 %d%%：碎、显空。合并成有主次的正常段落，单句段留给真正的重音" % cfg["single_sentence_para_max"])
    else:
        add("通过", "一句一段", val)
    longp = [p for p in paras if han_len(p) > cfg["long_para_han"]]
    if longp:
        add("留意", "长段", "%d 段超过 %d 字" % (len(longp), cfg["long_para_han"]), "手机上是一整屏")
        for p in longp[:3]:
            details.append("长段：%s……（%d 字）" % (p[:24], han_len(p)))

    # 句长、电报体
    sents = []
    for p in paras:
        sents.extend(split_sentences(p))
    lens = [han_len(s) for s in sents if han_len(s)]
    if len(lens) >= 8:
        mean = statistics.mean(lens)
        cv = statistics.pstdev(lens) / mean if mean else 0
        run = best = 0
        for n in lens:
            run = run + 1 if n <= cfg["stutter_len"] else 0
            best = max(best, run)
        notes = []
        if cv < cfg["sentence_cv_min"]:
            notes.append("句子一般长，节奏匀速")
        if best >= cfg["stutter_run"]:
            notes.append("连续 %d 句都不超过 %d 字：电报体。分出主次，让动作带出原因，不要硬拼长句" % (best, cfg["stutter_len"]))
        add("留意" if notes else "通过", "句长", "均 %.1f 字，变异系数 %.2f，最长连续短句 %d" % (mean, cv, best), "；".join(notes))

    # 比喻
    sim = list(SIMILE_RE.finditer(body))
    spk = per_k(len(sim), total)
    over = len(sim) >= cfg["simile_min_hits"] and spk > cfg["simile_per_k"]
    add("超限" if over else "通过", "比喻标记词", "%d 处（每千字 %.1f）" % (len(sim), spk),
        "上限每千字 %.1f。删到必要的几个，不要换一个比喻词顶上" % cfg["simile_per_k"] if over else "")
    for m in sim:
        details.append("比喻候选：…%s…" % context(body, m.start(), m.end()))
    res["simile"] = len(sim)

    # 不是X是Y / 否定排比 / 三连排比
    nxy = list(NOT_X_BUT_Y.finditer(body))
    add("超限" if len(nxy) > cfg["not_x_but_y_max"] else "通过", "不是X是Y", "%d 处" % len(nxy),
        "上限 %d（含「不是A。是B。」）" % cfg["not_x_but_y_max"] if nxy else "")
    for m in nxy:
        details.append("不是X是Y：…%s…" % context(body, m.start(), m.end()))
    res["not_x_but_y"] = len(nxy)
    for name, pat, tip in (
        ("否定排比", NEGATION_PARADE, "「没有X，没有Y，只有Z」是煽情腔"),
        ("三连排比", TRIPLE_PARALLEL, "像演讲，拆掉一项或改成叙述"),
    ):
        hs = list(pat.finditer(body))
        if hs:
            add("留意", name, "%d 处" % len(hs), tip)
            for m in hs[:5]:
                details.append("%s：…%s…" % (name, context(body, m.start(), m.end(), 6)))

    # 破折号、过滤词、动作清单、段末金句、粗体
    dash = len(re.findall(r"——", narr_text))
    if dash >= cfg["dash_min_hits"] and per_k(dash, narr_total) >= cfg["dash_per_k"]:
        add("留意", "破折号", "%d 处（叙述每千字 %.1f）" % (dash, per_k(dash, narr_total)), "拟声词后的可以留")
    filt = list(FILTER_WORD.finditer(narr_text))
    if narr_total and per_k(len(filt), narr_total) > cfg["filter_per_k"] and len(filt) >= 4:
        add("留意", "过滤词", "%d 处（叙述每千字 %.1f）" % (len(filt), per_k(len(filt), narr_total)),
            "「他看到门开了」→「门开了」，直接写内容")
    conn = len(CONNECTIVE.findall(narr_text))
    if narr_total >= 400:
        ck = per_k(conn, narr_total)
        # 只给数字不判：这是下限类指标，判了就会被硬塞。低的时候去读一遍，看主角有没有自己的判断和算计。
        hint = "偏低。读一遍叙述：是不是只有动作，没有他的判断和算计" if ck < cfg["connective_per_k_min"] else ""
        add("信息", "叙述里的连接词", "%d 处（叙述每千字 %.1f）" % (conn, ck), hint)
    for p in narr_paras:
        verbs = ACTION_VERB.findall(strip_quotes(p))
        if len(verbs) >= 5 and len(re.findall(r"[，、]", p)) >= 4:
            add("留意", "动作清单", "1 段", "一串通用动作用逗号连着，像监控录像")
            details.append("动作清单：%s……" % p[:40])
            break
    golden = []
    for p in narr_paras:
        ss = split_sentences(p)
        if len(ss) >= 2 and han_len(ss[-1]) <= 15 and GOLDEN_KEY.search(ss[-1]):
            golden.append(ss[-1])
    if len(golden) > cfg["golden_line_max"]:
        add("超限", "段末金句", "%d 处" % len(golden), "每章最多 %d 处：%s" % (cfg["golden_line_max"], "／".join(golden[:4])))
    bold = re.findall(r"\*\*[^*\n]+\*\*", body)
    if bold:
        add("留意", "粗体", "%d 处" % len(bold), "正文不靠加粗来强调")

    # 词表
    for cat in lex:
        if cat["scope"] == "narr":
            text, denom = narr_text, narr_total
        elif cat["scope"] == "tail":
            text, denom = body[-180:], total
        else:
            text, denom = body, total
        hits = find_hits(cat["patterns"], text)
        n = len(hits)
        if cat["mode"] == "hard":
            lvl = "超限" if n > cat["limit"] else "通过"
            lim = "上限 %d" % cat["limit"]
        elif cat["mode"] == "density":
            lvl = "留意" if (n >= cat["min"] and per_k(n, denom) >= cat["per_k"]) else "通过"
            lim = "每千字 %.1f（≥%d 处且每千字 ≥%.1f 才报）" % (per_k(n, denom), cat["min"], cat["per_k"])
        else:
            lvl, lim = "信息", "每千字 %.1f" % per_k(n, denom)
        if n == 0 and lvl != "超限":
            continue
        words = collections.Counter(h[2] for h in hits)
        top = "、".join(("%s×%d" % (w, c)) if c > 1 else w for w, c in words.most_common(6))
        note = lim + "：" + top
        if lvl in ("超限", "留意") and cat["note"]:
            note += "。" + cat["note"]
        if lvl == "通过" and cat["mode"] == "density":
            continue   # 密度没到线的不占版面
        add(lvl, "词表·" + cat["name"], "%d 处" % n, note)
        if lvl in ("超限", "留意"):
            for s, e, w in hits[:10]:
                details.append("%s：…%s…" % (cat["name"], context(text, s, e)))

    # 段首重复
    if len(narr_paras) >= 8:
        heads = collections.Counter(p[:1] for p in narr_paras)
        ch, cnt = heads.most_common(1)[0]
        pct = cnt * 100 // len(narr_paras)
        run, best, best_end = 0, 0, 0
        prev_ch = None
        for i, p in enumerate(narr_paras):
            run = run + 1 if p[:1] == prev_ch else 1
            prev_ch = p[:1]
            if run > best:
                best, best_end = run, i
        notes = []
        if pct > cfg["para_opening_max"]:
            notes.append("换成物件、动作、别人的话起句")
        if best >= 3:
            streak = narr_paras[best_end - best + 1: best_end + 1]
            notes.append("有连续 %d 段以「%s」开头" % (best, streak[0][:1]))
            for sp in streak:
                details.append("连续同字开头：%s……" % sp[:14])
        add("留意" if notes else "通过", "段首重复", "「%s」开头 %d%%（%d/%d）" % (ch, pct, cnt, len(narr_paras)), "；".join(notes))

    # 章内长句重复
    long_sents = collections.Counter(re.sub(r"\s", "", s) for s in sents if han_len(s) >= cfg["repeat_sentence_len"])
    reps = [(s, c) for s, c in long_sents.items() if c >= 2]
    if reps:
        add("留意", "章内长句重复", "%d 句" % len(reps), "／".join(s[:16] for s, _ in reps[:3]))

    # 主角主动性
    if pov:
        subj = re.findall(re.escape(pov) + r"([^，。！？!?\n「」“”]{0,8})", narr_text)
        if len(subj) >= 6:
            perc = sum(1 for tail in subj if PERCEPTION.search(tail[:5]))
            pct = perc * 100 // len(subj)
            lvl = "留意" if pct > cfg["pov_perception_max"] else "通过"
            add(lvl, "主角在看还是在做", "%s 后接感知动词 %d%%（%d/%d）" % (pov, pct, perc, len(subj)),
                "超过 %d%%：他是摄像机。让他先动手、先开口、先做决定" % cfg["pov_perception_max"] if lvl == "留意" else "")

    # 文风距离
    prof = function_profile(body)
    res["profile"] = prof
    if anchor:
        try:
            apl = load_anchor(anchor)
            if han_len("".join(apl)) < 300:
                raise ValueError("样本不到 300 字，距离没有意义")
            dist, top = style_distance(prof, function_profile("\n".join(apl)))
            add("信息", "文风距离（对样本）", "%.3f" % dist,
                "偏得最多的字：" + "、".join("%s（本章 %.0f/样本 %.0f 每千字）" % (w, x, y) for _, w, x, y in top))
            res["style_distance"] = round(dist, 3)
        except (OSError, ValueError) as e:
            add("信息", "文风距离（对样本）", "没算", "%s：%s。在这本书的 文风.md 里补上「样本」小节" % (anchor, e))

    # 章末
    etype, otype = ending_type(paras), opening_type(paras)
    res.update(ending=etype, opening=otype)
    details.append("章末两段（人眼看：停在未完成的动作／新变量／更坏的后果／露了一半的答案？有没有总结、抒情、预告）：")
    for p in paras[-2:]:
        details.append("    " + p)

    # 跨章
    if prev_paths:
        prevs = []
        for pp in prev_paths:
            try:
                _, pl = load_text(pp)
                prevs.append((os.path.basename(pp), "\n".join(pl), pl))
            except OSError as e:
                print("读不了 %s：%s" % (pp, e), file=sys.stderr)

        def simile_sents(text):
            return [s for s in split_sentences(text.replace("\n", "。")) if SIMILE_RE.search(s)]
        mine = simile_sents(body)
        reused = []
        for name, pb, _ in prevs:
            their_g = ngrams("".join(simile_sents(pb)), 5)
            for sen in mine:
                hit = next((g for g in ngrams(sen, 5) if g in their_g), None)
                if hit:
                    reused.append("%s ← %s：%s" % (hit, name, sen[:30]))
        if reused:
            add("留意", "比喻跨章复用", "%d 处" % len(reused), "同一个比喻全书只用一次")
            details.extend("比喻复用：" + r for r in reused[:8])

        k = cfg["ending_same_run"]
        recent = prevs[-(k - 1):] if k > 1 else []
        if len(recent) == k - 1 and recent:
            if all(ending_type(pl) == etype for _, _, pl in recent):
                add("留意", "章末形态", "连续 %d 章最后一段都是%s" % (k, etype), "这里只分台词／半句／叙述三种粗形态；钩子类型以账本登记的为准")
            if all(opening_type(pl) == otype for _, _, pl in recent):
                add("留意", "开头类型", "连续 %d 章都以%s" % (k, otype), "换一种入场")

        # 和前文几乎一样的句子：连续 9 个汉字相同。人名、设定名够不到这个长度。
        my_han = "".join(HAN.findall(body))
        copied = []
        for name, pb, _ in prevs[-10:]:
            pg = ngrams(pb, 9)
            start = None
            for i in range(len(my_han) - 8):
                hit = my_han[i:i + 9] in pg
                if hit and start is None:
                    start = i
                if (not hit or i == len(my_han) - 9) and start is not None:
                    end = (i + 9) if hit else (i + 8)
                    copied.append("%s ← %s" % (my_han[start:end], name))
                    start = None
        if copied:
            add("留意", "照搬前文的句子", "%d 处" % len(copied), "模型在模仿自己前面的章。换一种写法，别只改两个字")
            details.extend("照搬前文：" + c for c in copied[:10])

        mine8 = ngrams(body, 8)
        shared = collections.Counter()
        for _, pb, _ in prevs[-10:]:
            pg = ngrams(pb, 8)
            for g in mine8:
                if g in pg:
                    shared[g] += 1
        need = 1 if len(prevs) == 1 else max(2, min(3, len(prevs)))
        common = dedup_sliding([(g, c) for g, c in shared.most_common(60) if c >= need])
        if common:
            add("信息", "跨章复现片段", "%d 组" % len(common),
                "在前文 ≥%d 章出现过：" % need + "、".join("%s（%d 章）" % (g, c) for g, c in common[:8]) + "。套话还是设定名，自己分")
    return res


def print_report(res, stamp):
    mark = {"超限": "✗", "留意": "!", "通过": "✓", "信息": "·"}
    print("== %s ==" % (res["title"] or os.path.basename(res["file"])))
    for lvl, item, value, note in res["rows"]:
        print("%s %s  %s：%s%s" % (mark[lvl], lvl, item, value, ("  ← " + note) if note else ""))
    if res["details"]:
        print("\n-- 原文位置 --")
        for d in res["details"]:
            print(d)
    fails = sum(1 for r in res["rows"] if r[0] == "超限")
    warns = sum(1 for r in res["rows"] if r[0] == "留意")
    print("\n超限 %d 项，留意 %d 项。" % (fails, warns))
    if fails:
        print("请按本书约定逐项判断，改后再检查。")
    if stamp and res.get("han"):
        print("\n自检行（脚本生成，勿手改）：")
        print("> 自检：%d 汉字｜对话 %d%%（行）｜比喻 %d｜不是X是Y %d｜章末落在%s｜超限 %d｜留意 %d" % (
            res["han"], res["dialogue_line_pct"], res["simile"], res["not_x_but_y"], res.get("ending", ""), fails, warns))


def main():
    ap = argparse.ArgumentParser(description="章节体检：出数字和原文位置，不出判断。给多个文件时输出一张每章一行的汇总表。")
    ap.add_argument("chapters", nargs="+", metavar="章节文件")
    ap.add_argument("--book", metavar="书稿目录", help="自动补上前三章、写作配置.json、文风.md 里的样本、账本里的主角名")
    ap.add_argument("--prev", nargs="*", default=None, metavar="前文", help="之前的章节文件，按顺序。第一章不用给")
    ap.add_argument("--pov", metavar="主角名", help="数他是在看还是在做")
    ap.add_argument("--anchor", metavar="文风样本", help="给整份 文风.md 即可，只取「样本」开头的小节")
    ap.add_argument("--config", metavar="JSON", help="覆盖默认阈值，键见脚本里的 DEFAULTS")
    ap.add_argument("--lexicon", metavar="词表", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "ai_phrases.txt"),
                    help="默认用脚本同目录的 ai_phrases.txt；某本书要用自己的副本时指定")
    ap.add_argument("--stamp", action="store_true", help="末尾输出自检行，可单独交付给作者")
    ap.add_argument("--json", action="store_true", help="机器可读输出")
    args = ap.parse_args()

    book_prev = None
    if args.book:
        b = args.book
        if not os.path.isdir(b):
            print("没有这个书稿目录：%s" % b, file=sys.stderr)
            sys.exit(2)
        cfg_path = os.path.join(b, "写作配置.json")
        if not args.config and os.path.exists(cfg_path):
            args.config = cfg_path
        style = os.path.join(b, "文风.md")
        if not args.anchor and os.path.exists(style) and han_len("".join(load_anchor(style))) >= 300 \
                and any(re.match(r"^#+\s*样本", l) for l in open(style, encoding="utf-8")):
            args.anchor = style
        led = os.path.join(b, "账本.json")
        if not args.pov and os.path.exists(led):
            try:
                with open(led, encoding="utf-8") as f:
                    args.pov = (json.load(f).get("主角") or None)
            except (OSError, ValueError):
                pass
        if os.path.exists(os.path.join(b, "词表.txt")) and args.lexicon.endswith("ai_phrases.txt"):
            args.lexicon = os.path.join(b, "词表.txt")
        text_dir = os.path.join(b, "正文")
        if os.path.isdir(text_dir):
            book_prev = []
            for name in sorted(os.listdir(text_dir)):
                m = re.search(r"\d+", name)
                if m and name.endswith((".md", ".txt")):
                    book_prev.append((int(m.group(0)), os.path.join(text_dir, name)))
            book_prev.sort()

    def prev_for(path):
        if args.prev is not None:
            return list(args.prev)
        if not book_prev:
            return []
        m = re.search(r"\d+", os.path.basename(path))
        if not m:
            return []
        n = int(m.group(0))
        return [f for k, f in book_prev if k < n][-3:]

    cfg = dict(DEFAULTS)
    if args.config:
        with open(args.config, encoding="utf-8") as f:
            user = json.load(f)
        unknown = [k for k in user if k not in DEFAULTS and not k.startswith("_")]
        if unknown:
            print("配置里有不认识的键，已忽略：%s" % "、".join(unknown), file=sys.stderr)
        cfg.update({k: v for k, v in user.items() if k in DEFAULTS})

    lex = load_lexicon(args.lexicon)
    failed = False

    if len(args.chapters) == 1:
        res = analyze(args.chapters[0], cfg, prev_for(args.chapters[0]), lex, args.pov, args.anchor)
        failed = any(r[0] == "超限" for r in res["rows"])
        if args.json:
            res.pop("profile", None)
            print(json.dumps(res, ensure_ascii=False, indent=2))
        else:
            print_report(res, args.stamp)
    else:
        # 多章汇总：每章以它前面的章为 prev，看指标怎么随章数走
        out, first_prof = [], None
        for i, ch in enumerate(args.chapters):
            res = analyze(ch, cfg, list(args.prev or []) + args.chapters[:i], lex, args.pov, args.anchor)
            if first_prof is None:
                first_prof = res.get("profile", {})
            drift = style_distance(res.get("profile", {}), first_prof)[0] if i else 0.0
            fails = [r[1] for r in res["rows"] if r[0] == "超限"]
            warns = [r[1] for r in res["rows"] if r[0] == "留意"]
            failed = failed or bool(fails)
            out.append({"file": os.path.basename(ch), "han": res.get("han", 0),
                        "dialogue": res.get("dialogue_line_pct", 0), "simile": res.get("simile", 0),
                        "not_x_but_y": res.get("not_x_but_y", 0), "ending": res.get("ending", ""),
                        "drift_from_first": round(drift, 3), "fails": fails, "warns": warns})
        if args.json:
            print(json.dumps(out, ensure_ascii=False, indent=2))
        else:
            print("章节｜汉字｜对话%（行）｜比喻｜不是X是Y｜章末落在｜离首章文风距离｜超限｜留意")
            for o in out:
                print("%s｜%d｜%d｜%d｜%d｜%s｜%.3f｜%s｜%s" % (
                    o["file"], o["han"], o["dialogue"], o["simile"], o["not_x_but_y"], o["ending"],
                    o["drift_from_first"], "、".join(o["fails"]) or "-", "、".join(o["warns"]) or "-"))
            print("\n文风距离只和本书自己比：一路变大就是在漂。单章细节请单独跑那一章。")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
