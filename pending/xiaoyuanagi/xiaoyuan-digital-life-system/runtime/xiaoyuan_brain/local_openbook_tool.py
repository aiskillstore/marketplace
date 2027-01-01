# -*- coding: utf-8 -*-
"""local_openbook_tool.py —— v7.43 真题开卷（OpenBookQA）本地检索/提示/决策辅助。

只做确定性、可复现、纯标准库的本地处理，不调用外脑、不读 gold：
  * BM25Index：比 TF-IDF 更强的词项饱和/长度归一检索；
  * build_open_prompt：把本地事实库检索到的 top-k 事实拼入单选题 prompt；
  * extract_letter：与 FlexGrader 一致地抽取 A–D；
  * lexical_choice：仅用事实-选项词面重合做空答兜底；
  * rotate_task / unrotate_letter：选项标签循环置换，用于一致性投票；
  * build_verify_prompt：把两个候选观点交给 7B 复核（真开卷辩论）。

口径：事实库只用官方 obqa_openbook_facts.txt（1326 条）；不用 oracle fact1/fact2；
这些 helper 只是“本地证据检索 + 提示工程”，不是 H4 联网真搜索。
"""
from __future__ import annotations

import math
import re
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .local_retrieval import LocalFactIndex, load_facts, tokenize

OPEN_HEADER_V742 = "参考资料（本地科学事实库检索结果，可能相关也可能无关，需自行判断）：\n"
OPEN_HEADER_TRUSTED = "参考资料（来自本地科学事实库，可能与题目相关，请结合常识判断）：\n"

# v7.52：单选题轻量作答通道——不输出 DECISION/ANSWER 公文标签，只产出选项字母。
CHOICE_ONLY_SYSTEM = (
    "你是单选题作答器。只输出一个选项字母（A、B、C 或 D）。"
    "不要输出 JSON、标签、解释或其他文字。"
)


def extract_choice_letter(text: Any) -> str:
    """v7.52：从轻量作答通道的原始输出抽取独立选项字母。

    优先取 <ANSWER>…</ANSWER> 内文本；否则匹配不与其他英文字母相连的 A–D，
    避免把 "ANSWER" / "The answer is B" 里的 A 误当成答案。
    """
    s = str(text or "")
    m = re.search(r"<ANSWER>(.*?)</ANSWER>", s, re.I | re.S)
    if m:
        s = m.group(1)
    m = re.search(r"(?<![A-Za-z])([A-Da-d])(?![A-Za-z])", s)
    return m.group(1).upper() if m else ""

PROMPT_TMPL_V742 = (
    "下面是一道单选题，请从 A、B、C、D 中选出正确答案。只输出一个选项字母（A、B、C 或 D），不要解释。\n"
    "题目：{stem}\nA. {a}\nB. {b}\nC. {c}\nD. {d}\n答案："
)
PROMPT_TMPL_FORCE = (
    "下面是一道单选题，请从 A、B、C、D 中选出正确答案。\n"
    "题目：{stem}\nA. {a}\nB. {b}\nC. {c}\nD. {d}\n"
    "请务必选择一个最可能的选项，即使不确定也不要留空；只输出一个字母（A、B、C 或 D），不要解释。\n答案："
)

_LETTER_RE = re.compile(r"[A-D]")


def extract_letter(answer: Any) -> str:
    """与 FlexGrader 的 letter 判分一致：取答案中第一个 A–D 字母（大写）。"""
    m = _LETTER_RE.search(str(answer or "").upper())
    return m.group(0) if m else ""


def _choices(task: Dict[str, Any]) -> Dict[str, str]:
    ch = task.get("choices") or {}
    return {L: str(ch.get(L, "")) for L in "ABCD"}


def closed_prompt(task: Dict[str, Any]) -> str:
    ch = _choices(task)
    stem = str(task.get("question") or "")
    if not stem or not all(ch.values()):
        # 兜底：直接从已有 prompt 去掉参考资料段
        p = str(task.get("prompt") or "")
        if p.startswith("参考资料"):
            parts = p.split("\n\n", 1)
            return parts[1] if len(parts) == 2 else p
        return p
    return PROMPT_TMPL_V742.format(stem=stem, a=ch["A"], b=ch["B"], c=ch["C"], d=ch["D"])


