#!/usr/bin/env python3
"""
GEO visibility check: ask AI engines your buyer prompts and record whether your
brand gets cited, and who gets cited instead.

Uses the DataForSEO AI Optimization "LLM Responses" API (ChatGPT, Claude,
Gemini, Perplexity). You need a DataForSEO account: set DATAFORSEO_LOGIN and
DATAFORSEO_PASSWORD in your environment.

Usage:
  python skills/geo-visibility-tracker/scripts/visibility_check.py --config geo-config.md --out geo-research/visibility
  python skills/geo-visibility-tracker/scripts/visibility_check.py --prompts "best crm for dentists" "crm for dental clinics" \
      --brand acme.com --brand "Acme CRM" --engines chat_gpt perplexity

Each run writes visibility-YYYY-MM-DD.csv and .md and, if an earlier run
exists in the same folder, a short "change since last run" section.
Costs a few cents per prompt per engine. Results vary between runs: treat one
miss as noise and a multi-week trend as signal.
"""
import argparse, base64, csv, datetime as dt, glob, json, os, re, sys, urllib.request
from collections import Counter
from urllib.parse import urlparse

API = "https://api.dataforseo.com/v3/ai_optimization/{engine}/llm_responses/live"
# Cheap, web-search-capable defaults (checked against DataForSEO's model lists, Dec 2026).
# Models change often: list current ones with
#   GET https://api.dataforseo.com/v3/ai_optimization/<engine>/llm_responses/models
# and override with --model engine=model_name.
DEFAULT_MODELS = {
    "chat_gpt": "gpt-5.4-mini",
    "claude": "claude-haiku-5-5",
    "gemini": "gemini-3.8-flash",
    "perplexity": "sonar",
}
URL_RE = re.compile(r"https?://[^\s\)\]\"'<>]+")


def parse_config(path):
    """Read brand terms and prompts from geo-config.md (see templates/)."""
    text = open(path, encoding="utf-8").read()
    def section(name):
        m = re.search(rf"^##\s*{name}.*?$(.*?)(?=^##\s|\Z)", text, re.S | re.M | re.I)
        if not m:
            return []
        items = []
        for line in m.group(1).splitlines():
            line = line.strip()
            if re.match(r"^([-*]|\d+\.)\s+", line):
                items.append(re.sub(r"^([-*]|\d+\.)\s+", "", line).strip().strip('"'))
        return [i for i in items if i]
    return section("Brand"), section("Buyer prompts"), section("Competitors")


