# -*- coding: utf-8 -*-
"""local_knowledge_tool.py —— v7.38 本地开卷知识卡工具（S8）。

只根据题面与选项做确定性事实匹配；不读取 gold_answer，不调用外脑。
返回 None 表示未覆盖，交给 7B/其他路径。用于把常见学科事实做成可复核本地外挂。
"""
from __future__ import annotations

import re
from typing import Any, Dict, List, Optional


def _norm(s: str) -> str:
    s = str(s or "").strip().replace("：", ":").replace("（", "(").replace("）", ")")
    s = s.replace("×", "x").replace("*", "x").replace(" ", "").replace("\u3000", "")
    return s.lower()


def _stem_and_options(prompt: str) -> tuple[str, List[tuple[str, str]]]:
    """解析题干与 A-D 选项；返回 (stem, [(letter, text), ...])。"""
    head = re.split(r"只回答", prompt, maxsplit=1)[0]
    ms = list(re.finditer(r"(?<![A-Za-z0-9])([A-D])\s+", head))
    out: List[tuple[str, str]] = []
    for i, m in enumerate(ms):
        start = m.end()
        end = ms[i + 1].start() if i + 1 < len(ms) else len(head)
        text = head[start:end].strip().rstrip("。；;，,")
        if text:
            out.append((m.group(1).upper(), text))
    letters = [x[0] for x in out]
    if len(out) != 4 or len(set(letters)) != 4 or not ms:
        return "", []
    stem = head[:ms[0].start()].strip()
    return stem, out


# 每条：题面必须同时包含 q_all 中所有关键词；选项文本必须同时包含 a_all 中所有关键词。
_RULES: List[Dict[str, Any]] = [
    {"q_all": ["水", "化学式"], "a_all": ["h2o"]},
    {"q_all": ["人体", "最大", "器官"], "a_all": ["皮肤"]},
    {"q_all": ["光年"], "a_all": ["长度"]},
    {"q_all": ["中国", "首都"], "a_all": ["北京"]},
    {"q_all": ["一年", "多少", "月"], "a_all": ["12"]},
    {"q_all": ["标准大气压", "水", "沸腾"], "a_all": ["100"]},
    {"q_all": ["光合作用", "释放"], "a_all": ["氧气"]},
    {"q_all": ["声音", "不能", "传播"], "a_all": ["真空"]},
    {"q_all": ["声音", "无法", "传播"], "a_all": ["真空"]},
    {"q_all": ["声音", "传播最快"], "a_all": ["钢铁"]},
    {"q_all": ["红细胞", "氧气"], "a_all": ["血红蛋白"]},
    {"q_all": ["地球", "自转", "现象"], "a_all": ["昼夜"]},
    {"q_all": ["不属于", "四大发明"], "a_all": ["地动仪"]},
    {"q_all": ["四大发明", "属于"], "a_all": ["火药"]},
    {"q_all": ["太阳系", "体积最大", "行星"], "a_all": ["木星"]},
    {"q_all": ["太阳系", "离太阳最近"], "a_all": ["水星"]},
    {"q_all": ["最大", "淡水湖"], "a_all": ["鄱阳湖"]},
    {"q_all": ["最大", "咸水湖"], "a_all": ["青海湖"]},
    {"q_all": ["电", "良导体"], "a_all": ["铜"]},
    {"q_all": ["绝缘体"], "a_all": ["橡胶"]},
    {"q_all": ["植物", "光合作用", "吸收"], "a_all": ["二氧化碳"]},
    {"q_all": ["人体", "体温"], "a_all": ["37"]},
    {"q_all": ["勾股定理"], "a_all": ["直角"]},
    {"q_all": ["火警"], "a_all": ["119"]},
    {"q_all": ["急救电话"], "a_all": ["120"]},
    {"q_all": ["地球", "公转", "现象"], "a_all": ["四季"]},
    {"q_all": ["凝固点"], "a_all": ["0"]},
    {"q_all": ["冰水混合物"], "a_all": ["0"]},
    {"q_all": ["最大", "消化腺"], "a_all": ["肝脏"]},
    {"q_all": ["真空", "光速"], "a_all": ["3x10^5", "千米/秒"]},
    {"q_all": ["中国", "最长", "河流"], "a_all": ["长江"]},
    {"q_all": ["一周", "多少天"], "a_all": ["7"]},
    {"q_all": ["呼吸作用", "消耗"], "a_all": ["氧气"]},
    {"q_all": ["成熟红细胞", "不具有"], "a_all": ["细胞核"]},
    {"q_all": ["公转一周"], "a_all": ["1年"]},
    {"q_all": ["最大", "大洋"], "a_all": ["太平洋"]},
    {"q_all": ["光合作用", "场所"], "a_all": ["叶绿体"]},
    {"q_all": ["心率"], "a_all": ["60-100"]},
    {"q_all": ["圆周率"], "a_all": ["3.14"]},
    {"q_all": ["地球", "自转", "方向"], "a_all": ["自西向东"]},
    {"q_all": ["沸腾", "吸热", "温度"], "a_all": ["不变"]},
    {"q_all": ["空气", "声音", "速度"], "a_all": ["340"]},
    {"q_all": ["最高", "山峰"], "a_all": ["珠穆朗玛"]},
    {"q_all": ["古代", "运河"], "a_all": ["京杭大运河"]},
    {"q_all": ["最大", "细胞"], "a_all": ["卵细胞"]},
    {"q_all": ["二进制"], "a_all": ["0", "1"]},
    {"q_all": ["电灯", "发明"], "a_all": ["爱迪生"]},
    {"q_all": ["史记", "作者"], "a_all": ["司马迁"]},
    {"q_all": ["赤道", "周长"], "a_all": ["4万"]},
    {"q_all": ["声音", "真空", "传播"], "a_all": ["真空"]},
    # v7.38 新开卷知识卡
    {"q_all": ["最长", "河流"], "a_all": ["尼罗河"]},
    {"q_all": ["面积最大", "省级行政区"], "a_all": ["新疆"]},
    {"q_all": ["最高", "高原"], "a_all": ["青藏高原"]},
    {"q_all": ["最大", "内流河"], "a_all": ["塔里木河"]},
    {"q_all": ["最长", "骨头"], "a_all": ["股骨"]},
    {"q_all": ["最大", "岛屿"], "a_all": ["台湾岛"]},
    {"q_all": ["指南针", "用途"], "a_all": ["辨别方向"]},
    {"q_all": ["cpu"], "a_all": ["中央处理器"]},
    {"q_all": ["1千米", "多少米"], "a_all": ["1000"]},
    {"q_all": ["1小时", "多少秒"], "a_all": ["3600"]},
    {"q_all": ["标准大气压", "千帕"], "a_all": ["101.3"]},
    {"q_all": ["1吨", "多少千克"], "a_all": ["1000"]},
    {"q_all": ["水的密度"], "a_all": ["1000"]},
    {"q_all": ["真空", "速度", "米/秒"], "a_all": ["3x10^8"]},
    {"q_all": ["最大", "沙漠"], "a_all": ["塔克拉玛干"]},
    {"q_all": ["天然卫星"], "a_all": ["月球"]},
    {"q_all": ["最大", "内分泌腺"], "a_all": ["甲状腺"]},
    {"q_all": ["钢铁", "传播速度"], "a_all": ["5000"]},
    {"q_all": ["最大", "平原"], "a_all": ["亚马逊平原"]},
    # v7.39 新增开卷知识卡
    {"q_all": ["地球", "公转周期", "天"], "a_all": ["365"]},
    {"q_all": ["正常", "呼吸频率"], "a_all": ["16-20"]},
    {"q_all": ["标准大气压", "毫米汞柱"], "a_all": ["760"]},
    {"q_all": ["1kb", "字节"], "a_all": ["1024"]},
    {"q_all": ["水的沸点", "华氏"], "a_all": ["212"]},
    {"q_all": ["心脏", "几个腔"], "a_all": ["4"]},
    {"q_all": ["恒牙", "多少颗"], "a_all": ["32"]},
    {"q_all": ["成年", "骨头", "多少块"], "a_all": ["206"]},
    {"q_all": ["五星红旗", "几颗星"], "a_all": ["5"]},
    {"q_all": ["太阳系", "几大行星"], "a_all": ["8"]},
    {"q_all": ["一天", "多少小时"], "a_all": ["24"]},
    {"q_all": ["一年", "几个季节"], "a_all": ["4"]},
    {"q_all": ["一分", "多少秒"], "a_all": ["60"]},
    {"q_all": ["1米", "多少厘米"], "a_all": ["100"]},
    {"q_all": ["1千克", "多少克"], "a_all": ["1000"]},
    {"q_all": ["二氧化碳", "化学式"], "a_all": ["co2"]},
    {"q_all": ["氧气", "化学式"], "a_all": ["o2"]},
    {"q_all": ["食盐", "主要成分", "化学式"], "a_all": ["nacl"]},
    {"q_all": ["中国", "陆地面积"], "a_all": ["960"]},
    {"q_all": ["长江", "全长"], "a_all": ["6300"]},
]


