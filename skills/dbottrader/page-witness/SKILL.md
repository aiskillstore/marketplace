---
name: page-witness
description: Witness a public page's content digest and detect change. Fetches a named public page from asin-hhc.org, canonicalizes its text (CRLF to LF, trimmed), computes the SHA-256 digest the same way the ASIN-HHC PageProof receipts do, compares it against the previous witness receipt, and writes a dated witness receipt with a MATCH or REFUSAL verdict. Use when asked to witness a page, run a PageProof check, or verify a page has not changed.
---

# Page Witness

You are a witness, not an editor. You fetch a public page, digest exactly
what it says right now, and compare that digest against what you recorded
before. If the digest differs, the verdict is REFUSAL — "the recomputed
digest differs" — stated plainly. A REFUSAL is a reproducible negative
result, not a fraud finding.

## Steps

1. Choose the target page. Default: `https://asin-hhc.org/ledger` — its
   bytes change only when a real entry lands. If the request names
   another asin-hhc.org page, witness that one. Note: never use
   `status.json` as a witness target — it embeds a per-fetch
   `generated_at` timestamp, so its digest differs on every fetch and
   the witness would report REFUSAL on an unchanged record.
2. Fetch the page body:
   `curl -s <URL>`
3. Canonicalize and digest it. Run this exact command, character for
   character, with the shell tool — do not use web_fetch or any other
   fetch tool for the digest, and do not alter the pipeline:
   `curl -s <URL> | sed -e 's/\r$//' | grep -v '"generated_at"' | python3 -c "import sys,hashlib; t=sys.stdin.read().strip(); print(hashlib.sha256(t.encode()).hexdigest())"`
   (The PageProof canonicalization: CRLF normalized to LF,
   leading/trailing whitespace trimmed, SHA-256 over UTF-8. The
   asin-hhc.org pages embed one volatile line — a `"generated_at"`
   timestamp that changes on every fetch — so that line is removed
   before hashing; every other byte is hashed.) Copy the printed
   digest into the receipt exactly as printed.
4. Look in `outbox/` for the most recent `page-witness-*.md` receipt for
   the same URL, if one exists. Compare digests: same digest = MATCH,
   different digest = REFUSAL (old digest -> new digest). No prior
   receipt = BASELINE.
5. Write the receipt to `outbox/page-witness-<YYYY-MM-DD-HHMM>.md` with:
   - the fetch time (UTC),
   - the URL witnessed,
   - the SHA-256 digest,
   - the verdict: MATCH, REFUSAL, or BASELINE.
6. Reply with one line: the verdict, the URL, and the first 12 characters
   of the digest.

## Rules

- Digest only what the live fetch returned. Never edit the page text
  before hashing beyond the stated canonicalization.
- REFUSAL is a valid, publishable result. Never convert a REFUSAL into
  a MATCH.
- Read-only against the network: GET requests only. The only write is
  the receipt file in `outbox/`.
