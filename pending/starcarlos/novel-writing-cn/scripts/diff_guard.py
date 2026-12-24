#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""改稿护栏：改完一章后，比对改前改后，防止「改文风时顺手改坏了事实」和「越改越多」。

    cp -n 第三章.md 备份/第三章.改前.md      # 动手改之前先留底
    ……改……
    python3 diff_guard.py 备份/第三章.改前.md 第三章.md

查三件事：
  1. 数字集合变没变（「三十文」变成「三十五文」、少了一个「第七号」）
  2. 否定词个数变没变（「没看见」被润成「看见」）
  3. 改动比例（只说改一处，结果动了三成，多半是整段重写了）

只是提醒，不判对错：故意改的数字，自己对一下账本就行。只依赖标准库。
"""
import collections
import difflib
import re
import sys

# 阿拉伯数字；两个字以上的中文数字（九百零八、二十）；单个中文数字只在后面跟着「硬」量词时才算，
# 免得「一下」「两声」「一会儿」这种把真正要盯的数淹掉。
NUM = re.compile(
    r"[0-9０-９]+(?:\.[0-9]+)?"
    r"|[零〇一二三四五六七八九十百千万亿两]{2,}"
    r"|[二三四五六七八九十百千万两](?=[个只条张枚块文斤里天年月日岁层章人石台号排丈尺寸成倍捆碗间户家])"
    r"|一(?=[文斤里天年月日岁层章石丈尺寸成倍捆](?![下声会阵眼口把点些]))"
)
NEG = re.compile(r"不|没|未|别|莫|无(?=[人法])|非")
HAN = re.compile(r"[一-鿿]")


def body(path):
    out = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            s = line.strip()
            if not s or s.startswith("#") or s.startswith(">") or s == "---":
                continue
            out.append(s)
    return out


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(2)
    old, new = body(sys.argv[1]), body(sys.argv[2])
    ot, nt = "\n".join(old), "\n".join(new)

    on, nn = collections.Counter(NUM.findall(ot)), collections.Counter(NUM.findall(nt))
    gone, came = on - nn, nn - on
    if gone or came:
        print("! 数字变了——逐个对账本：")
        if gone:
            print("    少了：" + "、".join("%s×%d" % kv for kv in gone.items()))
        if came:
            print("    多了：" + "、".join("%s×%d" % kv for kv in came.items()))
    else:
        print("✓ 数字集合没变")

    a, b = len(NEG.findall(ot)), len(NEG.findall(nt))
    if a != b:
        print("! 否定词从 %d 个变成 %d 个——看看有没有把意思改反" % (a, b))
    else:
        print("✓ 否定词个数没变（%d）" % a)

    sm = difflib.SequenceMatcher(None, ot, nt, autojunk=False)
    changed = sum(max(i2 - i1, j2 - j1) for tag, i1, i2, j1, j2 in sm.get_opcodes() if tag != "equal")
    ratio = changed * 100.0 / max(1, len(ot))
    oh, nh = len(HAN.findall(ot)), len(HAN.findall(nt))
    level = "✓" if ratio <= 15 else "!"
    print("%s 改动比例约 %.0f%%（%d → %d 汉字）" % (level, ratio, oh, nh))
    if ratio > 35:
        print("    超过三成半：这已经是重写了。重写会把刚清掉的套话再带回来，重跑 check_chapter.py 全量核一遍。")
    elif ratio > 15:
        print("    超过一成半：确认每处改动都对应一条具体问题，没有顺手「润色」。")

    para_changed = sum(1 for tag, *_ in difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes() if tag != "equal")
    print("· 动到的段落块：%d 处。每一处所在的那场戏，从头到尾重读一遍。" % para_changed)


if __name__ == "__main__":
    main()
