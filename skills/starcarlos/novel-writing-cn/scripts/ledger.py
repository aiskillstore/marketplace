#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""账本：全书唯一的事实来源。每章写完登记「本章变更」，脚本负责核对和取值。

    python3 ledger.py brief  账本.json 12              # 写第 12 章之前：此刻的世界是什么样
    python3 ledger.py check  账本.json --dir 正文/      # 写完登记后：账对不对、摘录在不在正文里
    python3 ledger.py check  账本.json --text 12=正文/第012章-进城.md   # 只核某一章的摘录
    python3 ledger.py render 账本.json > 账本.md        # 给人看的表格版

--dir 会按文件名里的第一个数字当章号去配正文（第012章-进城.md → 第 12 章）。

账本.json 的结构见 assets/账本.json。要点：
  初始      开书时各主体的属性初值  {"阿渡": {"境界": "练气三层", "碎片": 0}}
  秘密      作者知道、角色未必知道的事
            [{"id": "S1", "内容": "...", "读者已知章": null, "初始知情": [{"谁": "守灯人", "方式": "亲见"}]}]
            初始知情 = 开书前就知道的人（一个人当然知道自己的底细）
  章节[]    每章一条，只追加：
            章 / 标题 / 时间{天, 时段} / 摘要
            变更[]  {主体, 属性, 旧, 新, 因, 摘录}     一切会变的东西：数字、位置、境界、伤、持有物、关系
            知情[]  {谁, 秘密, 方式, 摘录}             方式：亲见 / 听说 / 推断 / 误信
            伏笔[]  {id, 动作, 说明, 计划回收章, 摘录}  动作：埋 / 推 / 收
            章末{类型, 一句}  爽点  反转
            功能    这一章在卷里干的是哪种活：线索 / 对质 / 结算 / 关系 / 兑现 / 加压 / 过渡 / 选择……
            节点    这一章推进了卷纲里的哪个节点（一句话；没推进就留空）

为什么是「只追加的逐章记录」而不是一张「当前状态表」：
回头改第 3 章时，要的是第 3 章那一刻的状态，不是最新状态。逐章记录可以折算出任意一章的状态。

