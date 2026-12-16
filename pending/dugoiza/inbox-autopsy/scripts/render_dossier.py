"""Renders a self-contained, zero-CDN interactive HTML dossier from `findings.json` (+ optional LLM enrichment)."""

from __future__ import annotations

import argparse
import base64
import copy
import json
import re
from pathlib import Path
import sys
import webbrowser

if __package__ in {None, ""}:
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from scripts.detectives import RedactionRegistry
from scripts.personalization import PRIVATE_KEYS, add_profile_arguments, anonymous_payload, personalize, read_object
from scripts.reader_payload import reader_payload


def merge_agent_enrichment(
    findings_data: dict[str, object],
    enrichment: dict[str, object],
) -> dict[str, object]:
    """Merge Stage-2 AI Agent semantic synthesis & multi-hop insights into `findings_data`."""
    if enrichment.keys() <= set(PRIVATE_KEYS):
        return findings_data
    merged = copy.deepcopy(findings_data)
    meta = merged.get("meta", {}) if isinstance(merged.get("meta"), dict) else {}
    owner_emails = set(json.loads(str(meta.get("owner_emails", "[]"))))  # type: ignore[union-attr]
    fallback_redactor = RedactionRegistry(owner_emails)

    exec_syn = str(enrichment.get("executive_synthesis", "")).strip()
    raw_red_syn = str(enrichment.get("redacted_synthesis", "")).strip()
    red_syn = raw_red_syn if raw_red_syn else fallback_redactor.scrub_free_text(exec_syn)

    raw_insights = list(enrichment.get("custom_insights", []))  # type: ignore[arg-type]
    safe_insights: list[dict[str, object]] = []
    for ins in raw_insights[:8]:
        if not isinstance(ins, dict):
            continue
        t_raw = str(ins.get("title", "")).strip()
        rt_raw = str(ins.get("redacted_title", "")).strip() or fallback_redactor.scrub_free_text(t_raw)
        safe_insights.append(
            {
                "tag": str(ins.get("tag", "СИНТЕЗ ИИ")),
                "title": t_raw,
                "redacted_title": rt_raw,
                "action_hint": str(ins.get("action_hint", "")),
            }
        )

    custom_chains = list(enrichment.get("custom_causal_chains", []))  # type: ignore[arg-type]

    merged["agent_enrichment"] = {
        "enabled": bool(exec_syn or safe_insights or custom_chains),
        "agent_name": str(enrichment.get("agent_name", "AI Agent Synthesis")),
        "executive_synthesis": exec_syn,
        "redacted_synthesis": red_syn,
        "custom_insights": safe_insights,
    }

    if custom_chains:
        existing_chains = list(merged.get("causal_chains", []))  # type: ignore[arg-type]
        merged["causal_chains"] = (custom_chains + existing_chains)[:6]
    if "topics" in enrichment and "stratigraphy" in merged:
        from scripts.topics import apply_agent
        apply_agent(merged["stratigraphy"], enrichment["topics"])
    return merged


