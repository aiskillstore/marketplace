# -*- coding: utf-8 -*-
"""process_verifier.py —— v6.12 可核验过程证据（不读 gold）：逐项排除草稿 ↔ 最终选项一致性校验。

解析 7B 的“逐项排除”草稿：
    A: 保留|排除 - 理由
    ...
    最终答案：X
校验（全部只看草稿本身与题面选项文本，不碰 gold_answer）：
  format_ok     四行选项齐全、每行有 保留/排除 判定、有最终答案字母、无重复冲突
  n_retained    判为“保留”的选项数；one_retained = (n_retained == 1)
  consistent    format_ok 且 one_retained 且 唯一保留字母 == 最终答案字母
  grounding     每行理由里实词与“对应选项文本∪题干”的覆盖率均值（理由是否真的在谈这个选项）
  reason_words  有实词理由的行占比
"""
from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

_LETTERS = ("A", "B", "C", "D")
_LINE_RE = re.compile(r"^\s*(?:[-*•>]\s*)?(?:选项\s*)?(?:\()?([A-D])(?:\))?\s*[\.、:：]?\s*(保留|排除|keep|eliminate)\s*[:\-—,，。.）)]*\s*(.*)$")
_FINAL_RE = re.compile(r"(?:最终答案|最终选择|答案|Final\s*answer|Answer)\s*[:：]?\s*\(?([A-D])\)?(?![A-Za-z])", re.I)
_STOP = {"the", "and", "for", "are", "but", "not", "you", "all", "can", "has", "her", "was", "one", "our", "out",
         "his", "she", "its", "this", "that", "with", "from", "they", "them", "then", "than", "have", "into",
         "your", "about", "would", "could", "should", "which", "because", "there", "their", "what", "when",
         "where", "while", "will", "more", "most", "some", "such", "only", "also", "very", "does", "doing"}
# v7.1：中文/中英混合支持（此前 [a-z]{3,} 使中文理由 grounding 恒 0）。CJK 连续段取 2-gram，
# 两个字符都是中文虚词时丢弃；单字段只有非虚词才保留。
_CJK_RUN = re.compile(r"[\u4e00-\u9fff]+")
_CJK_STOP_CHARS = set("的了是在和就也都而与或但被把让给对从到等之其并吗呢吧啊很更最还又再只这那有个一不了着过要会能可将为于以及若则而且但")


def _tokens(text: str) -> set:
    """英文词（>=3 字母、去停用词）+ 中文 2-gram（去全虚词 bigram）。中英混合文本两者都取。"""
    s = str(text or "").lower()
    out = {w for w in re.findall(r"[a-z]{3,}", s) if w not in _STOP}
    for run in _CJK_RUN.findall(s):
        if len(run) == 1:
            if run not in _CJK_STOP_CHARS:
                out.add(run)
            continue
        for i in range(len(run) - 1):
            bg = run[i:i + 2]
            if bg[0] in _CJK_STOP_CHARS and bg[1] in _CJK_STOP_CHARS:
                continue
            if bg in ("一个", "这个", "那个", "什么", "因为", "可以", "不是", "没有", "就是", "还是", "如果", "但是", "所以", "而且", "然后", "这样", "那样"):
                continue
            out.add(bg)
    return out


def parse_draft(text: str) -> Dict[str, Any]:
    """解析逐项排除草稿，返回判定与一致性结果（不读 gold）。"""
    raw = str(text or "")
    lines: Dict[str, List[Dict[str, str]]] = {}
    for ln in raw.splitlines():
        m = _LINE_RE.match(ln.strip())
        if m:
            letter, verdict, reason = m.group(1).upper(), m.group(2).lower(), m.group(3).strip()
            verdict = "保留" if verdict in ("保留", "keep") else "排除"
            lines.setdefault(letter, []).append({"verdict": verdict, "reason": reason})
    finals = _FINAL_RE.findall(raw)
    final = finals[-1].upper() if finals else ""
    # 去重冲突：同一字母多次出现且判定不一致 → 视为格式坏
    dup_conflict = any(len({x["verdict"] for x in v}) > 1 for v in lines.values())
    picked = {k: v[-1] for k, v in lines.items() if v}
    missing = [L for L in _LETTERS if L not in picked]
    reasons_empty = [L for L in _LETTERS if L in picked and len(re.sub(r"[\s\-—_,，。.:：;；()（）\[\]\"'“”]+", "", picked[L]["reason"])) < 2]
    format_ok = bool(not missing and final and not dup_conflict and not reasons_empty)
    retained = [L for L in _LETTERS if L in picked and picked[L]["verdict"] == "保留"]
    eliminated = [L for L in _LETTERS if L in picked and picked[L]["verdict"] == "排除"]
    n_retained = len(retained)
    one_retained = n_retained == 1
    consistent = bool(format_ok and one_retained and retained[0] == final)
    return {
        "format_ok": format_ok, "final": final, "n_retained": n_retained, "one_retained": one_retained,
        "retained": retained, "eliminated": eliminated, "consistent": consistent,
        "missing": missing, "reasons_empty": reasons_empty, "dup_conflict": dup_conflict,
        "picked": picked,
    }


def score_grounding(draft: Dict[str, Any], choices: Dict[str, str], question: str) -> Dict[str, float]:
    """理由是否有题面依据：每行理由实词被“对应选项文本∪题干”覆盖的比例（不读 gold）。"""
    q_tok = _tokens(question)
    picked = draft.get("picked") or {}
    covs: List[float] = []
    word_flags: List[float] = []
    for L in _LETTERS:
        rec = picked.get(L)
        if not rec:
            continue
        rt = _tokens(rec.get("reason") or "")
        if not rt:
            covs.append(0.0)
            word_flags.append(0.0)
            continue
        ctx = _tokens(str((choices or {}).get(L) or "")) | q_tok
        covs.append(len(rt & ctx) / max(1, len(rt)))
        word_flags.append(1.0 if (rt & ctx) else 0.0)
    return {"grounding": round(sum(covs) / max(1, len(covs)), 4),
            "reason_words": round(sum(word_flags) / max(1, len(word_flags)), 4),
            "reason_len": round(sum(len((picked.get(L) or {}).get("reason") or "") for L in _LETTERS) / 4.0, 2)}


__all__ = ["parse_draft", "score_grounding"]