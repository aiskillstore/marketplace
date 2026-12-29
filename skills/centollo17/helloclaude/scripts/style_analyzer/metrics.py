"""Aggregate style metrics.

The result only holds counts, categories and single jargon terms:
never sentences or fragments of the documents.
"""

from __future__ import annotations

import re
from collections import Counter

from . import languages

_ABBREVIATION = re.compile(r"\b(sra?|dra?|exm[oa]s?|exa|v|mrs?|ms)\.", re.IGNORECASE)
_SENTENCE_END = re.compile(r"[.!?…]+\s")
_LIST_ITEM = re.compile(r"\s*(?:[-*•]|\d+[.)])(?:\s|$)")
_EMOJI = re.compile("[\U0001F300-\U0001FAFF\u2600-\u27BF]")
_LINK_PREFIXES = ("http://", "https://", "www.")
_MAX_TERM = 64
_UNINTERESTING = set().union(
    *languages.STOPWORDS.values(), languages.FORMULAS, languages.COMMON_WORDS
)


def compute_metrics(texts: list[str]) -> dict:
    """Compute the style metrics of the whole set of documents."""
    sentences: list[int] = []
    paragraphs: list[int] = []
    total_words = blocks = lists = with_headings = with_tables = exclamations = emojis = 0
    by_language: Counter[str] = Counter()
    formal: Counter[str] = Counter()
    informal: Counter[str] = Counter()
    greetings = {category: 0 for category in languages.GREETINGS}
    sign_offs = {category: 0 for category in languages.SIGN_OFFS}
    frequency: Counter[str] = Counter()
    in_documents: Counter[str] = Counter()

    for text, language in zip(texts, languages.detect_languages(texts)):
        lines = text.splitlines()
        clean = "\n".join(lines)
        by_language[language] += 1
        tokens = languages.words(clean)
        total_words += len(tokens)

        for block in _paragraphs(lines):
            if not languages.words(block):
                continue
            blocks += 1
            lists += bool(_LIST_ITEM.match(block))

        filled = [languages.normalize(l).strip() for l in lines if l.strip()]
        greeting = _greeting_category(filled[0]) if filled else None
        if greeting:
            greetings[greeting] += 1
        sign_off, from_the_end = _sign_off_category(filled)
        if sign_off:
            sign_offs[sign_off] += 1
        body = _without_signature(lines, from_the_end)

        # Averages describe the prose: no greetings, signatures, lists or headings.
        for block in _prose(body, has_greeting=greeting is not None):
            paragraphs.append(len(languages.words(block)))
            for sentence in _SENTENCE_END.split(_ABBREVIATION.sub(r"\1", block)):
                in_sentence = len(languages.words(sentence))
                if in_sentence:
                    sentences.append(in_sentence)

        with_headings += any(_is_heading(body, i) for i in range(len(body)))
        with_tables += any(l.count("|") >= 2 or "\t" in l.strip() for l in lines)
        exclamations += clean.count("!")
        emojis += len(_EMOJI.findall(clean))

        if language in languages.STOPWORDS:
            normal = languages.normalize(clean)
            formal[language] += sum(t in languages.FORMAL_MARKERS[language] for t in tokens)
            informal[language] += sum(t in languages.INFORMAL_MARKERS[language] for t in tokens)
            informal[language] += sum(
                len(pattern.findall(normal))
                for pattern in languages.INFORMAL_PATTERNS.get(language, ())
            )

        # Without a list of everyday words for that language, the terms would be noise.
        if language == "other" and len(tokens) >= languages.MIN_WORDS:
            continue
        # Drop addresses and links: their pieces identify people and companies.
        candidates = [
            term
            for word in languages.words(_without_addresses(clean))
            for term in [word.split("'")[0]]
            if 4 <= len(term) <= _MAX_TERM
            and not _looks_secret(term)
            and term not in _UNINTERESTING
            and word not in _UNINTERESTING
        ]
        frequency.update(candidates)
        in_documents.update(set(candidates))

    jargon = sorted(
        (t for t in frequency if in_documents[t] >= 2 or frequency[t] >= 3),
        key=lambda t: (-frequency[t], t),
    )[:30]

    return {
        "documents": len(texts),
        "words": total_words,
        "avg_sentence": _ratio(sum(sentences), len(sentences)),
        "avg_paragraph": _ratio(sum(paragraphs), len(paragraphs)),
        "pct_list_paragraphs": _ratio(100 * lists, blocks),
        "pct_docs_with_headings": _ratio(100 * with_headings, len(texts)),
        "docs_with_tables": with_tables,
        "exclamations_per_1000": _ratio(1000 * exclamations, total_words),
        "emojis_per_1000": _ratio(1000 * emojis, total_words),
        "languages": dict(by_language),
        "formality": {
            language: _formality(formal[language], informal[language])
            for language in languages.STOPWORDS
            if language in by_language
        },
        "greetings": greetings,
        "sign_offs": sign_offs,
        "jargon": jargon,
    }


