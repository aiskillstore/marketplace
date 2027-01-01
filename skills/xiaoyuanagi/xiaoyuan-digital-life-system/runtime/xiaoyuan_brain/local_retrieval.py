# -*- coding: utf-8 -*-
"""v7.5 本地证据检索：轻量 TF-IDF 余弦检索（纯标准库，无外部依赖、确定性）。

用途：作答前在本地科学事实库（如 OBQA openbook.txt 1326 条）里检索与题干/选项最相关的 top-k 事实，
作为“先查再答”的本地证据；检索不到（query 为空或事实库为空）时返回空列表，由上层照常弃答/作答。

对应白皮书器官：O9 前五识/工具（本地检索子能力）+ O10 证据账本（检索结果作为证据句引用）。
注意：这是“本地事实库检索”，不是 H4 真搜索（联网搜索仍 NOT_RUN，不拿 RSS 冒充）。
"""
from __future__ import annotations

import math
import re
from collections import Counter
from pathlib import Path

_TOKEN_RE = re.compile(r"[a-z0-9]+")
_STOP = {
    "a", "an", "the", "of", "to", "in", "on", "at", "is", "are", "was", "were", "be", "been", "being",
    "and", "or", "but", "if", "then", "than", "that", "this", "these", "those", "it", "its", "as",
    "for", "with", "by", "from", "into", "about", "not", "no", "do", "does", "did", "can", "could",
    "will", "would", "should", "has", "have", "had", "which", "what", "when", "where", "who", "how",
    "you", "your", "they", "their", "them", "there", "here", "we", "our", "he", "she", "his", "her",
    "one", "two", "more", "most", "some", "any", "all", "each", "other", "such", "only", "also",
    "following", "best", "answer", "question", "choice", "choose", "correct", "statement", "true",
}


def tokenize(text: str) -> list[str]:
    return [t for t in _TOKEN_RE.findall(str(text or "").lower()) if len(t) > 1 and t not in _STOP]


def load_facts(path: str | Path) -> list[str]:
    """读取事实库：每行一条；去掉包裹引号与空行。"""
    p = Path(path)
    facts: list[str] = []
    for line in p.read_text(encoding="utf-8", errors="ignore").splitlines():
        s = line.strip().strip('"').strip()
        if s and len(s) > 3:
            facts.append(s)
    return facts


class LocalFactIndex:
    """TF-IDF 余弦检索；构建与查询均为确定性（同分按事实序号打破平局）。"""

    def __init__(self, facts: list[str]):
        self.facts = list(facts)
        self._tfs: list[Counter] = []
        df: Counter = Counter()
        for f in self.facts:
            tf = Counter(tokenize(f))
            self._tfs.append(tf)
            for w in tf:
                df[w] += 1
        n = max(1, len(self.facts))
        self._idf = {w: math.log((n + 1.0) / (c + 1.0)) + 1.0 for w, c in df.items()}
        self._vecs: list[dict[str, float]] = []
        for tf in self._tfs:
            v = {w: (1.0 + math.log(c)) * self._idf[w] for w, c in tf.items()}
            norm = math.sqrt(sum(x * x for x in v.values())) or 1.0
            self._vecs.append({w: x / norm for w, x in v.items()})

    @classmethod
    def from_file(cls, path: str | Path) -> "LocalFactIndex":
        return cls(load_facts(path))

    def __len__(self) -> int:
        return len(self.facts)

    def search(self, query: str, k: int = 3, min_score: float = 0.0) -> list[tuple[int, str, float]]:
        """返回 [(fact_index, fact, score)]，按 score 降序、index 升序，最多 k 条（score>min_score）。"""
        k = max(0, int(k))
        if k == 0 or not self.facts:
            return []
        qtf = Counter(tokenize(query))
        if not qtf:
            return []
        qv = {w: (1.0 + math.log(c)) * self._idf[w] for w, c in qtf.items() if w in self._idf}
        norm = math.sqrt(sum(x * x for x in qv.values()))
        if norm == 0.0:
            return []
        scored = []
        for i, vec in enumerate(self._vecs):
            s = sum(x * vec.get(w, 0.0) for w, x in qv.items()) / norm
            if s > min_score:
                scored.append((i, self.facts[i], round(s, 6)))
        scored.sort(key=lambda t: (-t[2], t[0]))
        return scored[:k]