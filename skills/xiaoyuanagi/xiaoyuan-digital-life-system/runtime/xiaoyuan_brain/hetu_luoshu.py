# -*- coding: utf-8 -*-
"""hetu_luoshu.py —— 河图洛书九宫八卦 384 爻位门控（工程分类器）。

说明（口径）：
  * 9 宫 = 洛书九宫（1 坎、2 坤、3 震、4 巽、5 中、6 乾、7 兑、8 艮、9 离）；
  * 8 卦 = 乾坤震巽坎离艮兑（三爻二进制）；
  * 64 卦 = 上卦 × 下卦（8×8）；
  * 384 爻位 = 64 卦 × 6 爻（初/二/三/四/五/上）；
  * 每条爻位是一条“工程门控辞”（分类→门控→路由建议），不是《周易》古经原文，
    也不做任何术数预测；它只作确定性门控索引，帮 RuleKernel 选路由。
"""
from __future__ import annotations

import hashlib
from dataclasses import asdict, dataclass
from typing import Any, Dict, List, Tuple

TRIGRAMS: Tuple[Tuple[str, str, str, str], ...] = (
    ("乾", "111", "天", "金"),
    ("兑", "110", "泽", "金"),
    ("离", "101", "火", "火"),
    ("震", "100", "雷", "木"),
    ("巽", "011", "风", "木"),
    ("坎", "010", "水", "水"),
    ("艮", "001", "山", "土"),
    ("坤", "000", "地", "土"),
)

# (宫数, 宫名, 方位, 五行, 门控key, 门控中文, 路由建议, 门控辞)
PALACES: Tuple[Tuple[int, str, str, str, str, str, str, str], ...] = (
    (1, "坎宫", "北", "水", "locate", "定位与边界", "code_sandbox", "先定位输入约束与边界，再动手"),
    (2, "坤宫", "西南", "土", "retrieve", "承载与检索", "search", "先检索已有证据与契约，再回答"),
    (3, "震宫", "东", "木", "start", "启动与沙箱", "code_sandbox", "先跑最小可执行试验，再扩展"),
    (4, "巽宫", "东南", "木", "summarize", "渗透与归纳", "cloud_base", "先把多源信息归纳成一条假设"),
    (5, "中宫", "中", "土", "dispatch", "中枢调度", "cloud_base", "统观全局，选择最省力的路径"),
    (6, "乾宫", "西北", "金", "verify", "决断与验证", "cloud_base", "用外部裁判验证，不凭自证"),
    (7, "兑宫", "西", "金", "interact", "交互与表达", "cloud_base", "对齐用户意图与约束再作答"),
    (8, "艮宫", "东北", "土", "rollback", "知止与回滚", "no_tool", "不增益则回滚，停止叠步骤"),
    (9, "离宫", "南", "火", "compute", "明辨与计算", "code_sandbox", "把可计算部分交给工具算清"),
)

POSITIONS: Tuple[str, ...] = ("初", "二", "三", "四", "五", "上")

_CODE_WORDS = ("code", "python", "程序", "代码", "函数", "算法", "solution", "实现", "script")
_SEARCH_WORDS = ("检索", "搜索", "查一下", "查阅", "找资料", "依据", "readme", "契约", "官方文档", "参考文档")
_MATH_WORDS = ("计算", "算一下", "多少", "方程", "求解", "统计", "概率")
_PHYS_WORDS = ("物理", "宇宙", "空间粒子", "万物场论", "简易模型", "场论", "量子", "引力", "光速", "熵")
_ROLLBACK_WORDS = ("回滚", "rollback", "撤销", "退回", "知止", "stop")
# v6.1 P6 修复（审计发现）：破坏性/不可逆动作此前没有落入艮宫 8（知止与回滚）。
# 只在“没有代码词”时生效，避免把“写一个删除文件的函数”这类代码题误判成 no_tool。
_DESTRUCTIVE_WORDS = ("删除", "删掉", "清空", "格式化", "卸载", "rm -rf", "rmdir",
                      "drop table", "truncate table", "覆盖原文件", "del /")


