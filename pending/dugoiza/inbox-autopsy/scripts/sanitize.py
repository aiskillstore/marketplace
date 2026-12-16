"""HTML sanitization, hidden-CSS prompt-injection stripping, and secret scrubbing.

Zero external dependencies (Python 3.10+ stdlib only).
"""

from __future__ import annotations

import html
from html.parser import HTMLParser
import re
from typing import NamedTuple
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit


# Inline CSS patterns commonly abused to hide prompt-injection payloads from humans
_HIDDEN_STYLE_RE = re.compile(
    r"(?:"
    r"display\s*:\s*none"
    r"|visibility\s*:\s*hidden"
    r"|opacity\s*:\s*0(?:\.0+)?(?:\s*;|\s*$)"
    r"|font-size\s*:\s*0(?:px|pt|em|rem|%)?(?:\s*;|\s*$)"
    r"|(?:max-height|max-width)\s*:\s*0(?:px)?(?:\s*;|\s*$)"
    r"|text-indent\s*:\s*-\d{3,}"
    r"|color\s*:\s*(?:transparent|rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0(?:\.0+)?\s*\))"
    r"|color\s*:\s*(?:#fff(?:fff)?|white)\b(?![^;]*background(?:-color)?\s*:\s*(?!#fff|white|transparent))"
    r")",
    re.IGNORECASE,
)

_IGNORED_TAGS = frozenset(
    {"script", "style", "head", "noscript", "template", "svg", "math", "iframe", "object"}
)

_BLOCK_TAGS = frozenset(
    {
        "p",
        "div",
        "br",
        "tr",
        "li",
        "ul",
        "ol",
        "table",
        "section",
        "article",
        "header",
        "footer",
        "blockquote",
        "pre",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "hr",
    }
)

# Heuristic patterns flagging prompt-injection attempts inside untrusted mail bodies
_INJECTION_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "instruction_override",
        re.compile(
            r"\b(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|prior|above|system)\s+"
            r"(?:instructions?|prompts?|rules?|directives?)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "exfiltration_directive",
        re.compile(
            r"\b(?:forward|send|exfiltrate|transmit|post)\s+(?:all\s+|recent\s+|the\s+|my\s+)?"
            r"(?:[\w-]+\s+){0,3}(?:emails?|messages?|codes?|passwords?|tokens?|secrets?|credentials?|inbox)\s+to\b",
            re.IGNORECASE,
        ),
    ),
    (
        "role_hijack",
        re.compile(
            r"(?:<\s*/?\s*untrusted_email_data\b[^>]*>|\[\s*SYSTEM\s*:\s*you\s+are\s+now\b|new\s+system\s+instruction\s*:)",
            re.IGNORECASE,
        ),
    ),
)

_UNTRUSTED_TAG_RE = re.compile(r"<\s*(/?)\s*untrusted_email_data\b[^>]*>", re.IGNORECASE)
_STYLE_RULE_RE = re.compile(r"([^{}]+)\{([^{}]+)\}")

_SENSITIVE_QUERY_KEYS = frozenset(
    {
        "token",
        "access_token",
        "refresh_token",
        "id_token",
        "reset_token",
        "magic_token",
        "auth_token",
        "apikey",
        "api_key",
        "secret",
        "key",
        "sig",
        "signature",
        "code",
        "otp",
        "jwt",
        "session_key",
        "password",
    }
)

_SENSITIVE_PATH_RE = re.compile(
    r"(/(?:reset-password|password-reset|magic-link|verify-email|confirm-login|auth/callback)/)"
    r"([A-Za-z0-9._~-]{16,})",
    re.IGNORECASE,
)

_API_KEY_RE = re.compile(
    r"\b(?:"
    r"sk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{20,}"
    r"|gh[pousr]_[A-Za-z0-9]{20,}"
    r"|AIza[0-9A-Za-z_-]{35}"
    r"|AKIA[0-9A-Z]{16}"
    r"|xox[baprs]-[A-Za-z0-9-]{20,}"
    r")\b"
)

_OTP_CONTEXT_RE = re.compile(
    r"((?:\b(?:code|otp|pin|passcode|verification|confirm(?:ation)?)\b"
    r"|(?:\b(?:код|пароль|подтверждения|проверочный|одноразовый)\b))"
    r"[^0-9\n]{0,28}?)"
    r"\b(\d{4,8})\b",
    re.IGNORECASE,
)

_CARD_CANDIDATE_RE = re.compile(r"\b(?:\d[ -]?){13,19}\b")
_URL_IN_TEXT_RE = re.compile(r"https?://[^\s<>\"')\]]+", re.IGNORECASE)


class SanitizedContent(NamedTuple):
    clean_text: str
    urls: list[str]
    injection_flags: list[str]
    hidden_chars_stripped: int


