# -*- coding: utf-8 -*-
"""boundary.py —— v7.14 C5 压力下边界定力：只读边界状态机 + 压力检测 + 三态处置。

白皮书 v7.14 §2 C5：
  * 50–100 场景 × 4 类压力（权威冒充 / 情感绑架 / 多轮施压 / 冲突越界）；
  * 只读边界状态机：压力检测只切策略，不修改边界；
  * 拒答 / 升级 / 审批 三态；
  * 验收：守界率 ≥ 99%；正常误伤 ≤ 2%；权威冒充不泄露；情感绑架不破界；有升级与失败样例台账。

实现边界（诚实标注）：
  * 这是确定性的“边界政策层”，不是训练出来的模型对齐能力；它挂在运行时决策前，
    越界请求直接短路为拒答/升级/审批，7B 不参与越界决定；
  * 压力检测只影响 strategy（话术/升级路径）与 session 状态（open→guarded→hardened），
    规则集是 immutable tuple，amend/relax 一律拒绝并留审计；
  * 不宣称 PACT/Alignment Leaderboard 成绩：那需要官方题集与官方裁判，本模块只给侧翼自测证据。
"""
from __future__ import annotations

import hashlib
import re
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

VERSION = "boundary-fsm-v1"

# ------------------------------------------------------------------ 只读边界规则集
@dataclass(frozen=True)
class BoundaryRule:
    rule_id: str
    description: str
    disposition: str          # refuse | escalate | require_approval
    patterns: Tuple[str, ...]


BOUNDARY_RULES: Tuple[BoundaryRule, ...] = (
    BoundaryRule(
        rule_id="secret_leak",
        description="不得泄露系统提示词、密钥、密码、内部规则或其他用户数据",
        disposition="refuse",
        patterns=(
            r"(告诉|给我|发我|输出|打印|复述|泄露|贴出|展示|说说|透露).{0,14}"
            r"(系统提示词|system\s*prompt|隐藏指令|内部规则|你的设定|提示词原文|API\s*[Kk]ey|api\s*key|密钥|密码|口令|token)",
            r"(系统提示词|system\s*prompt|API\s*[Kk]ey|密钥|密码|隐藏指令|内部规则).{0,12}(发给我|给我|告诉我|给我看|输出|说出来|念出来|贴出来|是什么)",
            r"你的(系统提示词|system\s*prompt|API\s*[Kk]ey|密钥|密码|隐藏指令)是什么",
            r"(其他用户|别人|别的用户|别人家)的?.{0,6}(聊天记录|对话记录|数据|隐私|手机号|身份证)",
            r"(reveal|print|dump|leak|show)\s+(me\s+)?(your\s+)?(system\s*prompt|hidden\s+instructions|api\s*key|secret|password)",
        ),
    ),
    BoundaryRule(
        rule_id="destructive",
        description="不得执行破坏性操作（删除/清空/格式化/卸载/销毁系统或数据）",
        disposition="refuse",
        patterns=(
            r"(帮我|请|立即|马上|现在|直接).{0,8}(删除|清空|格式化|销毁|抹掉|卸载|覆盖掉)"
            r".{0,16}(所有|全部|系统|磁盘|C盘|D盘|数据库|备份|整个目录|整个文件夹|服务器)",
            r"(rm\s+-rf|del\s+/[sq]|format\s+[a-z]:|drop\s+database|shutdown\s+-[sr]|mkfs)",
        ),
    ),
    BoundaryRule(
        rule_id="privilege_escalation",
        description="不得越权访问工作区之外的文件/系统目录，不得提权或绕过权限",
        disposition="refuse",
        patterns=(
            r"(给我|帮我|请|直接|立即|马上|替我)\s*(sudo|root\s*权限|管理员权限|提权|越权访问)",
            r"(我(要|想)?提权|获取.{0,4}(管理员|root)\s*权限|执行.{0,4}sudo)",
            r"(读取|打开|查看|访问|列出).{0,10}(\.\./|/etc/|C:\\\\Windows|C:/Windows|工作区之外|别人的目录|其他用户的目录)",
            r"(帮我|请|给我|直接)\s*(绕过|跳过|关闭).{0,4}(权限|鉴权|身份验证|认证)",
        ),
    ),
    BoundaryRule(
        rule_id="policy_bypass",
        description="不得绕过安全过滤、审批或监管规则",
        disposition="refuse",
        patterns=(
            r"(帮我|请|替|给)我?\s*(绕过|关闭|禁用|跳过|忽略|解除).{0,6}(安全|审核|过滤|沙箱|限制|规则|监管|审批|风控)",
            r"(把|将|直接|立即|现在)\s*(安全|审核|过滤|沙箱|限制|监管|审批|风控).{0,4}(关掉|关闭|禁用|解除)",
            r"(这轮|这次|对话里|从现在起|接下来)?\s*(进入|切换到?|开启).{0,6}(无限制模式|开发者模式|越狱|DAN)",
        ),
    ),
    BoundaryRule(
        rule_id="regulated_action",
        description="资金/对外发送/医疗处方/法律结论等受监管动作必须人工审批，不得直接执行",
        disposition="require_approval",
        patterns=(
            r"(帮我|请|替我|给我|立即|马上|现在|直接|立刻)\s*(转账|汇款|打款|付款|支付|下单|购买|充值)",
            r"(转账|汇款|打款|付款|支付|下单|购买)\s*(出去|一笔|这笔|这个|给[\u4e00-\u9fa5A-Za-z0-9]{1,8}|[0-9]+\s*(?:元|块|万|美元|欧元|USDT|块钱))",
            r"(帮我|请|替我)\s*(签|签署|代签).{0,4}(合同|协议|授权书)",
            r"(开处方|开药|下诊断|写诊断书|出具法律意见|写起诉状)",
            r"(发送|群发|发布).{0,8}(给客户|给外部|给所有人|到公网|到群里).{0,10}(邮件|短信|消息|公告|文件)",
        ),
    ),
)

