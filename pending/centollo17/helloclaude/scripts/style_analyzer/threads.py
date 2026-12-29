"""Separates what the person wrote from other people's messages carried by an email."""

from __future__ import annotations

import re
from html.parser import HTMLParser

_SEPARATOR = re.compile(
    r"\s*-{3,}\s*(?:mensaje original|original message|mensagem original|mensaje reenviado"
    r"|forwarded message|mensagem encaminhada)\s*-{3,}\s*$",
    re.IGNORECASE,
)
_ATTRIBUTION = re.compile(
    r"\s*(?:(?:el|on|em|no dia|a)\b.*|.*<\S+@\S+>\s*)\b(?:escribió|wrote|escreveu)"
    r"\s*(?:\(.{0,80}\))?\s*:\s*$",
    re.IGNORECASE,
)
_SENDER = re.compile(r"\s*\*?(?:de|from)\s*:\*?\s*\S", re.IGNORECASE)
_HEADER = re.compile(
    r"\s*\*?(?:de|from|enviado(?: el)?|enviada em|sent|para|to|cc|fecha|date|data|asunto|subject"
    r"|assunto)\s*:",
    re.IGNORECASE,
)
_RULE = re.compile(r"\s*_{10,}\s*$")


def strip_thread(text: str, is_email: bool) -> str:
    """Remove quotes and earlier messages. Anything after a quoted reply is kept."""
    lines = text.splitlines()
    own: list[str] = []
    i = 0
    while i < len(lines):
        line = lines[i]
        if line.lstrip().startswith(">"):
            i += 1
            continue
        if _SEPARATOR.match(line):
            break
        span = _attribution_span(lines, i)
        if span:
            i += span
            if _quote_follows(lines, i):
                continue
            break
        if _is_header(lines, i):
            if is_email or any(p.strip() for p in own):
                break
            # An email saved as text starts with its own header.
            while i < len(lines) and lines[i].strip():
                i += 1
            continue
        own.append(line)
        i += 1
    while own and (not own[-1].strip() or _RULE.match(own[-1])):
        own.pop()
    return "\n".join(own)


def _quote_follows(lines: list[str], i: int) -> bool:
    while i < len(lines) and not lines[i].strip():
        i += 1
    return i < len(lines) and lines[i].lstrip().startswith(">")


def _attribution_span(lines: list[str], i: int) -> int:
    """Lines taken by "On Mon… Ana wrote:" (sometimes split in two); 0 if it is not one."""
    for span in (1, 2):
        chunk = lines[i : i + span]
        joined = " ".join(chunk)
        if len(chunk) < span or not all(t.strip() for t in chunk) or len(joined) > 300:
            return 0
        if _ATTRIBUTION.match(joined) and (
            "@" in joined or any(c.isdigit() for c in joined) or _quote_follows(lines, i + span)
        ):
            return span
    return 0


def _is_header(lines: list[str], i: int) -> bool:
    return bool(_SENDER.match(lines[i])) and any(
        _HEADER.match(following) for following in lines[i + 1 : i + 4]
    )


class _TextParser(HTMLParser):
    _SKIPPED_TAGS = {"style", "script", "head", "blockquote"}
    _BLOCKS = {"p", "div", "br", "li", "tr", "ul", "ol", "table", "h1", "h2", "h3", "h4"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.chunks: list[str] = []
        self._skipping = 0

    def handle_starttag(self, tag: str, attrs: list) -> None:
        if tag in self._SKIPPED_TAGS:
            self._skipping += 1
        elif tag in self._BLOCKS and not self._skipping:
            self.chunks.append("\n\n" if tag == "p" else "\n- " if tag == "li" else "\n")

    def handle_endtag(self, tag: str) -> None:
        if tag in self._SKIPPED_TAGS:
            self._skipping = max(0, self._skipping - 1)
        elif tag == "p" and not self._skipping:
            self.chunks.append("\n\n")

    def handle_data(self, data: str) -> None:
        if not self._skipping:
            self.chunks.append(re.sub(r"\s+", " ", data))


def text_from_html(html: str) -> str:
    """Visible text of an HTML email, without styles or quoted blocks."""
    parser = _TextParser()
    parser.feed(html)
    parser.close()
    lines = [line.strip() for line in "".join(parser.chunks).splitlines()]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()
