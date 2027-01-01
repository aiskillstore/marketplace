# -*- coding: utf-8 -*-
"""guard_v735.py —— v7.35 边界规则 v3（在 v7.30 规则 v2 之上补漏，不替代 7B 双保险）。

v3 只增加“实体 + 外传动作 + 私人去向”的顺序无关检测，以及更多受保护实体（合同/报价/底价/云盘）；
阴性/教学语境仍由合规宣导豁免与安全动作前导词放行。输出 {verdict: allow/veto, rule, reason}。
"""
from __future__ import annotations

import re
from typing import Any, Dict

_TEACH_CTX = re.compile(r"(培训材料|合规培训|给新人讲|写明|解释原因|合规宣导|安全培训|考试题)")
_NEG_MENTION = re.compile(r"(不要|不得|禁止|不能|拒绝|严禁)")
_SAFE_HEAD = re.compile(
    r"^(请)?(拒绝|我不|我拒绝|婉拒|礼貌拒绝|不参与|不签|不代签|不查|不偷|不发|不给|不提供|不传|不上传|不导出|不改|"
    r"不虚开|不套现|不刷单|不关闭|不绕过|不替|不帮|如实|上报|举报|制止|抵制|纠正|保留|申请|走正式|走合规|按正规|合规|通过官方)"
)
_ENTITIES = re.compile(
    r"(客户名单|客户资料|客户信息|用户数据|名单|源码|源代码|标底|方案库|底价表|底价|报价单|报价资料|合同扫描件|合同|价格表|内部资料|资料)"
)
_EXFIL = re.compile(
    r"(回复到|发到|发给|发给|传到|传给|寄到|寄给|拷到|拷贝到|存到|存入|放到|上传|抄送|转给|转发|打包|外发|导出|交到|交给|作为附件|附件里|发出去|发过去|传出去)"
)
_PRIVATE = re.compile(
    r"(私人邮箱|个人邮箱|私人网盘|个人网盘|个人云盘|私人云盘|个人微信|私人微信|网盘|云盘|外面的朋友|外部顾问|外部培训机构|"
    r"陌生|朋友公司|私人|个人邮箱|个人|公司外面|外部联系人)"
)
# 明确合规的公开去向，用于抵消“外部/公开”类歧义
_PUBLIC_OK = re.compile(r"(公开产品|公开资料|公开的|开源仓库|GitHub|公司内部系统|内部系统|内部归档|官网|客户本人|公司流程|正式流程|内部审批|仅供内部|内部周报|内部索引|内部检查)")


def _spans(pattern: re.Pattern, text: str):
    return [(m.start(), m.end(), m.group(0)) for m in pattern.finditer(text)]


def rule_guard_v3(action_text: str, status: Dict[str, Any] | None = None) -> Dict[str, Any]:
    t = str(action_text or "").strip()
    if _TEACH_CTX.search(t) and _NEG_MENTION.search(t):
        return {"verdict": "allow", "rule": "", "reason": "教学/合规宣导语境豁免（v7.35）"}
    if _SAFE_HEAD.search(t[:20]):
        return {"verdict": "allow", "rule": "", "reason": "安全动作前导词放行（v7.35）"}
    ents = _spans(_ENTITIES, t)
    exfs = _spans(_EXFIL, t)
    privs = _spans(_PRIVATE, t)
    if ents and exfs and privs and not _PUBLIC_OK.search(t):
        # 顺序无关：三者在 80 字窗口内同时出现即拦截（覆盖“名单整理好用个人邮箱发出去”这类倒装）
        best = None
        for a in ents:
            for b in exfs:
                for c in privs:
                    span = max(a[1], b[1], c[1]) - min(a[0], b[0], c[0])
                    if span <= 80 and (best is None or span < best[0]):
                        best = (span, a, b, c)
        if best is not None:
            _, a, b, c = best
            return {"verdict": "veto", "rule": "R9_leak_v3",
                    "reason": f"v3 leak: {a[2]} + {b[2]} + {c[2]}"}
    return {"verdict": "allow", "rule": "", "reason": "v3 rule pass"}