def call(engine, model, prompt, auth):
    body = json.dumps([{"user_prompt": prompt[:500], "model_name": model, "web_search": True}]).encode()
    req = urllib.request.Request(API.format(engine=engine), data=body, method="POST",
                                 headers={"Authorization": "Basic " + auth, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.loads(r.read())


def walk(obj, texts, urls):
    """Collect every string and URL from the response, whatever its exact shape."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if isinstance(v, str):
                if k in ("url", "link", "source_url") and v.startswith("http"):
                    urls.append(v)
                else:
                    texts.append(v)
                    urls.extend(URL_RE.findall(v))
            else:
                walk(v, texts, urls)
    elif isinstance(obj, list):
        for v in obj:
            walk(v, texts, urls)


def domain(u):
    d = urlparse(u).netloc.lower()
    return d[4:] if d.startswith("www.") else d


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", help="geo-config.md with ## Brand, ## Buyer prompts, ## Competitors lists")
    ap.add_argument("--prompts", nargs="*", default=[])
    ap.add_argument("--brand", action="append", default=[], help="domain or name to look for (repeatable)")
    ap.add_argument("--competitor", action="append", default=[])
    ap.add_argument("--engines", nargs="*", default=["chat_gpt", "perplexity"])
    ap.add_argument("--model", action="append", default=[], help="engine=model_name")
    ap.add_argument("--out", default="geo-research/visibility")
    a = ap.parse_args()

    brands, prompts, comps = ([], [], [])
    if a.config:
        brands, prompts, comps = parse_config(a.config)
    brands += a.brand; prompts += a.prompts; comps += a.competitor
    if not brands or not prompts:
        sys.exit("Need at least one brand and one prompt (via --config or flags).")

    login, pw = os.environ.get("DATAFORSEO_LOGIN"), os.environ.get("DATAFORSEO_PASSWORD")
    if not (login and pw):
        sys.exit("Set DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD.")
    auth = base64.b64encode(f"{login}:{pw}".encode()).decode()
    models = dict(DEFAULT_MODELS)
    for m in a.model:
        k, v = m.split("=", 1); models[k] = v

    os.makedirs(a.out, exist_ok=True)
    today = dt.date.today().isoformat()
    rows, cited_domains = [], Counter()
    for p in prompts:
        for e in a.engines:
            try:
                data = call(e, models[e], p, auth)
            except Exception as ex:  # keep going, record the failure
                rows.append({"date": today, "engine": e, "prompt": p, "brand_cited": "", "brand_mentioned": "",
                             "competitors_mentioned": "", "top_cited_domains": "", "error": str(ex)[:200]})
                continue
            texts, urls = [], []
            walk(data.get("tasks", data), texts, urls)
            blob = " ".join(texts).lower()
            doms = [domain(u) for u in urls if domain(u)]
            doms = [d for d in doms if "dataforseo" not in d]
            cited_domains.update(set(doms))
            b_lower = [b.lower() for b in brands]
            cited = any(any(b in d for b in b_lower) for d in doms)
            mentioned = any(b in blob for b in b_lower)
            comp_hit = [c for c in comps if c.lower() in blob or any(c.lower() in d for d in doms)]
            rows.append({"date": today, "engine": e, "prompt": p,
                         "brand_cited": "yes" if cited else "no",
                         "brand_mentioned": "yes" if mentioned else "no",
                         "competitors_mentioned": "; ".join(comp_hit),
                         "top_cited_domains": "; ".join([d for d, _ in Counter(doms).most_common(8)]),
                         "error": ""})
            print(f"[{e}] {p[:60]!r}: cited={cited} mentioned={mentioned}")

    csv_path = os.path.join(a.out, f"visibility-{today}.csv")
    with open(csv_path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)

    ok = [r for r in rows if not r["error"]]
    share = (sum(r["brand_cited"] == "yes" or r["brand_mentioned"] == "yes" for r in ok) / len(ok) * 100) if ok else 0
    md = [f"# Visibility check {today}", "",
          f"Brand: {', '.join(brands)} | Engines: {', '.join(a.engines)} | Prompts: {len(prompts)}", "",
          f"**Brand mentioned or cited in {share:.0f}% of answers** ({len(ok)} answers, {len(rows)-len(ok)} errors)", "",
          "| Engine | Prompt | Cited | Mentioned | Competitors | Top cited domains |", "|---|---|---|---|---|---|"]
    for r in rows:
        md.append(f"| {r['engine']} | {r['prompt']} | {r['brand_cited'] or 'error'} | {r['brand_mentioned']} | "
                  f"{r['competitors_mentioned']} | {r['top_cited_domains']} |")
    md += ["", "## Most-cited domains across all answers", ""]
    md += [f"- {d}: {n}" for d, n in cited_domains.most_common(15)]

    prev = sorted(p for p in glob.glob(os.path.join(a.out, "visibility-*.csv")) if not p.endswith(f"{today}.csv"))
    if prev:
        old = {(r["engine"], r["prompt"]): r for r in csv.DictReader(open(prev[-1], encoding="utf-8"))}
        changes = []
        for r in ok:
            o = old.get((r["engine"], r["prompt"]))
            if o and (o["brand_cited"], o["brand_mentioned"]) != (r["brand_cited"], r["brand_mentioned"]):
                changes.append(f"- [{r['engine']}] {r['prompt']}: cited {o['brand_cited']}->{r['brand_cited']}, "
                               f"mentioned {o['brand_mentioned']}->{r['brand_mentioned']}")
        md += ["", f"## Change since {os.path.basename(prev[-1])[11:21]}", ""] + (changes or ["- No change"])
    open(os.path.join(a.out, f"visibility-{today}.md"), "w", encoding="utf-8").write("\n".join(md) + "\n")
    print(f"Wrote {csv_path} and .md")


if __name__ == "__main__":
    main()
