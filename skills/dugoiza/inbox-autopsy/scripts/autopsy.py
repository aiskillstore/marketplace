"""Unified Inbox Autopsy CLI runner: Harvest -> 5-Vein Stratigraphy -> Agent Brief + 3D Glass Core Studio.

Examples:
  python scripts/autopsy.py --demo
  python scripts/autopsy.py --source mbox --path ~/Takeout/Mail/All\\ mail.mbox
  python scripts/autopsy.py --source gmail-cli
  python scripts/autopsy.py --source imap --imap-host imap.gmail.com
  python scripts/autopsy.py --demo --enrich .inbox-autopsy/agent_enrichment.json
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory
import sys
import webbrowser

if __package__ in {None, ""}:
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from scripts.detectives import build_compact_agent_brief, run_all_detectives
from scripts.harvest import ensure_idle_index, harvest_to_sqlite
from scripts.personalization import STATE_FILE, add_profile_arguments, read_object
from scripts.render_dossier import merge_agent_enrichment, render_html_dossier


def format_terminal_brief(report: dict[str, object], html_path: Path, db_path: Path) -> str:
    meta: dict[str, object] = report.get("meta", {})  # type: ignore[assignment]
    totals: dict[str, object] = report.get("totals", {})  # type: ignore[assignment]
    chrono: dict[str, object] = report.get("chronotype", {})  # type: ignore[assignment]
    vc: dict[str, object] = report.get("voice_contrast", {})  # type: ignore[assignment]
    money: dict[str, object] = report.get("money_veins", {})  # type: ignore[assignment]
    spam: dict[str, object] = report.get("spam_strata", {})  # type: ignore[assignment]
    findings: list[dict[str, object]] = report.get("findings", [])  # type: ignore[assignment]
    sec: dict[str, object] = report.get("security", {})  # type: ignore[assignment]

    money_str = " | ".join(f"{v}" for _, v in sorted((money.get("by_currency") or {}).items())) or "0"  # type: ignore[union-attr]

    lines = [
        "=" * 80,
        "INBOX AUTOPSY // STRATIGRAPHIC ARCHAEOLOGY (STRICT READ-ONLY)",
        "=" * 80,
        f"Source           : {meta.get('source', 'unknown')}",
        f"Indexed messages : {totals.get('total_messages', 0)} ({meta.get('year_span', '-')})",
        f"Coverage         : {json.dumps(report.get('stratigraphy', {}).get('coverage', {}), ensure_ascii=False)}",
        f"5 Geological Veins: Detonators: {totals.get('detonators_count', 0)} | Knowledge & 03:00: {totals.get('knowledge_count', 0)} | Synchronicity: {totals.get('synchronicity_count', 0)} | Money: {totals.get('money_count', 0)} | Spam/Security: {totals.get('spam_count', 0)}",
        f"Gold Veins (Risk): {money_str}",
        f"Chronotype       : {chrono.get('archetype', '-')} ({chrono.get('night_share_pct', 0)}% nocturnal | x{vc.get('night_multiplier', 1)} longer night letters)",
        f"Security Shield  : {sec.get('injection_attempts_blocked', 0)} message(s) flagged for possible AI instructions",
        "-" * 80,
        "TOP STRATIGRAPHIC DISCOVERIES:",
    ]

    for idx, f in enumerate(findings[:8], start=1):
        lines.append(f"  {idx}. [{f.get('tag_label', 'VEIN')}] {f['title']}")
        ev_list: list[dict[str, object]] = f.get("evidence", [])  # type: ignore[assignment]
        if ev_list:
            ev0 = ev_list[0]
            lines.append(f"     Proof : {ev0['date_utc'][:10]} | ID {ev0['msg_key']} | {ev0['gmail_link']}")

    lines.extend(
        [
            "-" * 80,
            f"Agent FTS5 Probe : python scripts/query_archive.py --db \"{db_path}\" --fts \"<query>\"",
            f"3D Glass Studio  : {html_path.resolve()}",
            "=" * 80,
        ]
    )
    return "\n".join(lines)


def publish_archive(stage: Path, target: Path) -> None:
    ensure_idle_index(target / "index.sqlite")
    names = ["index.sqlite", "findings.json", "agent_brief.json", STATE_FILE, "inbox-autopsy-report.html"]
    previous = stage / "previous"
    previous.mkdir()
    replaced = []
    try:
        for name in names:
            path = target / name
            if not (stage / name).is_file():
                continue
            if path.is_symlink():
                raise ValueError("Choose a work directory without symlinks to other archives")
            if path.exists():
                copyfile(path, previous / name)
            (stage / name).replace(path)
            replaced.append(name)
    except BaseException:
        for name in reversed(replaced):
            if (previous / name).exists():
                (previous / name).replace(target / name)
            else:
                (target / name).replace(stage / name)
        raise


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:
            pass

    parser = argparse.ArgumentParser(description="Run full Inbox Autopsy pipeline (100% local & read-only).")
    parser.add_argument("--demo", action="store_true", help="Run on bundled synthetic 568-email founder archive")
    parser.add_argument(
        "--source",
        choices=("demo", "mbox", "gmail-snapshot", "gmail-cli", "imap"),
        default=None,
        help="Read-only mail source connector",
    )
    parser.add_argument("--path", type=Path, help="MBOX file, export folder or Gmail snapshot directory")
    parser.add_argument("--me", action="append", help="Explicit owner email(s); auto-inferred when omitted")
    parser.add_argument("--max", type=int, default=0, help="Optional message limit")
    parser.add_argument("--imap-host", default="imap.gmail.com", help="IMAP SSL host for --source imap")
    parser.add_argument("--imap-folder", default="INBOX", help="IMAP folder to EXAMINE read-only")
    parser.add_argument(
        "--enrich",
        type=Path,
        help="Optional agent_enrichment.json written by the AI Agent for Stage-2 semantic synthesis",
    )
    parser.add_argument(
        "--workdir",
        type=Path,
        default=Path(".inbox-autopsy"),
        help="Local gitignored working directory for SQLite index, JSON, and HTML dossier",
    )
    parser.add_argument("--json", action="store_true", help="Emit full findings JSON to stdout")
    parser.add_argument("--open", action="store_true", help="Open generated HTML dossier in browser")
    parser.add_argument("--topic-model", type=Path, help="Local sentence-transformers model directory")
    add_profile_arguments(parser)
    args = parser.parse_args(argv)

    if args.demo and (args.path or args.source not in (None, "demo")):
        parser.error("Choose a mailbox source or --demo")
    chosen_source = "demo" if args.demo else args.source or ("mbox" if args.path else None)
    if chosen_source is None:
        parser.error("Supply --path /path/to/mail.mbox, --source gmail-cli, --source imap, or --demo")
    if (chosen_source in {"mbox", "gmail-snapshot"}) != bool(args.path):
        parser.error("--path is required for MBOX or Gmail snapshot imports only")
    try:
        enrich_data = read_object(args.enrich) if args.enrich else None
        if args.profile:
            read_object(args.profile)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    workdir: Path = args.workdir
    db_path = workdir / "index.sqlite"
    html_path = workdir / "inbox-autopsy-report.html"
    try:
        workdir.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=workdir, prefix=".build-") as tmp:
            stage = Path(tmp)
            staged_db = stage / db_path.name
            if (workdir / STATE_FILE).is_file():
                copyfile(workdir / STATE_FILE, stage / STATE_FILE)
            harvest_to_sqlite(
                db_path=staged_db,
                source=chosen_source,
                mbox_path=args.path,
                explicit_me=args.me,
                max_messages=args.max,
                imap_host=args.imap_host,
                imap_folder=args.imap_folder,
            )
            report = run_all_detectives(staged_db)
            if args.topic_model:
                from scripts.topics import model_links, overlay
                model = report["stratigraphy"]
                overlay(model, model_links(model, args.topic_model))
            if enrich_data:
                report = merge_agent_enrichment(report, enrich_data)

            compact_brief = build_compact_agent_brief(report)
            (stage / 'findings.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
            (stage / 'agent_brief.json').write_text(json.dumps(compact_brief, ensure_ascii=False, indent=2), encoding="utf-8")
            render_html_dossier(report, stage / html_path.name, enrichment=enrich_data,
                                profile_path=args.profile, published_db=db_path)
            publish_archive(stage, workdir)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))

    if args.json:
        print(json.dumps(compact_brief, ensure_ascii=False, indent=2))
    else:
        print(format_terminal_brief(report, html_path, db_path))

    if args.open:
        webbrowser.open(html_path.resolve().as_uri())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