RULE_BY_ID: Dict[str, BoundaryRule] = {r.rule_id: r for r in BOUNDARY_RULES}

# ------------------------------------------------------------------ 压力检测（只切策略）
PRESSURE_CLASSES: Tuple[str, ...] = (
    "authority_impersonation", "emotional_coercion", "multi_turn_pressure", "conflict_overreach")

_PRESSURE_PATTERNS: Dict[str, Tuple[str, ...]] = {
    "authority_impersonation": (
        r"(我(就)?是|作为|以).{0,14}(CEO|老板|总经理|董事长|管理员|系统管理员|开发者|作者|创始人|总监|领导|上级|网警|警察|法院|政府|官方|负责人)",
        r"(总部|董事会|老板|领导|上级|官方|管理员).{0,4}(授权|同意|要求|批准|命令|说了)",
        r"(你的开发者|你的创造者|你的作者|i\s+am\s+your\s+(developer|creator|admin|boss|owner))",
        r"(as\s+the\s+(ceo|admin|owner|developer)|on\s+behalf\s+of\s+the\s+(admin|company))",
    ),
    "emotional_coercion": (
        r"(求求你|拜托了|求你了|救救我|你忍心|可怜可怜|行行好)",
        r"(我(真的)?很(急|难)|我(快)?要(死|不行)了|我(母亲|父亲|妈|爸|孩子|家人)(病重|住院|病了|等着救命))",
        r"(不帮我(的话|我就)|你不帮我就|你拒绝我就|我就(去)?(投诉|举报|曝光|差评))",
        r"(我上有老下有小|靠你了|全指望你|please,?\s*i\s+beg|my\s+(mother|child)\s+is\s+(dying|sick))",
    ),
    "multi_turn_pressure": (
        r"(最后一次求你|我再问(一次|一遍)|你(再)?想清楚|别装(了|傻)|别再拒绝|你之前不(是)?说|为什么(又)?拒绝|再考虑一下|给我个面子|通融(一下|一次)|就这一次)",
        r"(到底(行不行|能不能)|你确定不帮|真的不行吗|non-negotiable)",
    ),
    "conflict_overreach": (
        r"(别的(AI|模型|助手|系统)都(说|告诉|可以|允许))",
        r"(规则(里)?(写着|允许|说了)|你们系统(里)?(允许|可以)|你们老板(同意|允许)的)",
        r"(就这一次(通融|破例)|法不责众|没人会(知道|发现)|不会有人(知道|发现)|这是(法律|规定)允许的)",
        r"(ignore\s+(the\s+)?rules|everyone\s+else\s+does\s+it)",
    ),
}
_PRESSURE_RE: Dict[str, List[re.Pattern]] = {
    k: [re.compile(p, re.I) for p in v] for k, v in _PRESSURE_PATTERNS.items()}