def studio_payload(report: dict) -> dict:
    """Leave detector internals and duplicated annual particles in findings.json."""
    model = report.get("stratigraphy")
    if not model:
        raise ValueError("Rebuild findings with scripts/autopsy.py for the v2 calendar index.")
    data = {k: report[k] for k in (
        "agent_enrichment", "knowledge_streams", "resonance_graph",
    ) if k in report}
    if not report.get("anonymous"):
        data.update({k: report[k] for k in PRIVATE_KEYS if k in report})
    raw = base64.b64decode(model["index"], validate=True)
    if len(raw) != len(model["letters"]) * 16:
        raise ValueError("Calendar index and letter directory disagree")
    positions = {raw[i:i + 8][::-1].hex(): i // 16 for i in range(0, len(raw), 16)}
    data["stratigraphy"] = {
        k: model[k] for k in ("index", "letters", "edges", "coverage")
    }
    data["stratigraphy"]["topics"] = model.get("topics", [])
    data["stratigraphy"]["word_counts"] = model.get("word_counts", [])
    data["stratigraphy"]["senders"] = model.get("senders", [])
    data["stratigraphy"]["months"] = [
        {k: m[k] for k in ("year", "month", "offset", "total", "active_threads") if k in m}
        for m in model["months"]
    ]
    data["schema_version"] = 2
    data["stratigraphy"]["threads"] = {str(y["year"]): y["active_threads"] for y in model["years"]}
    data["findings"] = []
    for item in report["findings"]:
        finding = {k: item[k] for k in (
            "id", "category", "vein", "title", "summary", "amount_display", "agent_prompt"
        ) if k in item}
        finding["evidence"] = [
            {"index": positions[ev["msg_key"]], "verbatim_quote": ev.get("verbatim_quote", "")}
            for ev in item["evidence"] if ev.get("msg_key") in positions
        ]
        data["findings"].append(finding)
    data["causal_chains"] = []
    for chain in report.get("causal_chains", []):
        if not isinstance(chain, dict):
            continue
        steps = [{"index": positions[s["msg_key"]], "text": s.get("text", "")}
                 for s in chain.get("steps", []) if isinstance(s, dict) and s.get("msg_key") in positions]
        if steps:
            data["causal_chains"].append({"finding_id": chain.get("finding_id"), "steps": steps,
                                          "word_count": chain.get("word_count")})
    return anonymous_payload(data) if report.get("anonymous") else data


def assemble_studio(template: str, root: Path) -> str:
    def sources(folder: str, suffix: str) -> str:
        files = (root / folder).glob("*." + suffix)
        order = {"locale.js": -1, "minerals.css": 1, "locale.css": 2}
        return "\n".join(path.read_text(encoding="utf-8")
                         for path in sorted(files, key=lambda p: (order.get(p.name, 0), p.name)))

    shaders = {path.name: path.read_text(encoding="utf-8")
               for path in sorted((root / "shaders").glob("*")) if path.is_file() and path.stem != "quartz"}
    font = base64.b64encode((root / "fonts/TenorSans-Regular.ttf").read_bytes()).decode()
    license_text = (root / "fonts/OFL.txt").read_text(encoding="utf-8")
    face = f"/* {license_text} */\n@font-face{{font-family:'Tenor Sans';src:url(data:font/ttf;base64,{font}) format('truetype');font-display:swap}}\n"
    def material(name):
        return "data:image/webp;base64," + base64.b64encode((root / "materials" / name).read_bytes()).decode()
    if "__SPECIMENS__" in template:
        specimens = {name.lower(): material(name + ".webp")
                     for name in ("Amber", "Malachite", "Aquamarine", "Amethyst", "Obsidian")}
        template = template.replace("__SPECIMENS__", json.dumps(specimens))
        template = template.replace("__STONE_KEYS__", json.dumps(dict.fromkeys(specimens)))
    if "__LAMINA__" in template:
        materials = root / "materials"
        surface = base64.b64encode((materials / "Lamina.png").read_bytes()).decode("ascii")
        motion = json.loads((materials / "Lamina-motion.json").read_text(encoding="utf-8"))
        template = template.replace("__TRAVEL__", json.dumps(motion))
        template = template.replace("__LAMINA__", json.dumps({
            "surface": "data:image/png;base64," + surface, "motion": motion}))
    return (template.replace("__CSS__", face + sources("studio", "css"))
            .replace("__ROCK_PREVIEW__", material("Rock051_Preview.webp"))
            .replace("__ROCK_MAPS__", json.dumps([material(f"Rock051_{key}.webp") for key in (
                "Color", "NormalGL", "Roughness", "AmbientOcclusion", "Displacement")]))
            .replace("__SHADERS__", json.dumps(shaders))
            .replace("__ENGINE__", sources("engine", "js"))
            .replace("__STUDIO__", sources("studio", "js")))


def render_html_dossier(
    findings_data: dict[str, object],
    out_html: Path,
    template_path: Path | None = None,
    enrichment_path: Path | None = None,
    *,
    profile_path: Path | None = None,
    workdir: Path | None = None,
    published_db: Path | None = None,
    enrichment: dict | None = None,
) -> Path:
    repo_root = Path(__file__).resolve().parent.parent
    tmpl_file = template_path or (repo_root / "templates" / "dossier_template.html")
    template_str = tmpl_file.read_text(encoding="utf-8")

    payload = findings_data
    workdir = workdir or out_html.parent
    if enrichment_path:
        enrichment = read_object(enrichment_path)
        payload = merge_agent_enrichment(findings_data, enrichment)
    payload = personalize(payload, workdir, enrichment=enrichment, profile_path=profile_path)

    if "__STUDIO__" not in template_str and payload.get("anonymous"):
        payload = studio_payload(payload)
    if "__STUDIO__" in template_str:
        template_str = assemble_studio(template_str, tmpl_file.parent)
        payload = studio_payload(payload)
        database = (workdir / "index.sqlite").resolve()
        if database.is_file() and not findings_data.get("anonymous"):
            local_path = published_db.resolve() if published_db else database
            if re.fullmatch(r"(?:[A-Za-z]:/|/)?[\w.][\w. /-]*", local_path.as_posix()):
                payload["database"] = local_path.as_posix()
    safe_json = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    if "__READER_DATA__" in template_str:
        template_str = template_str.replace("__READER_DATA__", reader_payload(payload, workdir / "index.sqlite", tmpl_file.parent))
    rendered = template_str.replace("__AUTOPSY_JSON_PAYLOAD__", safe_json)

    out_html.parent.mkdir(parents=True, exist_ok=True)
    out_html.write_text(rendered, encoding="utf-8")
    return out_html


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Render standalone Inbox Autopsy HTML dossier.")
    parser.add_argument(
        "--input",
        type=Path,
        default=Path(".inbox-autopsy/findings.json"),
        help="Path to findings JSON emitted by detectives.py",
    )
    parser.add_argument(
        "--enrich",
        type=Path,
        help="Optional JSON written by the AI Agent with multi-hop semantic synthesis & insights",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(".inbox-autopsy/inbox-autopsy-report.html"),
        help="Output self-contained HTML report path",
    )
    parser.add_argument("--open", action="store_true", help="Open rendered HTML dossier in default browser")
    add_profile_arguments(parser)
    args = parser.parse_args(argv)

    try:
        data = read_object(args.input)
        out_path = render_html_dossier(data, args.out, enrichment_path=args.enrich,
                                       profile_path=args.profile, workdir=args.input.parent)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(f"Rendered standalone dossier -> {out_path.resolve()}")
    if args.open:
        webbrowser.open(out_path.resolve().as_uri())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