def _paragraphs(lines: list[str]) -> list[str]:
    """Blocks between blank lines; each list item is a block of its own."""
    blocks: list[list[str]] = [[]]
    for line in lines:
        if not line.strip():
            blocks.append([])
        elif _LIST_ITEM.match(line):
            blocks.append([line])
        else:
            blocks[-1].append(line)
    return ["\n".join(block) for block in blocks if block]


def _looks_secret(term: str) -> bool:
    """Identifiers (ID card, IBAN, case number) and passwords such as "tiger99"."""
    digits = sum(c.isdigit() for c in term)
    return digits >= 4 or (digits >= 2 and len(term) >= 7)


def _without_addresses(text: str) -> str:
    """Remove emails, links and oversized tokens, in linear time."""
    return " ".join(
        token
        for token in text.split()
        if len(token) <= _MAX_TERM
        and "@" not in token
        and not token.lstrip("([<{\"'«“").lower().startswith(_LINK_PREFIXES)
    )


def _ratio(numerator: float, denominator: float) -> float:
    return round(numerator / denominator, 1) if denominator else 0.0


def _formality(formal: int, informal: int) -> str:
    if formal > informal and formal >= 2 * informal:
        return "formal"
    if informal > formal and informal >= 2 * formal:
        return "friendly"
    return "mixed"


def _is_heading(lines: list[str], position: int) -> bool:
    line = lines[position].strip()
    if line.startswith("#"):
        return True
    # A short line ending in punctuation is usually a greeting or a sentence.
    return bool(
        line
        and position + 1 < len(lines)
        and not lines[position + 1].strip()
        and len(line.split()) <= 8
        and line[-1] not in ".,;:!?…"
        and not _LIST_ITEM.match(line)
        and line.count("|") < 2
        and "\t" not in line
    )


def _without_signature(lines: list[str], count: int) -> list[str]:
    """Drop the last `count` non-blank lines (the sign-off and whatever follows it)."""
    end = len(lines)
    while count and end:
        end -= 1
        count -= bool(lines[end].strip())
    return lines[:end]


def _prose(lines: list[str], has_greeting: bool) -> list[str]:
    remaining = ["" if _is_heading(lines, i) else line for i, line in enumerate(lines)]
    if has_greeting:
        first = next((i for i, line in enumerate(remaining) if line.strip()), None)
        if first is not None and len(remaining[first].split()) <= 6:
            remaining[first] = ""
    return [
        block
        for block in _paragraphs(remaining)
        if not _LIST_ITEM.match(block) and languages.words(block)
    ]


def _greeting_category(line: str) -> str | None:
    for category, formulas in languages.GREETINGS.items():
        if any(re.match(rf"\W*{re.escape(f)}\b", line) for f in formulas):
            return category
    return None


def _sign_off_category(lines: list[str]) -> tuple[str | None, int]:
    """Category, and how many non-blank lines the sign-off and signature take up."""
    # The formula usually comes before the signature: check the last short lines.
    for from_the_end, line in enumerate(reversed(lines[-4:]), start=1):
        if len(line.split()) > 6:
            continue
        for category, formulas in languages.SIGN_OFFS.items():
            for formula in formulas:
                # "best" is too common: it only counts when it is the whole line.
                pattern = r"^best\W*$" if formula == "best" else rf"\b{re.escape(formula)}\b"
                if re.search(pattern, line):
                    return category, from_the_end
    return None, 0