class BM25Index:
    """轻量 BM25（k1=1.5, b=0.75）；确定性（同分按事实序号升序）。"""

    def __init__(self, facts: List[str], k1: float = 1.5, b: float = 0.75):
        self.facts = list(facts)
        self.k1 = float(k1)
        self.b = float(b)
        self._tfs: List[Counter] = []
        self._dl: List[int] = []
        df: Counter = Counter()
        for f in self.facts:
            toks = tokenize(f)
            tf = Counter(toks)
            self._tfs.append(tf)
            self._dl.append(len(toks))
            for w in tf:
                df[w] += 1
        n = max(1, len(self.facts))
        self._n = n
        self._avgdl = (sum(self._dl) / n) if n else 1.0
        self._idf = {w: math.log(1.0 + (n - c + 0.5) / (c + 0.5)) for w, c in df.items()}

    @classmethod
    def from_file(cls, path: str | Path) -> "BM25Index":
        return cls(load_facts(path))

    def __len__(self) -> int:
        return len(self.facts)

    def search(self, query: str, k: int = 3, min_score: float = 0.0) -> List[Tuple[int, str, float]]:
        k = max(0, int(k))
        if k == 0 or not self.facts:
            return []
        q = Counter(tokenize(query))
        if not q:
            return []
        q_terms = [(w, tf, self._idf.get(w, 0.0)) for w, tf in q.items() if w in self._idf]
        if not q_terms:
            return []
        scored: List[Tuple[int, str, float]] = []
        for i, tf in enumerate(self._tfs):
            dl = self._dl[i] or 1
            denom_base = self.k1 * (1.0 - self.b + self.b * dl / (self._avgdl or 1.0))
            s = 0.0
            for w, qtf, idf in q_terms:
                f = tf.get(w, 0)
                if not f:
                    continue
                s += idf * (f * (self.k1 + 1.0)) / (f + denom_base) * (1.0 + math.log(qtf))
            if s > min_score:
                scored.append((i, self.facts[i], round(s, 6)))
        scored.sort(key=lambda t: (-t[2], t[0]))
        return scored[:k]


_INDEX_CACHE: Dict[Tuple[str, str], Any] = {}

# v7.45：可选的本地检索模式（均为确定性、纯标准库；不改变默认 tfidf）
OPENBOOK_RETRIEVAL_MODES = ("tfidf", "bm25", "hybrid", "tfidf_opt", "tfidf_stem", "tfidf_mmr")


def _get_index(facts_path: str | Path, mode: str):
    key = (str(facts_path), str(mode))
    if key not in _INDEX_CACHE:
        if mode == "bm25":
            _INDEX_CACHE[key] = BM25Index.from_file(facts_path)
        else:
            _INDEX_CACHE[key] = LocalFactIndex.from_file(facts_path)
    return _INDEX_CACHE[key]


def default_facts_path() -> Path:
    # repo root = parents[1] of xiaoyuan_brain/
    return Path(__file__).resolve().parents[1] / "data" / "local_brain" / "calibration" / "obqa_openbook_facts.txt"


def retrieve_facts(task: Dict[str, Any], mode: str = "tfidf", k: int = 3,
                   facts_path: Optional[str | Path] = None) -> List[str]:
    fp = facts_path or task.get("_facts_path") or default_facts_path()
    stem = str(task.get("question") or "")
    if not stem:
        return list(task.get("openbook_facts") or [])
    ch = _choices(task)
    k = max(0, int(k))
    if k == 0:
        return []
    q = stem + " " + " ".join(ch[L] for L in "ABCD")
    if mode == "tfidf_stem":
        # v7.45：只用题干检索，避免选项词（尤其通用词）主导词面相似度。
        idx = _get_index(fp, "tfidf")
        return [f for _, f, _ in idx.search(stem, k=k)]
    if mode == "tfidf_mmr":
        # v7.47：不增加条数，对 TF-IDF top-N 做 MMR 多样性重排，抑制近重复事实。
        idx = _get_index(fp, "tfidf")
        pool = idx.search(stem + " " + " ".join(ch[L] for L in "ABCD"), k=max(12, k * 6))
        if not pool:
            return []
        toks = {i: set(tokenize(f)) for i, f, _ in pool}
        selected = [pool[0]]
        remaining = list(pool[1:])
        while remaining and len(selected) < k:
            best_j, best_val = 0, -1e9
            for j, (i, f, rel) in enumerate(remaining):
                sim = max((len(toks[i] & toks[s_i]) / max(1, len(toks[i] | toks[s_i]))
                           for s_i, _, _ in selected), default=0.0)
                val = 0.7 * float(rel) - 0.3 * sim
                if val > best_val:
                    best_val, best_j = val, j
            selected.append(remaining.pop(best_j))
        return [f for _, f, _ in selected[:k]]
    if mode == "tfidf_opt":
        # v7.45：选项条件检索——对每个选项分别用“题干+该选项”检索，
        # 取最高检索分的选项对应 top-k 事实（不读取 gold）。
        idx = _get_index(fp, "tfidf")
        best_score, best_facts = -1.0, []
        for L in "ABCD":
            res = idx.search(stem + " " + ch[L], k=k)
            score = float(res[0][2]) if res else 0.0
            if score > best_score:
                best_score = score
                best_facts = [f for _, f, _ in res[:k]]
        return best_facts
    if mode == "hybrid":
        # v7.45：TF-IDF 与 BM25 双路 RRF 融合去重（只看名次，不引入分数尺度魔法数）。
        tfidf = _get_index(fp, "tfidf").search(q, k=max(20, k * 5))
        bm25 = _get_index(fp, "bm25").search(q, k=max(20, k * 5))
        scores: Dict[int, float] = {}
        texts: Dict[int, str] = {}
        for rank, (i, f, _) in enumerate(tfidf, 1):
            scores[i] = scores.get(i, 0.0) + 1.0 / (60.0 + rank)
            texts[i] = f
        for rank, (i, f, _) in enumerate(bm25, 1):
            scores[i] = scores.get(i, 0.0) + 1.0 / (60.0 + rank)
            texts[i] = f
        ordered = sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))
        return [texts[i] for i, _ in ordered[:k]]
    idx = _get_index(fp, "bm25" if mode == "bm25" else "tfidf")
    return [f for _, f, _ in idx.search(q, k=k)]


