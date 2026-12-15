#!/usr/bin/env python3
"""Check that every fixed search query's required terms appear in the repository's public text.

Each query in tests/discovery_queries.json lists terms a reader or an AI assistant would search for.
A query passes when all of its terms appear (case-insensitive) somewhere in the listed files.
The check also confirms that SKILL.md's frontmatter name matches the expected skill name and that
every relative link in the READMEs points to a file that exists.

    python scripts/check_discovery.py
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main():
    spec = json.loads((ROOT / "tests" / "discovery_queries.json").read_text(encoding="utf-8"))
    text = {f: (ROOT / f).read_text(encoding="utf-8") for f in spec["files"]}
    corpus = "\n".join(text.values()).lower()
    failures = []

    name = re.search(r"^name:\s*(\S+)", text.get("SKILL.md", ""), re.M)
    if not name or name.group(1) != spec["expectedSkill"]:
        failures.append(f"SKILL.md name is {name.group(1) if name else 'missing'}, expected {spec['expectedSkill']}")

    for q in spec["queries"]:
        missing = [t for t in q["requiredTerms"] if t.lower() not in corpus]
        print(f"{'ok  ' if not missing else 'FAIL'} {q['id']}: {q['query']}" + (f"  (missing: {', '.join(missing)})" if missing else ""))
        if missing:
            failures.append(q["id"])

    for readme in ("README.md", "README.en.md"):
        for target in re.findall(r"\]\(([^)#\s]+)(?:#[^)]*)?\)|src=\"([^\"]+)\"", text.get(readme, "")):
            path = next(t for t in target if t)
            if not re.match(r"[a-z]+://", path) and not (ROOT / path).exists():
                failures.append(f"{readme}: broken link {path}")
                print(f"FAIL {readme}: broken link {path}")

    print(f"\n{len(spec['queries'])} queries, {len(failures)} problem(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
