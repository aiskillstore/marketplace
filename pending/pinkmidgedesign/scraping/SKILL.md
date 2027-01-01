---
name: scraping
description: "Production web scraping and structured data extraction enforcing `robots.txt` compliance, per-host politeness throttling, conditional `If-None-Match` caching, bounded payload caps, and resilient HTML/JSON-LD parsing."
license: MIT
metadata:
  category: "Browser E2E & Automation"
  version: "2.4.0"
---

# Scraping

Production web scraping and structured data extraction enforcing `robots.txt` compliance, per-host politeness throttling, conditional `If-None-Match` caching, bounded payload caps, and resilient HTML/JSON-LD parsing.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-scraping.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/scraping/scripts/check-scraping.mjs --json || node "$HOME/.agents/skills/scraping/scripts/check-scraping.mjs" --json || node "%USERPROFILE%/.agents/skills/scraping/scripts/check-scraping.mjs" --json || node .claude/skills/scraping/scripts/check-scraping.mjs --json || node .cursor/skills/scraping/scripts/check-scraping.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/scraping/scripts/check-scraping.mjs`, `.claude/skills/scraping/scripts/check-scraping.mjs`, `.cursor/skills/scraping/scripts/check-scraping.mjs` and global `-g` installs at `~/.agents/skills/scraping/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Building polite Python scrapers that honor `robots.txt`, crawl-delay directives, and per-origin rate limits
- Extracting structured metadata cleanly from JSON-LD `<script type="application/ld+json">` and semantic HTML
- Reducing bandwidth and repeat server load using conditional `ETag`/`If-None-Match` caching and URL canonicalization
- Hardening ingestion pipelines against oversized responses, redirect loops, encoding errors, and layout drift

## Architecture & Implementation Rules

### 1. Protocol Compliance, Politeness Throttling & Bounded I/O
- Check target origins against `urllib.robotparser.RobotFileParser` (respecting crawl-delay directives) and send an honest, descriptive `User-Agent` header on every request.
- Enforce per-host request spacing, bounded socket timeouts, redirect limits, and a strict `MAX_RESPONSE_BYTES` read cap so rogue or infinite responses cannot exhaust worker memory.
- Cache response `ETag` / `Last-Modified` validators and send `If-None-Match` on repeat crawls so unchanged pages return lightweight `304 Not Modified` responses.

### 2. Structured-First Extraction & Resilient Schema Normalization
- Prefer machine-readable `<script type="application/ld+json">` blocks, Open Graph tags, and semantic headings over brittle positional CSS selectors whenever available.
- Normalize extracted URLs, whitespace, and character encodings deterministically, returning typed records with explicit capture timestamps and source URLs.
- Run fixture-based regression tests against archived HTML snapshots so upstream markup changes trigger immediate parser alerts instead of silently emitting blank fields.

### 3. Reference Pattern (`src/scraper/polite_extractor.py`)

```python3
from __future__ import annotations

import json
import time
from dataclasses import dataclass
from html.parser import HTMLParser
from typing import Any
from urllib import error, parse, request, robotparser

MAX_RESPONSE_BYTES = 2 * 1024 * 1024


@dataclass(frozen=True)
class ExtractedPage:
    url: str
    title: str
    json_ld: tuple[dict[str, Any], ...]
    links: tuple[str, ...]
    etag: str | None


class SemanticDocumentParser(HTMLParser):
    def __init__(self, base_url: str) -> None:
        super().__init__(convert_charrefs=True)
        self._base_url, self._mode, self._buf = base_url, "", []
        self.title, self.json_ld_blocks, self.links = "", [], []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = dict(attrs)
        if tag == "title":
            self._mode, self._buf = "title", []
        elif tag == "script" and (attr_map.get("type") or "").lower().startswith("application/ld+json"):
            self._mode, self._buf = "json_ld", []
        elif tag == "a" and attr_map.get("href"):
            joined, _ = parse.urldefrag(parse.urljoin(self._base_url, attr_map["href"] or ""))
            if parse.urlsplit(joined).scheme in ("http", "https"):
                self.links.append(joined)

    def handle_endtag(self, tag: str) -> None:
        if tag == "title" and self._mode == "title":
            self.title, self._mode = " ".join("".join(self._buf).split()), ""
        elif tag == "script" and self._mode == "json_ld":
            self._mode = ""
            try:
                parsed = json.loads("".join(self._buf))
            except json.JSONDecodeError:
                return
            if isinstance(parsed, dict):
                self.json_ld_blocks.append(parsed)

    def handle_data(self, data: str) -> None:
        if self._mode:
            self._buf.append(data)

def fetch_and_extract(url: str, *, robots: robotparser.RobotFileParser, user_agent: str = "CatalogIndexerBot/1.0", etag: str | None = None) -> ExtractedPage | None:
    if not robots.can_fetch(user_agent, url):
        raise PermissionError(f"robots.txt disallows fetching {url}")
    time.sleep(max(1.0, float(robots.crawl_delay(user_agent) or 0.0)))
    headers = {"User-Agent": user_agent, "Accept": "text/html", **({"If-None-Match": etag} if etag else {})}
    try:
        with request.urlopen(request.Request(url, headers=headers), timeout=10.0) as resp:
            raw = resp.read(MAX_RESPONSE_BYTES + 1)
            if len(raw) > MAX_RESPONSE_BYTES:
                raise ValueError(f"Response exceeded {MAX_RESPONSE_BYTES} byte cap")
            parser = SemanticDocumentParser(resp.geturl())
            parser.feed(raw.decode("utf-8", errors="replace"))
            return ExtractedPage(resp.geturl(), parser.title, tuple(parser.json_ld_blocks), tuple(dict.fromkeys(parser.links)), resp.headers.get("ETag"))
    except error.HTTPError as exc:
        if exc.code == 304: return None
        raise
```

## Scraping Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Scraping modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, target `*.py` files, and Scraping architectural gates (`robotsTxtCheckAndCrawlDelay`, `boundedResponseBytesAndSchemeFilter`, `conditionalEtagAnd304Handling`, `noUnboundedRespReadOrVerifyFalseHygiene`) before modifying files:

```console
node .agents/skills/scraping/scripts/check-scraping.mjs --json
```

*(If loaded from `.cursor/skills/scraping` or `.claude/skills/scraping`, run the corresponding `scripts/check-scraping.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`scrapingPolitePyprojectReady`, `targetFilesFound`, `robotsTxtCheckAndCrawlDelay`, `boundedResponseBytesAndSchemeFilter`, `conditionalEtagAnd304Handling`, `noUnboundedRespReadOrVerifyFalseHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `scrapingPolitePyprojectReady`, `targetFilesFound`, `robotsTxtCheckAndCrawlDelay`, `boundedResponseBytesAndSchemeFilter`, `conditionalEtagAnd304Handling`, or `noUnboundedRespReadOrVerifyFalseHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Scraping manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Verify target `robots.txt` policies, per-origin rate limits, payload size caps, and structured JSON-LD availability before writing extraction logic. Run `node .agents/skills/scraping/scripts/check-scraping.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/scraping/scripts/check-scraping.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