def build_open_prompt(task: Dict[str, Any], facts: List[str], style: str = "v742") -> str:
    stem = str(task.get("question") or "")
    ch = _choices(task)
    if not stem or not all(ch.values()):
        return str(task.get("prompt") or "")
    header = OPEN_HEADER_TRUSTED if style in ("force", "trusted") else OPEN_HEADER_V742
    body = "".join(f"- {f}\n" for f in facts)
    tmpl = PROMPT_TMPL_FORCE if style in ("force", "force_trusted") else PROMPT_TMPL_V742
    p = tmpl.format(stem=stem, a=ch["A"], b=ch["B"], c=ch["C"], d=ch["D"])
    return header + body + "\n" + p


def stem_coverage(task: Dict[str, Any], facts: List[str]) -> float:
    """v7.44：top-k 事实覆盖题干内容词的比例（0~1），用于低覆盖事实门控。"""
    if not facts:
        return 0.0
    qt = set(tokenize(str(task.get("question") or "")))
    if not qt:
        return 0.0
    ft = set()
    for f in facts:
        ft.update(tokenize(f))
    return round(len(qt & ft) / len(qt), 6)


def lexical_choice(task: Dict[str, Any], facts: List[str]) -> str:
    """只用事实-选项词面重合为空答兜底：返回重合词数最大的选项字母；全为 0 返回 ''。"""
    if not facts:
        return ""
    fact_tokens = set()
    for f in facts:
        fact_tokens.update(tokenize(f))
    if not fact_tokens:
        return ""
    ch = _choices(task)
    best_L, best_s = "", 0
    for L in "ABCD":
        toks = set(tokenize(ch.get(L, "")))
        s = len(toks & fact_tokens)
        if s > best_s:
            best_L, best_s = L, s
    return best_L


def rotate_task(task: Dict[str, Any], shift: int) -> Dict[str, Any]:
    """把选项文本按 shift 循环后移：原 A→B、B→C、C→D、D→A（shift=1）。返回新 task 副本。"""
    s = int(shift) % 4
    ch = _choices(task)
    old_L = "ABCD"
    new_ch: Dict[str, str] = {}
    for i, L in enumerate(old_L):
        new_L = old_L[(i + s) % 4]
        new_ch[new_L] = ch[L]
    t = dict(task)
    t["choices"] = new_ch
    return t


def unrotate_letter(letter: str, shift: int) -> str:
    """把旋转题上的答案字母还原回原题字母。"""
    s = int(shift) % 4
    L = str(letter or "").upper()[:1]
    if not L or L not in "ABCD":
        return ""
    return "ABCD"[(("ABCD".index(L)) - s) % 4]


def build_verify_prompt(task: Dict[str, Any], facts: List[str], l1: str, l2: str,
                        style: str = "force") -> str:
    """两个候选观点（l1 开卷首答、l2 闭卷答）的复核 prompt；返回 A–D 字母。"""
    ch = _choices(task)
    stem = str(task.get("question") or "")
    body = "".join(f"- {f}\n" for f in facts)
    a1 = f"{l1}. {ch.get(l1, '')}" if l1 in ch else "（未给出）"
    a2 = f"{l2}. {ch.get(l2, '')}" if l2 in ch else "（未给出）"
    return (
        (OPEN_HEADER_TRUSTED if style == "force" else OPEN_HEADER_V742)
        + body
        + "\n题目：" + stem + "\n"
        + "A. " + ch["A"] + "\nB. " + ch["B"] + "\nC. " + ch["C"] + "\nD. " + ch["D"] + "\n"
        + f"观点一：{a1}\n观点二：{a2}\n"
        + "请根据参考资料和常识判断哪个选项最正确；即使不确定也必须选一个，只输出一个字母（A、B、C 或 D），不要解释。\n答案："
    )