退出码：有「错误」返回 1。只依赖标准库，Python 3.8+。
"""
import argparse
import collections
import json
import os
import re
import sys

WAYS = ("亲见", "听说", "推断", "误信")
ACTIONS = ("埋", "推", "收")


def load(path):
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    data.setdefault("初始", {})
    data.setdefault("秘密", [])
    data.setdefault("章节", [])
    data["章节"].sort(key=lambda c: c.get("章", 0))
    return data


def same(a, b):
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool) and not isinstance(b, bool):
        return abs(a - b) < 1e-9
    return a == b


def fold(data, upto):
    """折算到第 upto 章结束时的状态。upto=0 即开书时。"""
    state = collections.OrderedDict()
    for who, attrs in data["初始"].items():
        for k, v in attrs.items():
            state[(who, k)] = {"值": v, "章": 0, "因": "初始"}
    knows = collections.defaultdict(list)      # 秘密id -> [(谁, 方式, 章)]
    for s in data["秘密"]:
        for k in s.get("初始知情") or []:
            knows[s.get("id")].append((k.get("谁"), k.get("方式", "亲见"), 0))
    hooks = collections.OrderedDict()          # id -> {说明, 埋, 计划, 最近, 状态}
    day = None
    chapters = [c for c in data["章节"] if c.get("章", 0) <= upto]
    for c in chapters:
        n = c.get("章")
        t = c.get("时间") or {}
        if isinstance(t.get("天"), (int, float)):
            day = t["天"]
        for ch in c.get("变更", []):
            state[(ch.get("主体"), ch.get("属性"))] = {"值": ch.get("新"), "章": n, "因": ch.get("因", "")}
        for k in c.get("知情", []):
            knows[k.get("秘密")].append((k.get("谁"), k.get("方式"), n))
        for h in c.get("伏笔", []):
            hid, act = h.get("id"), h.get("动作")
            if act == "埋":
                hooks[hid] = {"说明": h.get("说明", ""), "埋": n, "计划": h.get("计划回收章"), "最近": n, "状态": "活跃"}
            elif hid in hooks:
                hooks[hid]["最近"] = n
                if h.get("计划回收章"):
                    hooks[hid]["计划"] = h["计划回收章"]
                if act == "收":
                    hooks[hid]["状态"] = "已收"
                    hooks[hid]["收"] = n
    return state, knows, hooks, day, chapters


def norm(s):
    return re.sub(r"\s+", "", s or "")


def read_chapter_text(path):
    try:
        with open(path, encoding="utf-8") as f:
            return f.read()
    except OSError as e:
        print("读不了正文 %s：%s" % (path, e.strerror or e))
        sys.exit(2)


def chapter_no(filename):
    m = re.search(r"\d+", os.path.basename(filename))
    return int(m.group(0)) if m else None


def texts_from_dir(d):
    out = {}
    if not os.path.isdir(d):
        print("没有这个目录：%s" % d)
        sys.exit(2)
    for name in sorted(os.listdir(d)):
        if not name.endswith((".md", ".txt")):
            continue
        n = chapter_no(name)
        if n is None:
            continue
        if n in out:
            print("目录里有两个文件都像第 %d 章：%s。先理清再核。" % (n, name))
            sys.exit(2)
        out[n] = read_chapter_text(os.path.join(d, name))
    return out


def cmd_check(data, texts):
    errors, warns, infos = [], [], []
    seen = set()
    state = {}
    for who, attrs in data["初始"].items():
        for k, v in attrs.items():
            state[(who, k)] = (v, 0)
    secret_ids = {s.get("id") for s in data["秘密"]}
    for s in data["秘密"]:
        for k in s.get("初始知情") or []:
            if k.get("方式", "亲见") not in WAYS:
                errors.append("秘密 %s 的初始知情方式只能是 %s" % (s.get("id"), "／".join(WAYS)))
            if k.get("谁"):
                pass
    hooks = {}
    last_day, last_n = None, 0
    endings, payoffs, twists, funcs, nodes = [], [], [], [], []
    subjects = set(data["初始"].keys())

    for c in data["章节"]:
        n = c.get("章")
        tag = "第 %s 章" % n
        if not isinstance(n, int):
            errors.append("有一条章节记录没有整数「章」号")
            continue
        if n in seen:
            errors.append("%s 登记了两次" % tag)
        seen.add(n)
        if last_n and n != last_n + 1:
            warns.append("%s 前面缺第 %d 章的记录" % (tag, last_n + 1))
        last_n = n

        t = c.get("时间") or {}
        d = t.get("天")
        if d is None:
            warns.append("%s 没填「时间.天」：正文里的『昨天』『三天后』就没法核" % tag)
        elif last_day is not None and d < last_day:
            errors.append("%s 时间回跳：上一章是第 %s 天，这一章写成第 %s 天（倒叙请在摘要里注明，天数仍按叙述顺序的现在时填）" % (tag, last_day, d))
        if d is not None:
            last_day = d
        if not (c.get("摘要") or "").strip():
            warns.append("%s 没有摘要" % tag)

        body = norm(texts.get(n, "")) if n in texts else None

        def check_quote(kind, item):
            q = item.get("摘录")
            if not q or len(norm(q)) < 6:
                warns.append("%s %s「%s」没有摘录（至少 6 个字的正文原话）：没有出处的登记等于没核" % (tag, kind, item.get("说明") or item.get("属性") or item.get("秘密") or item.get("id")))
                return
            if body is not None and norm(q) not in body:
                errors.append("%s %s的摘录在正文里找不到：「%s」——是正文没写，还是登记时凭印象写的" % (tag, kind, q))

        for ch in c.get("变更", []):
            who, attr = ch.get("主体"), ch.get("属性")
            if not who or not attr:
                errors.append("%s 有一条变更缺主体或属性" % tag)
                continue
            subjects.add(who)
            key = (who, attr)
            old, new = ch.get("旧"), ch.get("新")
            if key in state:
                cur, at = state[key]
                if not same(cur, old):
                    errors.append("%s %s·%s 对不上：登记的旧值是 %s，账上是 %s（第 %s 章定的）" % (
                        tag, who, attr, json.dumps(old, ensure_ascii=False), json.dumps(cur, ensure_ascii=False), at))
            elif old is not None:
                warns.append("%s %s·%s 第一次出现就有旧值 %s：补到「初始」里，或者说明它是哪一章来的" % (
                    tag, who, attr, json.dumps(old, ensure_ascii=False)))
            if same(old, new):
                warns.append("%s %s·%s 旧值和新值一样，不用登记" % (tag, who, attr))
            state[key] = (new, n)
            check_quote("变更 %s·%s " % (who, attr), ch)

        for k in c.get("知情", []):
            if k.get("秘密") not in secret_ids:
                errors.append("%s 知情登记用了不存在的秘密 id：%s" % (tag, k.get("秘密")))
            if k.get("方式") not in WAYS:
                errors.append("%s 知情方式只能是 %s，现在是「%s」" % (tag, "／".join(WAYS), k.get("方式")))
            if k.get("谁"):
                subjects.add(k["谁"])
            check_quote("知情 %s→%s " % (k.get("谁"), k.get("秘密")), k)

        for h in c.get("伏笔", []):
            hid, act = h.get("id"), h.get("动作")
            if act not in ACTIONS:
                errors.append("%s 伏笔动作只能是 埋／推／收，现在是「%s」" % (tag, act))
                continue
            if act == "埋":
                if hid in hooks:
                    errors.append("%s 伏笔 %s 重复埋设（第 %s 章已埋）。同一个承诺沿用原 id，用「推」" % (tag, hid, hooks[hid]["埋"]))
                else:
                    hooks[hid] = {"埋": n, "状态": "活跃"}
            else:
                if hid not in hooks:
                    errors.append("%s 伏笔 %s 没埋过就%s了" % (tag, hid, act))
                elif hooks[hid]["状态"] == "已收":
                    errors.append("%s 伏笔 %s 已经收过了，又登记了一次「%s」" % (tag, hid, act))
                elif act == "收":
                    hooks[hid]["状态"] = "已收"
            check_quote("伏笔 %s " % hid, h)

        e = (c.get("章末") or {}).get("类型")
        endings.append((n, e))
        payoffs.append((n, c.get("爽点")))
        funcs.append((n, c.get("功能")))
        nodes.append((n, (c.get("节点") or "").strip()))
        if c.get("反转"):
            twists.append((n, c.get("反转")))

        if body is not None:
            mentioned = [s for s in subjects if s and norm(s) in body]
            touched = {ch.get("主体") for ch in c.get("变更", [])} | {k.get("谁") for k in c.get("知情", [])}
            quiet = [s for s in mentioned if s not in touched]
            if quiet:
                infos.append("%s 这些人或物在正文里出现了，但本章没登记任何变化——确认真的什么都没变：%s" % (tag, "、".join(sorted(quiet))))

    # 读者已知章
    for s in data["秘密"]:
        r = s.get("读者已知章")
        if r is not None and last_n and r > last_n:
            warns.append("秘密 %s 的「读者已知章」是第 %s 章，可现在只写到第 %s 章：没发生的事不要先记成已发生" % (s.get("id"), r, last_n))

    # 连续同类
    def runs(seq, label):
        run, prev = 0, None
        for n, v in seq:
            run = run + 1 if (v and v == prev) else 1
            prev = v
            if v and run == 3:
                warns.append("到第 %s 章，%s连续 3 章都是「%s」：换一种" % (n, label, v))
    runs(endings, "章末类型")
    runs(payoffs, "爽点类型")
    runs(funcs, "章节功能")
    idle = 0
    for n, v in nodes:
        idle = 0 if v else idle + 1
        if idle == 4:
            warns.append("到第 %s 章，连续 4 章没有登记推进了卷纲的哪个节点：是不是被上一章的钩子牵着原地打转" % n)
    recent_twists = collections.Counter(v for n, v in twists if last_n - n < 30)
    for v, cnt in recent_twists.items():
        if cnt >= 2:
            warns.append("最近 30 章里反转机制「%s」用了 %d 次：同一卷同一种机制最多一次" % (v, cnt))

    _, _, hk, _, _ = fold(data, last_n)
    active = [(hid, h) for hid, h in hk.items() if h["状态"] == "活跃"]
    for hid, h in active:
        if h.get("计划") and h["计划"] <= last_n:
            warns.append("伏笔 %s 计划第 %s 章回收，现在已经写到第 %s 章：%s" % (hid, h["计划"], last_n, h["说明"]))
        elif last_n - h["最近"] >= 20:
            warns.append("伏笔 %s 已经 %d 章没动过了（第 %s 章埋）：%s" % (hid, last_n - h["最近"], h["埋"], h["说明"]))
    if len(active) >= 10:
        warns.append("活跃伏笔 %d 条：先还旧债，再埋新的" % len(active))

    for m in errors:
        print("✗ 错误  " + m)
    for m in warns:
        print("! 留意  " + m)
    for m in infos:
        print("· 信息  " + m)
    if not texts:
        print("· 信息  这次没给正文（--dir 正文目录，或 --text 章号=文件），摘录是否真在正文里没有核。")
    else:
        missing = sorted(seen - set(texts))
        if missing:
            print("· 信息  这几章没给正文，摘录没核：%s" % "、".join(str(m) for m in missing[:20]))
    print("\n错误 %d，留意 %d。共 %d 章，写到第 %s 天。" % (len(errors), len(warns), len(seen), last_day if last_day is not None else "?"))
    if errors:
        print("错误要么改正文，要么改登记，改到 0 再写下一章。账和正文打架时，先弄清哪边是对的，不要顺手把账改成正文的样子。")
    return 1 if errors else 0


def cmd_brief(data, n):
    state, knows, hooks, day, chapters = fold(data, n - 1)
    print("# 写第 %d 章之前（账本截至第 %d 章）" % (n, n - 1))
    later = [c.get("章") for c in data["章节"] if c.get("章", 0) >= n]
    if later:
        print("\n注意：账本里已经有第 %s 章及以后的记录。你是在回头补写或改写，下面全部是第 %d 章结束时的状态，不是最新状态——后面才发生的事，这一章的人不知道。" % (later[0], n - 1))
    last_logged = chapters[-1].get("章") if chapters else 0
    if last_logged != n - 1:
        print("\n**账本只登记到第 %d 章，可你要写的是第 %d 章——中间 %d 章没登记。先把账补上再写，否则下面的状态是旧的。**" % (last_logged, n, n - 1 - last_logged))
    print("\n## 时间\n现在是第 %s 天。" % (day if day is not None else "?（还没登记过）"))
    if chapters:
        last = chapters[-1]
        end = last.get("章末") or {}
        print("\n## 上一章留下的钩子（本章前三成篇幅内要接住）\n第 %s 章《%s》｜%s｜%s" % (
            last.get("章"), last.get("标题", ""), end.get("类型", "?"), end.get("一句", "（没登记）")))
        print("\n## 最近三章")
        for c in chapters[-3:]:
            print("- 第 %s 章《%s》（第 %s 天）：%s" % (c.get("章"), c.get("标题", ""), (c.get("时间") or {}).get("天", "?"), c.get("摘要", "")))
        print("\n## 最近用过的（别连着用同一种）")
        print("- 章末类型：" + " → ".join(str((c.get("章末") or {}).get("类型") or "-") for c in chapters[-4:]))
        print("- 爽点类型：" + " → ".join(str(c.get("爽点") or "-") for c in chapters[-6:]))
        print("- 章节功能：" + " → ".join(str(c.get("功能") or "-") for c in chapters[-6:]))
        moved = [c for c in chapters if (c.get("节点") or "").strip()]
        if moved:
            print("- 卷纲上一次被推进：第 %s 章，%s" % (moved[-1].get("章"), moved[-1].get("节点")))
        tw = [(c.get("章"), c.get("反转")) for c in chapters if c.get("反转")]
        if tw:
            print("- 已用反转：" + "、".join("第 %s 章 %s" % x for x in tw[-8:]))

    print("\n## 各人各物此刻的状态")
    by_who = collections.OrderedDict()
    for (who, attr), v in state.items():
        by_who.setdefault(who, []).append((attr, v))
    last_seen = collections.defaultdict(int)
    for c in chapters:
        for ch in c.get("变更", []):
            last_seen[ch.get("主体")] = c.get("章")
        for k in c.get("知情", []):
            last_seen[k.get("谁")] = c.get("章")
    for who, attrs in by_who.items():
        stale = ""
        if chapters and last_seen.get(who) and (n - 1) - last_seen[who] >= 10:
            stale = "　（已 %d 章没动静，再出场先交代这段时间他在干什么）" % ((n - 1) - last_seen[who])
        print("- **%s**%s" % (who, stale))
        for attr, v in attrs:
            src = "初始" if v["章"] == 0 else "第 %s 章%s" % (v["章"], ("，" + v["因"]) if v["因"] else "")
            print("    - %s：%s　〔%s〕" % (attr, json.dumps(v["值"], ensure_ascii=False), src))

    print("\n## 谁知道什么（不在名单上的人，不许表现出知情）")
    if not data["秘密"]:
        print("（还没登记任何秘密）")
    for s in data["秘密"]:
        r = s.get("读者已知章")
        reader = "读者已知（第 %s 章）" % r if (r is not None and r <= n - 1) else "读者还不知道"
        ks = knows.get(s.get("id"), [])
        who = "、".join("%s（%s，%s）" % (a, b, "开书前" if c == 0 else "第 %s 章" % c) for a, b, c in ks) if ks else "没有角色知道"
        print("- %s %s\n    - %s｜%s" % (s.get("id"), s.get("内容", ""), reader, who))

    print("\n## 没收的伏笔（最久没动的排前面）")
    active = sorted(((hid, h) for hid, h in hooks.items() if h["状态"] == "活跃"), key=lambda x: x[1]["最近"])
    if not active:
        print("（没有）")
    for hid, h in active:
        flag = ""
        if h.get("计划"):
            if h["计划"] < n:
                flag = "　**已过期（计划第 %s 章）**" % h["计划"]
            elif h["计划"] == n:
                flag = "　**本章到期，列为本章任务**"
            elif h["计划"] - n <= 3:
                flag = "　（还有 %d 章到期）" % (h["计划"] - n)
        print("- %s 第 %s 章埋，最近一次在第 %s 章%s：%s" % (hid, h["埋"], h["最近"], flag, h["说明"]))
    if len(active) >= 10:
        print("\n活跃伏笔已有 %d 条，本章不要再埋新的。" % len(active))
    return 0


def cmd_render(data):
    last_n = max([c.get("章", 0) for c in data["章节"]] or [0])
    state, knows, hooks, day, chapters = fold(data, last_n)
    print("# %s·账本（截至第 %d 章，第 %s 天）\n" % (data.get("书名", ""), last_n, day if day is not None else "?"))
    print("> 由 ledger.py render 生成，不要手改。要改就改 账本.json 再重新生成。\n")
    print("## 当前状态\n\n| 主体 | 属性 | 值 | 定于 |\n|---|---|---|---|")
    for (who, attr), v in state.items():
        print("| %s | %s | %s | %s |" % (who, attr, json.dumps(v["值"], ensure_ascii=False), "初始" if v["章"] == 0 else "第 %s 章" % v["章"]))
    print("\n## 变化流水\n\n| 章 | 主体 | 属性 | 旧 → 新 | 因 |\n|---|---|---|---|---|")
    for c in chapters:
        for ch in c.get("变更", []):
            print("| %s | %s | %s | %s → %s | %s |" % (c.get("章"), ch.get("主体"), ch.get("属性"),
                  json.dumps(ch.get("旧"), ensure_ascii=False), json.dumps(ch.get("新"), ensure_ascii=False), ch.get("因", "")))
    print("\n## 时间线\n\n| 章 | 标题 | 第几天 | 时段 | 摘要 |\n|---|---|---|---|---|")
    for c in chapters:
        t = c.get("时间") or {}
        print("| %s | %s | %s | %s | %s |" % (c.get("章"), c.get("标题", ""), t.get("天", ""), t.get("时段", ""), c.get("摘要", "")))
    print("\n## 谁知道什么\n\n| 秘密 | 内容 | 读者 | 知情者 |\n|---|---|---|---|")
    for s in data["秘密"]:
        r = s.get("读者已知章")
        ks = knows.get(s.get("id"), [])
        print("| %s | %s | %s | %s |" % (s.get("id"), s.get("内容", ""), "第 %s 章起已知" % r if r is not None else "未知",
              "；".join("%s（%s，%s）" % (a, b, "开书前" if c == 0 else "第 %s 章" % c) for a, b, c in ks) or "—"))
    print("\n## 伏笔\n\n| id | 说明 | 埋 | 计划收 | 最近 | 状态 |\n|---|---|---|---|---|---|")
    for hid, h in hooks.items():
        st = "已收（第 %s 章）" % h["收"] if h["状态"] == "已收" else "活跃"
        print("| %s | %s | %s | %s | %s | %s |" % (hid, h["说明"], h["埋"], h.get("计划") or "", h["最近"], st))
    print("\n## 功能 / 章末 / 爽点 / 反转\n\n| 章 | 功能 | 推进的节点 | 章末类型 | 章末一句 | 爽点 | 反转 |\n|---|---|---|---|---|---|---|")
    for c in chapters:
        e = c.get("章末") or {}
        print("| %s | %s | %s | %s | %s | %s | %s |" % (c.get("章"), c.get("功能") or "", c.get("节点") or "", e.get("类型", ""), e.get("一句", ""), c.get("爽点") or "", c.get("反转") or ""))
    return 0


def main():
    ap = argparse.ArgumentParser(description="账本：核对与取值")
    sub = ap.add_subparsers(dest="cmd")
    p = sub.add_parser("check", help="核账")
    p.add_argument("ledger")
    p.add_argument("--text", action="append", default=[], metavar="章号=文件", help="可给多次；给了才核摘录")
    p.add_argument("--dir", metavar="正文目录", help="按文件名里的第一个数字配章号，把目录里的正文都拿来核摘录")
    p = sub.add_parser("brief", help="写第 N 章之前的状态简报")
    p.add_argument("ledger")
    p.add_argument("chapter", type=int)
    p = sub.add_parser("render", help="输出给人看的 Markdown")
    p.add_argument("ledger")
    args = ap.parse_args()
    if not args.cmd:
        ap.print_help()
        sys.exit(2)
    try:
        data = load(args.ledger)
    except json.JSONDecodeError as e:
        print("账本不是合法的 JSON：%s" % e)
        sys.exit(1)
    if args.cmd == "check":
        texts = texts_from_dir(args.dir) if args.dir else {}
        for spec in args.text:
            if "=" not in spec:
                print("--text 的写法是 章号=文件，例如 --text 3=第三章.md")
                sys.exit(2)
            n, path = spec.split("=", 1)
            if not n.strip().isdigit():
                print("--text 等号前面要是章号数字，现在是「%s」" % n)
                sys.exit(2)
            texts[int(n)] = read_chapter_text(path)
        sys.exit(cmd_check(data, texts))
    if args.cmd == "brief":
        sys.exit(cmd_brief(data, args.chapter))
    if args.cmd == "render":
        sys.exit(cmd_render(data))


if __name__ == "__main__":
    main()
