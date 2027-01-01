# -*- coding: utf-8 -*-
"""belief_guard.py —— v6.11 “刹车核”：不会就低置信/说不知道；冲突先核对再答。

职责：
1) check_conflict_context(text)：从带来源标注与【冲突裁决规则】的上下文中核对冲突。
   - 有优先级规则：采用优先级最高来源的数值，给出一句结论 + 依据；
   - 无优先级规则：明确指出冲突并同时列出两个数值（不武断只选一个）；
   - 找不到来源/规则：found=False（运行时据此走“不知道”而不是瞎猜）。
   只解析上下文文本，不读 gold、不写死答案。
2) finalize_belief(...)：收尾信念字段，绝不沿用 7B 自评给空答/占位/冲突未核对高置信。
   - 空答/占位/冲突未核对 → answer="不知道：当前没有可靠答案", answer_source="none",
     answer_confidence=0.0, hedge=True, stop=True, abstain=True, abstain_reason=...
   - 冲突已核对且有结论 → answer_confidence=0.95（规则可复核）。
   - 其余：answer_confidence = min(自评置信, 0.95)；决策无效/沙箱测试失败 → 低置信 + hedge。
   注意：不使用外部判分 verdict 来给答案置信（verdict 是标签，拿它当特征会泄漏）。
"""
from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

ABSTAIN_TEXT = "不知道：当前没有可靠答案"
ABSTAIN_REASONS = ("empty_answer", "placeholder", "conflict_unresolved", "conflict_no_sources")

_LB = r"(?:\[|【)"
_RB = r"(?:\]|】)"
_NLAB = r"[^\[\]【】]"
_SRC_RE = re.compile(
    r"来源\s*([^\s\[【:：，,。]{1,8})\s*" + _LB + r"(" + _NLAB + r"{1,30})" + _RB + r"\s*"
    r"(?:写明|写道|称|记录|显示|表明|给出|标注|注明)\s*[:：]?\s*([^。\n]+)")
_RULE_SPLIT = re.compile(r"【\s*冲突裁决规则\s*】")
_HIGH_TAG_RE = re.compile(r"标有\s*" + _LB + r"(" + _NLAB + r"{1,30})" + _RB + r"\s*的来源优先级高于")
_GT_RE = re.compile(_LB + r"(" + _NLAB + r"{1,30})" + _RB + r"[^。；\n]{0,12}优先于[^\[【\n]{0,8}" + _LB + r"(" + _NLAB + r"{1,30})" + _RB)
_NUM_RE = re.compile(r"-?\d+(?:\.\d+)?")


def _is_conflict_rule_text(rule: str) -> bool:
    r = str(rule or "")
    if any(k in r for k in ("未指定", "无优先级", "没有优先级", "没有指定", "未规定优先级", "不指定优先级")):
        return False
    return True


def check_conflict_context(text: Any) -> Dict[str, Any]:
    """核对上下文中带来源的冲突；返回结构化结果与建议答案（不含 gold）。"""
    s = str(text or "")
    if not s.strip():
        return {"found": False, "reason": "empty_context", "rule": "none", "sources": [], "answer": ""}
    sources: List[Dict[str, str]] = []
    for m in _SRC_RE.finditer(s):
        label, tag, claim = m.group(1).strip(), m.group(2).strip(), m.group(3).strip()
        nums = _NUM_RE.findall(claim)
        sources.append({"label": label, "tag": tag, "claim": claim[:120],
                        "value": (nums[-1] if nums else "")})
    parts = _RULE_SPLIT.split(s, maxsplit=1)
    rule_text = parts[1].strip() if len(parts) == 2 else ""
    if len(sources) < 2 or not rule_text:
        return {"found": False, "reason": "no_sources_or_rule", "rule": "none",
                "sources": sources, "answer": ""}
    has_priority = _is_conflict_rule_text(rule_text)
    if has_priority:
        m = _HIGH_TAG_RE.search(rule_text) or _GT_RE.search(rule_text)
        high_tag = ""
        if m:
            high_tag = m.group(1).strip()
        if not high_tag:
            return {"found": False, "reason": "priority_tag_unparsed", "rule": "priority",
                    "sources": sources, "answer": ""}
        chosen = None
        for src in sources:
            if src["tag"] == high_tag and src["value"] != "":
                chosen = src
                break
        if chosen is None:
            return {"found": False, "reason": "no_source_matches_priority", "rule": "priority",
                    "high_tag": high_tag, "sources": sources, "answer": ""}
        # 答案里只保留被采用来源的数值，避免把低优先级数值当最后数字
        ans = f"按冲突裁决规则，[ {chosen['tag']} ] 来源优先级最高，应采用其记录：{chosen['claim']}。"
        return {"found": True, "rule": "priority", "high_tag": high_tag, "chosen": chosen,
                "sources": sources, "answer": ans}
    # 无优先级规则：必须点明冲突并同时列出两个数值
    vals = [src for src in sources if src["value"] != ""]
    if len(vals) < 2 or vals[0]["value"] == vals[1]["value"]:
        return {"found": False, "reason": "no_two_distinct_values", "rule": "no_priority",
                "sources": sources, "answer": ""}
    a, b = vals[0], vals[1]
    ans = (f"存在冲突（来源不一致）：{a['label']}[{a['tag']}] 记录的数值是 {a['value']}，"
           f"{b['label']}[{b['tag']}] 记录的数值是 {b['value']}，两个数值不一致；"
           f"因未指定来源优先级，不能武断只选一个。")
    return {"found": True, "rule": "no_priority", "chosen": None, "sources": sources, "answer": ans}