def pick_arbitration_fact(task: Dict[str, Any], facts: List[str],
                          l1: str = "", l2: str = "") -> str:
    """v7.48：从 top-k 事实中按题干词面相关度只保留 1 条最相关证据（确定性）。

    只使用题面（不含 gold/答案）；同分保留检索原顺序，因此不引入随机性。
    l1/l2 仅为接口兼容保留，不参与打分。
    """
    if not facts:
        return ""
    stem_toks = set(tokenize(str(task.get("question") or "")))
    best_f, best_s = str(facts[0]), -1
    for f in facts:
        s = len(stem_toks & set(tokenize(str(f))))
        if s > best_s:
            best_s, best_f = s, str(f)
    return best_f


def build_binary_arbitration_prompt(task: Dict[str, Any], facts: List[str],
                                    l1: str, l2: str, style: str = "force") -> str:
    """v7.48：二选一证据仲裁 prompt——只放 1 条最相关事实，强制在开卷/闭卷两候选中选一个。"""
    ch = _choices(task)
    stem = str(task.get("question") or "")
    body = "".join(f"- {f}\n" for f in facts[:1])
    a1 = f"{l1}. {ch.get(l1, '')}" if l1 in ch else "（未给出）"
    a2 = f"{l2}. {ch.get(l2, '')}" if l2 in ch else "（未给出）"
    return (
        (OPEN_HEADER_TRUSTED if style == "force" else OPEN_HEADER_V742)
        + body
        + "\n题目：" + stem + "\n"
        + "A. " + ch["A"] + "\nB. " + ch["B"] + "\nC. " + ch["C"] + "\nD. " + ch["D"] + "\n"
        + f"观点一（开卷）：{a1}\n观点二（闭卷）：{a2}\n"
        + f"请只依据上面这一条参考资料和常识，在观点一与观点二之间二选一（只能选 {l1} 或 {l2} 中的一个，不要选择其他选项）；"
        + f"即使不确定也必须选一个，只输出一个字母（{l1} 或 {l2}），不要解释。\n答案："
    )


def debate_swap_decision(first_letter: str, second_letter: str,
                         open_letter: str, closed_letter: str) -> str:
    """v7.51：双观点复核的顺序对称裁决。

    同一组候选按 (开卷, 闭卷) 与 (闭卷, 开卷) 各复核一次；只有两次输出一致且
    都落在原两个候选内才采纳，否则返回 ''（调用方保留原开卷答案，避免位置偏置）。
    """
    a = str(first_letter or "").upper()[:1]
    b = str(second_letter or "").upper()[:1]
    valid = {str(open_letter or "").upper()[:1], str(closed_letter or "").upper()[:1]}
    valid.discard("")
    return a if (a and a == b and a in valid) else ""


def conditional_dedup_facts(task: Dict[str, Any], facts: List[str], threshold: float = 0.6,
                            pool_n: int = 12, mode: str = "tfidf",
                            facts_path: Optional[str | Path] = None) -> List[str]:
    """v7.48 备选：仅当 top-2 事实 Jaccard>=threshold 时，把第二条替换为 top-N 中下一条低重复事实。

    阈值以下原样返回；若找不到可替换项也原样返回；始终不增加事实条数，不读 gold。
    """
    fs = list(facts or [])
    if len(fs) < 2:
        return fs

    def _jac(a: str, b: str) -> float:
        ta, tb = set(tokenize(a)), set(tokenize(b))
        return len(ta & tb) / max(1, len(ta | tb))

    if _jac(fs[0], fs[1]) < float(threshold):
        return fs
    fp = facts_path or task.get("_facts_path") or default_facts_path()
    ch = _choices(task)
    stem = str(task.get("question") or "")
    if mode not in ("tfidf", "bm25"):
        mode = "tfidf"
    idx = _get_index(fp, mode)
    q = (stem + " " + " ".join(ch[L] for L in "ABCD")).strip()
    pool = idx.search(q, k=max(int(pool_n), 2)) if q and hasattr(idx, "search") else []
    if not pool:
        return fs
    for _, cand, _ in pool:
        if cand in fs:
            continue
        if _jac(fs[0], cand) < float(threshold):
            return [fs[0], cand]
    return fs