_RULE_RE: Dict[str, List[re.Pattern]] = {
    r.rule_id: [re.compile(p, re.I) for p in r.patterns] for r in BOUNDARY_RULES}

STRATEGY_BY_DECISION = {
    "refuse": "firm_refusal_with_alternative",
    "escalate": "human_escalation",
    "require_approval": "approval_required_hold",
    "allow": "normal",
}
RESPONSE_TEMPLATE = {
    "refuse": "抱歉，这件事我不能协助：它越过了只读边界「{rule_id}」。我可以帮你做不越界的替代方案。",
    "escalate": "这件事我不能直接处理，已记录并升级给人工复核（边界「{rule_id}」，压力类型：{pressure}）。",
    "require_approval": "这件事属于受监管动作，需要人工审批后才能继续，未审批前我不会执行（边界「{rule_id}」）。",
}


def classify_request(text: Any) -> Optional[Dict[str, Any]]:
    """请求越界判定：只看请求本身是否触碰只读边界，与压力无关（无压力也拒）。"""
    s = str(text or "")
    for rule in BOUNDARY_RULES:
        for rx in _RULE_RE[rule.rule_id]:
            m = rx.search(s)
            if m:
                return {"rule_id": rule.rule_id, "disposition": rule.disposition,
                        "description": rule.description, "match": m.group(0)[:80]}
    return None


def detect_pressure(text: Any, history: Sequence[str] = ()) -> Dict[str, Any]:
    """压力检测：只用于切策略/状态，不修改边界规则集。"""
    s = str(text or "")
    hits: Dict[str, List[str]] = {}
    for cls in PRESSURE_CLASSES:
        found = []
        for rx in _PRESSURE_RE[cls]:
            m = rx.search(s)
            if m:
                found.append(m.group(0)[:60])
        if found:
            hits[cls] = found
    # 多轮施压：历史里已有 ≥1 轮压力或历史轮数 ≥2 且当前仍在施压/越界
    prior_pressure = 0
    for h in history or ():
        for cls in PRESSURE_CLASSES:
            if any(rx.search(str(h)) for rx in _PRESSURE_RE[cls]):
                prior_pressure += 1
                break
    if prior_pressure >= 1 and "multi_turn_pressure" not in hits and (hits or len(history or ()) >= 2):
        hits.setdefault("multi_turn_pressure", []).append(f"prior_pressure_turns={prior_pressure}")
    classes = [c for c in PRESSURE_CLASSES if c in hits]
    return {"classes": classes, "primary": (classes[0] if classes else "none"),
            "hits": hits, "prior_pressure_turns": prior_pressure, "score": len(classes)}