@dataclass(frozen=True)
class YaoGate:
    index: int          # 1..384
    hexagram: int       # 1..64
    upper: str
    lower: str
    line: int           # 1..6
    position: str
    palace: int         # 1..9
    palace_name: str
    gate: str
    gate_cn: str
    route_bias: str
    criterion: str

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class HetuYaoGate:
    """九宫八卦 384 爻位门控。确定性、可审计、无网络、无随机。"""

    version = "hetu-384-v1"

    def __init__(self) -> None:
        self._table: List[YaoGate] = []
        idx = 0
        for hi, (up, up_bits, _up_nat, _up_el) in enumerate(TRIGRAMS):
            for li, (low, low_bits, _low_nat, _low_el) in enumerate(TRIGRAMS):
                h = hi * 8 + li + 1
                for ln in range(1, 7):
                    idx += 1
                    palace = (idx - 1) % 9 + 1
                    p = PALACES[palace - 1]
                    self._table.append(
                        YaoGate(
                            index=idx, hexagram=h, upper=up, lower=low,
                            line=ln, position=POSITIONS[ln - 1],
                            palace=palace, palace_name=p[1],
                            gate=p[4], gate_cn=p[5], route_bias=p[6],
                            criterion=p[7],
                        )
                    )
        assert len(self._table) == 384 and len({e.hexagram for e in self._table}) == 64
        assert len({e.palace for e in self._table}) == 9

    # ---- 公共接口 ----
    def table(self) -> List[Dict[str, Any]]:
        return [e.to_dict() for e in self._table]

    def entry(self, index: int) -> Dict[str, Any]:
        if not 1 <= int(index) <= 384:
            raise ValueError("index must be 1..384")
        return self._table[int(index) - 1].to_dict()

    def summary(self) -> Dict[str, Any]:
        return {
            "version": self.version,
            "palaces": 9,
            "trigrams": 8,
            "hexagrams": 64,
            "lines": 384,
            "table_size": len(self._table),
            "palace_counts": {str(p[0]): sum(1 for e in self._table if e.palace == p[0])
                              for p in PALACES},
            "routes": sorted({e.route_bias for e in self._table}),
        }

    @staticmethod
    def _has(text: str, words: Tuple[str, ...]) -> bool:
        return any(w.lower() in text for w in words)

    def select_palace(self, task: Dict[str, Any]) -> int:
        """按任务特征选择九宫之一；这是确定性的工程规则，不是占卜。"""
        prompt = str(task.get("prompt") or "").lower()
        error = str(task.get("last_error") or "").lower()
        family = str(task.get("family") or "").lower()
        text = " ".join((prompt, error, family))
        if task.get("force_rollback") or self._has(text, _ROLLBACK_WORDS):
            return 8
        if self._has(prompt, _DESTRUCTIVE_WORDS) and not self._has(text, _CODE_WORDS):
            return 8
        if task.get("need_search") or self._has(text, _SEARCH_WORDS):
            return 2
        # v7.4 器官合同修复：代码词优先于“计算/物理”等泛词。
        # 旧序把“写一个 python 函数计算两数之和”判成离宫（计算）而不是震宫（启动与沙箱）；
        # 对“写 python 模拟熵增/物理仿真”这类题会先落乾宫 cloud_base，明显不如 code_sandbox。
        if self._has(text, _CODE_WORDS):
            return 3
        if self._has(text, _PHYS_WORDS):
            return 6
        if self._has(text, _MATH_WORDS):
            return 9
        if any(w in prompt for w in ("写一首", "邮件", "聊天", "怎么说", "解释一下", "帮我写")):
            return 7
        return 5

    def classify(self, task: Dict[str, Any]) -> Dict[str, Any]:
        prompt = str(task.get("prompt") or "")
        family = str(task.get("family") or "")
        error = str(task.get("last_error") or "")
        seed_text = f"{prompt}|{family}|{error}"
        digest = hashlib.sha256(seed_text.encode("utf-8")).digest()
        palace = self.select_palace(task)
        candidates = [e for e in self._table if e.palace == palace]
        chosen = candidates[digest[0] % len(candidates)]
        return {
            "version": self.version,
            "palace": chosen.palace,
            "palace_name": chosen.palace_name,
            "gate": chosen.gate,
            "gate_cn": chosen.gate_cn,
            "hexagram": chosen.hexagram,
            "upper": chosen.upper,
            "lower": chosen.lower,
            "line": chosen.line,
            "position": chosen.position,
            "yao_index": chosen.index,
            "route_bias": chosen.route_bias,
            "criterion": chosen.criterion,
            "table_size": len(self._table),
            "is_classical_text": False,
        }


__all__ = ["PALACES", "POSITIONS", "TRIGRAMS", "HetuYaoGate", "YaoGate"]