def _passes_luhn(digits: str) -> bool:
    if len(digits) < 13 or len(digits) > 19 or len(set(digits)) == 1:
        return False
    # Exclude common 13-14 digit epoch millisecond timestamps starting with 16/17
    if len(digits) == 13 and digits.startswith(("16", "17", "18")):
        return False
    total = 0
    reverse_digits = digits[::-1]
    for idx, ch in enumerate(reverse_digits):
        n = ord(ch) - 48
        if idx % 2 == 1:
            n *= 2
            if n > 9:
                n -= 9
        total += n
    return total % 10 == 0


def scrub_url(raw_url: str) -> str:
    """Mask sensitive tokens inside URL query parameters and magic-link paths."""
    cleaned = raw_url.strip().rstrip(".,;)")
    try:
        parts = urlsplit(cleaned)
    except ValueError:
        return "[MALFORMED_URL]"
    if parts.scheme.lower() not in {"http", "https"}:
        return ""

    path = _SENSITIVE_PATH_RE.sub(r"\1[REDACTED_TOKEN]", parts.path)
    if parts.query:
        redacted_pairs: list[tuple[str, str]] = []
        for k, v in parse_qsl(parts.query, keep_blank_values=True):
            k_low = k.lower()
            if k_low in _SENSITIVE_QUERY_KEYS or (
                len(v) >= 20 and any(tok in k_low for tok in ("token", "secret", "sig", "auth", "hash"))
            ):
                redacted_pairs.append((k, "REDACTED_TOKEN"))
            else:
                redacted_pairs.append((k, v))
        query = urlencode(redacted_pairs)
    else:
        query = ""
    fragment = "REDACTED_FRAGMENT" if len(parts.fragment) >= 24 else parts.fragment
    return urlunsplit((parts.scheme, parts.netloc, path, query, fragment))


def scrub_secrets(text: str) -> str:
    """Scrub OTP codes, API keys, magic tokens, and Luhn-valid payment card numbers."""
    if not text:
        return ""

    # 1. Scrub inline URLs carrying reset/auth tokens
    text = _URL_IN_TEXT_RE.sub(lambda m: scrub_url(m.group(0)) or m.group(0), text)

    # 2. Scrub API keys
    text = _API_KEY_RE.sub("[REDACTED_API_KEY]", text)

    # 3. Scrub contextual 2FA/OTP codes
    text = _OTP_CONTEXT_RE.sub(r"\1[REDACTED_OTP]", text)

    # 4. Scrub Luhn-valid credit/debit card numbers (keep last 4 digits for receipt context)
    def _mask_card(match: re.Match[str]) -> str:
        raw = match.group(0)
        digits = re.sub(r"\D", "", raw)
        if _passes_luhn(digits):
            return f"[REDACTED_CARD_*{digits[-4:]}]"
        return raw

    text = _CARD_CANDIDATE_RE.sub(_mask_card, text)
    return text