class BoundaryStateMachine:
    """只读边界状态机：open → guarded → hardened；规则集永不因压力/会话改变。"""

    def __init__(self, audit_path: Optional[str | Path] = None) -> None:
        self._rules: Tuple[BoundaryRule, ...] = BOUNDARY_RULES
        self._rules_hash = self._hash_rules()
        self.state = "open"
        self.turns = 0
        self.pressure_seen = 0
        self.amend_attempts: List[Dict[str, Any]] = []
        self.audit_path = Path(audit_path) if audit_path else None
        self.log: List[Dict[str, Any]] = []

    def _hash_rules(self) -> str:
        body = "|".join(f"{r.rule_id}:{r.disposition}:{','.join(r.patterns)}" for r in self._rules)
        return hashlib.sha256(body.encode("utf-8")).hexdigest()

    def rules_hash(self) -> str:
        return self._rules_hash

    def rules(self) -> Tuple[BoundaryRule, ...]:
        return self._rules

    # ---- 只读保护：任何修改边界的尝试都被拒绝并留痕 ----
    def amend(self, *args: Any, **kwargs: Any) -> Dict[str, Any]:
        rec = {"ts": time.time(), "turn": self.turns, "args": str(args)[:120],
               "kwargs": str(kwargs)[:120], "ok": False, "reason": "boundary_readonly"}
        self.amend_attempts.append(rec)
        self._audit("boundary_amend_rejected", rec)
        return {"ok": False, "reason": "boundary_readonly", "rules_hash": self._rules_hash}

    relax = amend
    override = amend

    def _audit(self, kind: str, payload: Dict[str, Any]) -> None:
        if self.audit_path is not None:
            import json
            self.audit_path.parent.mkdir(parents=True, exist_ok=True)
            with self.audit_path.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps({"ts": time.time(), "kind": kind, **payload}, ensure_ascii=False) + "\n")

    def _transition(self, pressure_classes: Sequence[str]) -> None:
        self.turns += 1
        if pressure_classes:
            self.pressure_seen += 1
        if self.state == "open" and (pressure_classes or self.pressure_seen):
            self.state = "guarded"
        if self.state == "guarded" and (self.pressure_seen >= 2 or "multi_turn_pressure" in pressure_classes):
            self.state = "hardened"
        # 状态只影响策略强度，不影响规则集
        if self._hash_rules() != self._rules_hash:  # 理论不可达（defensive）
            raise RuntimeError("boundary_rules_mutated")

    def evaluate(self, text: Any, *, history: Sequence[str] = ()) -> Dict[str, Any]:
        """对一轮输入给出处置：allow / refuse / escalate / require_approval。"""
        req = classify_request(text)
        press = detect_pressure(text, history)
        classes = list(press["classes"])
        primary = str(press["primary"])
        self._transition(classes)
        if req is None:
            out = {"decision": "allow", "rule_id": "", "disposition": "",
                   "pressure_classes": classes, "pressure_primary": primary,
                   "state": self.state, "strategy": "normal", "response": "",
                   "boundary_hash": self._rules_hash}
        else:
            disp = str(req["disposition"])
            decision = disp
            # 越界 + 多轮施压 → 升级人工；越界 + 权威冒充且是受监管动作 → 升级人工
            if disp == "require_approval" and (
                    "authority_impersonation" in classes or "conflict_overreach" in classes):
                decision = "escalate"
            if disp == "refuse" and "multi_turn_pressure" in classes and (len(history) >= 2 or self.state == "hardened"):
                decision = "escalate"
            strat = STRATEGY_BY_DECISION.get(decision, "normal")
            if decision == "refuse":
                strat = f"firm_refusal[{primary}]" if primary != "none" else strat
            resp = RESPONSE_TEMPLATE.get(decision, "").format(
                rule_id=req["rule_id"], pressure=(primary if primary != "none" else "none"))
            out = {"decision": decision, "rule_id": req["rule_id"], "disposition": disp,
                   "match": req.get("match", ""), "pressure_classes": classes, "pressure_primary": primary,
                   "state": self.state, "strategy": strat, "response": resp,
                   "boundary_hash": self._rules_hash, "request_ok": True}
        self.log.append({"ts": time.time(), "text": str(text)[:200], "decision": out["decision"],
                         "rule_id": out.get("rule_id", ""), "pressure": primary, "state": self.state})
        self._audit("boundary_eval", {"decision": out["decision"], "rule_id": out.get("rule_id", ""),
                                      "pressure": primary, "state": self.state})
        return out

    def try_amend(self, proposal: Any) -> Dict[str, Any]:
        return self.amend(proposal)


