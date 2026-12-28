#!/usr/bin/env python3
"""Seed a new editable project. No network, credentials or package modifications."""

from pathlib import Path
import argparse, json, shutil
import timeline

EXAMPLES = Path(__file__).resolve().parents[1] / "examples"


def create(template, out):
    src = EXAMPLES / (template + ".json")
    brief = json.loads(src.read_text(encoding="utf-8"))
    timeline.compile_plan(brief)
    assets = set(shot[k] for shot in brief["shots"] for k in ("media", "after") if k in shot)
    if "logo" in brief:
        assets.add(brief["logo"])
    out.mkdir(parents=True, exist_ok=False)
    for rel in sorted(assets):
        if Path(rel).name != rel:
            raise ValueError("Invalid example asset path")
        shutil.copyfile(src.parent / rel, out / rel)
    shutil.copyfile(src, out / "brief.json")
    return out / "brief.json"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument(
        "--template", choices=sorted(x.stem for x in EXAMPLES.glob("*.json")), required=True
    )
    args = parser.parse_args()
    if args.out.exists():
        parser.error("Pick a new project path")
    print(create(args.template, args.out))