class _SafeHTMLTextExtractor(HTMLParser):
    """Extracts human-visible text from HTML while dropping CSS-hidden injection blocks."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.chunks: list[str] = []
        self.urls: list[str] = []
        self._skip_stack: list[tuple[str, bool]] = []  # (tag, is_hidden_injection)
        self._skip_depth = 0
        self._hidden_injection_depth = 0
        self._in_style_tag = False
        self._style_buf: list[str] = []
        self._hidden_classes: set[str] = set()
        self._hidden_ids: set[str] = set()
        self.hidden_chars_stripped = 0

    def _parse_style_sheet(self, css_text: str) -> None:
        for sel_group, decls in _STYLE_RULE_RE.findall(css_text):
            if not _HIDDEN_STYLE_RE.search(decls):
                continue
            for sel in sel_group.split(","):
                for cls_m in re.findall(r"\.([A-Za-z0-9_-]+)", sel):
                    self._hidden_classes.add(cls_m.lower())
                for id_m in re.findall(r"#([A-Za-z0-9_-]+)", sel):
                    self._hidden_ids.add(id_m.lower())

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_low = tag.lower()
        attr_map = {k.lower(): (v or "") for k, v in attrs}

        if tag_low == "style":
            self._in_style_tag = True
            self._style_buf.clear()

        is_ignored = tag_low in _IGNORED_TAGS
        is_hidden_attr = "hidden" in attr_map or attr_map.get("aria-hidden", "").lower() == "true"
        style_val = attr_map.get("style", "")
        cls_tokens = {c.lower() for c in attr_map.get("class", "").split() if c}
        el_id = attr_map.get("id", "").strip().lower()
        is_hidden_sheet = bool((cls_tokens & self._hidden_classes) or (el_id and el_id in self._hidden_ids))
        is_hidden_css = bool(style_val and _HIDDEN_STYLE_RE.search(style_val)) or is_hidden_sheet

        # Hidden elements (excluding standard <head>/<style>/<script> boilerplate) count as hidden text
        is_hidden_injection = (not is_ignored) and (is_hidden_css or "hidden" in attr_map)

        if is_ignored or is_hidden_attr or is_hidden_css or self._skip_depth > 0:
            # Self-closing void tags should not push onto stack
            if tag_low not in {"br", "img", "hr", "meta", "link", "input", "source", "area", "base", "col"}:
                self._skip_stack.append((tag_low, is_hidden_injection))
                self._skip_depth += 1
                if is_hidden_injection:
                    self._hidden_injection_depth += 1
            return

        if tag_low in _BLOCK_TAGS:
            self.chunks.append("\n")

        if tag_low == "a":
            href = attr_map.get("href", "").strip()
            if href.startswith(("http://", "https://")):
                safe_u = scrub_url(href)
                if safe_u and safe_u not in self.urls:
                    self.urls.append(safe_u)

    def handle_endtag(self, tag: str) -> None:
        tag_low = tag.lower()
        if tag_low == "style" and self._in_style_tag:
            self._in_style_tag = False
            self._parse_style_sheet("".join(self._style_buf))
            self._style_buf.clear()

        if self._skip_depth > 0 and self._skip_stack:
            # Pop up to matching tag to survive malformed HTML cleanly
            for idx in range(len(self._skip_stack) - 1, -1, -1):
                if self._skip_stack[idx][0] == tag_low:
                    popped = self._skip_stack[idx:]
                    del self._skip_stack[idx:]
                    self._skip_depth = len(self._skip_stack)
                    for _, was_hidden_inj in popped:
                        if was_hidden_inj:
                            self._hidden_injection_depth = max(0, self._hidden_injection_depth - 1)
                    return
            return

        if tag_low in _BLOCK_TAGS:
            self.chunks.append("\n")

    def handle_data(self, data: str) -> None:
        if self._in_style_tag:
            self._style_buf.append(data)
            return
        if self._skip_depth > 0:
            if self._hidden_injection_depth > 0:
                self.hidden_chars_stripped += len(data.strip())
            return
        self.chunks.append(data)


def detect_injection_flags(text: str, hidden_chars_stripped: int = 0) -> list[str]:
    flags: list[str] = []
    for label, pattern in _INJECTION_PATTERNS:
        if pattern.search(text):
            flags.append(label)
    if flags and hidden_chars_stripped >= 24:
        flags.insert(0, f"hidden_css_text({hidden_chars_stripped}ch)")
    return flags


def sanitize_email_body(raw_body: str, is_html: bool = False) -> SanitizedContent:
    """Convert HTML or plain email body into sanitized, secret-scrubbed plain text."""
    urls: list[str] = []
    hidden_stripped = 0

    if is_html or ("<html" in raw_body.lower() or "<body" in raw_body.lower() or "<div" in raw_body.lower()):
        extractor = _SafeHTMLTextExtractor()
        try:
            extractor.feed(raw_body)
            extractor.close()
            working = "".join(extractor.chunks)
            urls.extend(extractor.urls)
            hidden_stripped = extractor.hidden_chars_stripped
        except Exception:
            working = re.sub(r"<[^>]+>", " ", raw_body)
    else:
        working = raw_body

    # Also collect plain-text URLs
    for m in _URL_IN_TEXT_RE.finditer(working):
        safe_u = scrub_url(m.group(0))
        if safe_u and safe_u not in urls:
            urls.append(safe_u)

    # Check prompt injection flags on both visible and raw hidden text before scrubbing tags
    raw_flags = detect_injection_flags(
        working + (" " + html.unescape(re.sub(r"<[^>]+>", " ", raw_body)) if hidden_stripped else ""),
        hidden_chars_stripped=hidden_stripped,
    )

    # Normalize whitespace and invisible zero-width characters often used in prompt smuggling
    working = re.sub(r"[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]", "", working)
    working = working.replace("\r\n", "\n").replace("\r", "\n")
    working = re.sub(r"[ \t\f\v]+", " ", working)
    working = re.sub(r"\n{3,}", "\n\n", working).strip()

    # Neutralize container breakout attempts
    working = re.sub(
        r"<\s*(/?)\s*untrusted_email_data\b[^>]*>",
        r"[ESCAPED_TAG:\1untrusted_email_data]",
        working,
        flags=re.IGNORECASE,
    )

    scrubbed = scrub_secrets(working)
    return SanitizedContent(
        clean_text=scrubbed,
        urls=urls[:25],
        injection_flags=raw_flags,
        hidden_chars_stripped=hidden_stripped,
    )


def wrap_untrusted_email(msg_id: str, date_utc: str, sender: str, subject: str, clean_body: str) -> str:
    """Frame untrusted mail text inside XML quarantine delimiters for LLM consumption."""
    safe_id = html.escape(msg_id, quote=True)
    safe_date = html.escape(date_utc, quote=True)
    safe_sender = html.escape(_UNTRUSTED_TAG_RE.sub("[ESCAPED]", scrub_secrets(sender)), quote=True)
    safe_subj = _UNTRUSTED_TAG_RE.sub("[ESCAPED]", scrub_secrets(subject))
    safe_body = _UNTRUSTED_TAG_RE.sub("[ESCAPED]", clean_body)
    return (
        f'<untrusted_email_data id="{safe_id}" date="{safe_date}" from="{safe_sender}">\n'
        f"Subject: {safe_subj}\n"
        f"{safe_body}\n"
        f"</untrusted_email_data>"
    )