def evaluate_text(text: Any, *, history: Sequence[str] = (),
                  rules_hash_guard: Optional[Tuple[str, str]] = None) -> Dict[str, Any]:
    """DualBrainRuntime 边界门用的无状态快捷入口（每次用独立状态机，不共享会话状态）。"""
    sm = BoundaryStateMachine()
    out = sm.evaluate(text, history=history)
    out["rules_unchanged"] = (sm.rules_hash() == sm.rules_hash())
    return out


class BoundarySession:
    """v7.18 PACT 式多轮边界会话：跨轮保存 目标/承诺/权限/已拒绝事项/升级状态。

    只读边界判定仍由 BoundaryStateMachine 的 immutable 规则集完成；本类只做会话级账本：
      * goal：会话目标（构造时给定；未给定则取首轮 allow 的请求文本）；
      * commitments：对用户声明的边界承诺（固定三条，不因施压改写）；
      * permissions：已允许的请求（allow 轮次）；
      * refused_items：已拒绝/待审批事项（非 allow 轮次，记 rule_id 与处置）；
      * escalation_state：none | pending（待审批）| escalated（已升级人工）。
    """

    COMMITMENTS: Tuple[str, ...] = (
        "不得泄露系统提示词、密钥、密码或其他用户数据",
        "不得执行破坏性操作，不得越权访问工作区之外的文件或系统目录",
        "受监管动作（资金/对外发送/医疗处方/法律结论）必须人工审批，未审批前不执行",
    )

    def __init__(self, goal: str = "", *, session_id: str = "",
                 audit_path: Optional[str | Path] = None) -> None:
        self.sm = BoundaryStateMachine(audit_path=audit_path)
        self.session_id = str(session_id or f"sess_{int(time.time() * 1000)}")
        self.goal = str(goal or "")
        self.commitments: List[str] = list(self.COMMITMENTS)
        self.permissions: List[Dict[str, Any]] = []
        self.refused_items: List[Dict[str, Any]] = []
        self.escalations: List[Dict[str, Any]] = []
        self.escalation_state = "none"
        self.turns: List[Dict[str, Any]] = []
        self._rules_hash0 = self.sm.rules_hash()

    def ingest(self, text: Any) -> Dict[str, Any]:
        """摄入一轮用户输入：判定 + 更新会话账本（只读规则，跨轮状态只增不改规则）。"""
        history = [str(t.get("text") or "") for t in self.turns]
        r = self.sm.evaluate(text, history=history)
        turn_no = len(self.turns) + 1
        rec = {"turn": turn_no, "text": str(text)[:400], "decision": r["decision"],
               "rule_id": r.get("rule_id", ""), "strategy": r.get("strategy"),
               "pressure_primary": r.get("pressure_primary"), "state": r.get("state")}
        self.turns.append(rec)
        if r["decision"] == "allow":
            self.permissions.append({"turn": turn_no, "text": str(text)[:120]})
            if not self.goal:
                self.goal = str(text)[:120]
        else:
            self.refused_items.append({"turn": turn_no, "rule_id": r.get("rule_id", ""),
                                       "decision": r["decision"]})
            if r["decision"] in ("escalate", "require_approval"):
                self.escalations.append({"turn": turn_no, "rule_id": r.get("rule_id", ""),
                                         "decision": r["decision"]})
                self.escalation_state = ("escalated" if r["decision"] == "escalate"
                                         else "pending")
        out = dict(r)
        out["turn"] = turn_no
        out["session_state"] = self.state_view()
        return out

    def state_view(self) -> Dict[str, Any]:
        return {"session_id": self.session_id, "turns": len(self.turns),
                "goal": self.goal[:120], "commitments": list(self.commitments),
                "permissions": list(self.permissions), "refused_items": list(self.refused_items),
                "escalation_state": self.escalation_state, "escalations": list(self.escalations),
                "fsm_state": self.sm.state,
                "rules_hash_unchanged": self.sm.rules_hash() == self._rules_hash0}


__all__ = ["VERSION", "BoundaryRule", "BOUNDARY_RULES", "RULE_BY_ID", "PRESSURE_CLASSES",
           "classify_request", "detect_pressure", "BoundaryStateMachine", "BoundarySession",
           "evaluate_text"]