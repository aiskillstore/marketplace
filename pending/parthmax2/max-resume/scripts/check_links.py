#!/usr/bin/env python3
"""Check that every URL in a resume (or given on the command line) is live.

Usage:
  python check_links.py resume.tex
  python check_links.py https://github.com/x https://pypi.org/project/y

Reports status per URL. Exit code 1 if any link is dead or unresolvable.
Some sites (LinkedIn, X) block automated requests; those are reported as
"blocked (check by hand)", not as dead.
"""
import re, sys, socket, urllib.request, urllib.error
from pathlib import Path

BLOCKERS = ("linkedin.com", "twitter.com", "x.com", "instagram.com", "medium.com")
URL_RE = re.compile(r"https?://[^\s}{)\"'<>\]\\]+")


def extract(args):
    urls = []
    for a in args:
        p = Path(a)
        if p.exists():
            if p.suffix.lower() == ".pdf":
                try:
                    from pypdf import PdfReader  # type: ignore
                    r = PdfReader(str(p))
                    for page in r.pages:
                        for annot in page.get("/Annots") or []:
                            o = annot.get_object()
                            uri = (o.get("/A") or {}).get("/URI")
                            if uri:
                                urls.append(str(uri))
                        urls += URL_RE.findall(page.extract_text() or "")
                except Exception as e:
                    print(f"could not read PDF links ({e}); pass the .tex instead")
            else:
                text = p.read_text(encoding="utf-8", errors="ignore")
                urls += URL_RE.findall(text)
                urls += ["https://" + m for m in re.findall(r"\\href\{(?!https?://|mailto:|tel:)([^}]+)\}", text)]
        else:
            urls.append(a)
    seen, out = set(), []
    for u in urls:
        u = u.rstrip(".,;")
        if u not in seen and not u.startswith(("mailto:", "tel:")):
            seen.add(u)
            out.append(u)
    return out


def check(url):
    host = re.sub(r"^https?://", "", url).split("/")[0]
    if any(b in host for b in BLOCKERS):
        return "blocked (check by hand)", True
    try:
        socket.getaddrinfo(host, 443)
    except socket.gaierror:
        return "DNS does not resolve", False
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (resume link check)"})
    for method in ("HEAD", "GET"):
        req.method = method
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                return f"{r.status} OK", True
        except urllib.error.HTTPError as e:
            if method == "HEAD" and e.code in (403, 405, 429, 501):
                continue
            if e.code in (403, 429):
                return f"{e.code} (blocked or rate-limited; check by hand)", True
            return f"{e.code} DEAD", False
        except Exception as e:
            if method == "HEAD":
                continue
            return f"error: {e.__class__.__name__}", False
    return "unknown", False


try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


def main():
    if len(sys.argv) < 2 or sys.argv[1] in ("-h", "--help"):
        print(__doc__)
        return
    urls = extract(sys.argv[1:])
    if not urls:
        print("no URLs found")
        return
    bad = 0
    for u in urls:
        status, ok = check(u)
        bad += not ok
        print(f"{'ok ' if ok else 'BAD'}  {status:<40} {u}")
    print(f"\n{len(urls)} links, {bad} bad")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