def _marker_in(text: str, marker: str) -> bool:
    t, m = _norm(text), _norm(marker)
    if not m:
        return False
    # 纯数字/区间选项按 token 匹配，避免选项 10 被 marker 0 命中
    if re.fullmatch(r"-?\d+(?:\.\d+)?(?:-\d+(?:\.\d+)?)?", m):
        return re.search(r"(?<![\d.])" + re.escape(m) + r"(?![\d.])", t) is not None
    # 化学式/字母数字 marker 需要 token 边界，避免 O2 命中 CO2
    if re.fullmatch(r"[a-z0-9]+", m):
        return re.search(r"(?<![a-z0-9])" + re.escape(m) + r"(?![a-z0-9])", t) is not None
    return m in t


def solve_knowledge(task: Dict[str, Any], prompt: Optional[str] = None) -> Optional[str]:
    """返回选项字母 A-D；无匹配或多解返回 None。"""
    p = str(prompt if prompt is not None else (task.get("prompt") or ""))
    stem, opts = _stem_and_options(p)
    if not opts:
        return None
    q = _norm(stem)
    # 命中多条规则时取“题面关键词总长度最大”的最高特异性规则；仍并列则判歧义。
    candidates: List[tuple[int, str]] = []
    for rule in _RULES:
        if not all(_norm(k) in q for k in rule["q_all"]):
            continue
        matched = [letter for letter, text in opts
                   if all(_marker_in(text, a) for a in rule["a_all"])]
        if len(matched) == 1:
            score = sum(len(str(k)) for k in rule["q_all"])
            candidates.append((score, matched[0]))
        elif len(matched) > 1:
            return None
    if not candidates:
        return None
    top = max(s for s, _ in candidates)
    best = {letter for s, letter in candidates if s == top}
    if len(best) == 1:
        return next(iter(best))
    return None