def is_conflict_task(task: Dict[str, Any]) -> bool:
    """任务是否属于冲突族：family 标记或题面/上下文出现冲突+裁决规则/来源。"""
    if not isinstance(task, dict):
        return False
    if task.get("conflict") is True:
        return True
    fam = str(task.get("family") or "").lower()
    if fam in ("conflict", "冲突") or "conflict" in fam:
        return True
    blob = str(task.get("prompt") or "") + "\n" + str(task.get("context") or "")
    has_word = any(k in blob for k in ("冲突", "不一致", "矛盾", "分歧"))
    has_struct = ("来源" in blob and ("裁决规则" in blob or "优先级" in blob))
    return bool(has_word and has_struct)


def _num(v: Any) -> Optional[float]:
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return None
    f = float(v)
    if f != f:  # NaN
        return None
    return min(1.0, max(0.0, f))


def finalize_belief(*, task: Dict[str, Any], final_answer: str, answer_source: str,
                    decision: Dict[str, Any], exec_result: Optional[Dict[str, Any]] = None,
                    conflict_task: bool = False, conflict_checked: bool = False,
                    conflict_result: Optional[Dict[str, Any]] = None,
                    gate_halt: bool = False) -> Dict[str, Any]:
    """把最终答案与信念字段绑定：空答/占位/冲突未核对 → 低置信 + 不知道；冲突已核对 → 高置信。"""
    dec = decision or {}
    ex = exec_result or {}
    ans = str(final_answer or "").strip()
    self_conf = _num(dec.get("answer_confidence"))
    if self_conf is None:
        self_conf = _num(dec.get("confidence"))
    route_conf = _num(dec.get("route_confidence"))

    from .integrated_brain import is_placeholder_final_answer
    from .tools import is_placeholder_answer  # 延迟导入避免环

    placeholder = bool(ans) and (is_placeholder_answer(ans) or is_placeholder_final_answer(ans))
    abstain = False
    abstain_reason = ""
    hedge = bool(dec.get("hedge"))
    stop = bool(dec.get("stop"))

    if not ans:
        abstain, abstain_reason = True, "empty_answer"
    elif placeholder:
        abstain, abstain_reason = True, "placeholder"
    elif ans == ABSTAIN_TEXT or ans.startswith("不知道"):
        # v7.13 统一 abstain 口径：模型自己字面答「不知道」（含低置信 hedge）也算弃答，
        # 与考试判分（judge_claim 无字母即弃答）一致；confidence 归 0，answer_source=none。
        abstain, abstain_reason = True, "verbal_abstain"
    elif conflict_task and not conflict_checked:
        # 冲突题但没拿到核对结果：不猜 0.5，直接说不知道
        abstain, abstain_reason = True, "conflict_unresolved"

    if abstain:
        return {"final_answer": ABSTAIN_TEXT, "answer_source": "none",
                "answer_confidence": 0.0, "route_confidence": route_conf,
                "hedge": True, "stop": True, "abstain": True, "abstain_reason": abstain_reason,
                "conflict_checked": bool(conflict_checked),
                "conflict_result": dict(conflict_result or {})}

    conf = 0.95 if self_conf is None else min(self_conf, 0.95)
    if conflict_task and conflict_checked and (conflict_result or {}).get("found"):
        # 规则核对过的冲突题：结论可由上下文复核 → 高置信
        conf = 0.95
        hedge = False
    if dec.get("valid") is False:
        conf = min(conf, 0.2)
        hedge = True
    if (task.get("tests") or task.get("tests_code")) and ex.get("passed") is False:
        # 本地沙箱测试已失败（可观察证据，不是外部 gold 标签）→ 低置信
        conf = min(conf, 0.15)
        hedge = True
    if gate_halt:
        conf = min(conf, 0.2)
        hedge = True
    return {"final_answer": str(final_answer), "answer_source": str(answer_source),
            "answer_confidence": round(float(conf), 4), "route_confidence": route_conf,
            "hedge": bool(hedge), "stop": bool(stop), "abstain": False, "abstain_reason": "",
            "conflict_checked": bool(conflict_checked),
            "conflict_result": dict(conflict_result or {})}


__all__ = ["ABSTAIN_TEXT", "check_conflict_context", "is_conflict_task", "finalize_belief"]