#!/usr/bin/env python3
"""Validate SKILL.md frontmatter and package a skill directory into a .skill zip archive."""
from __future__ import annotations

import argparse
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

EXCLUDE_DIRS = {"__pycache__", ".git", ".venv", "dist", "node_modules"}
EXCLUDE_FILES = {".DS_Store", "Thumbs.db"}
EXCLUDE_SUFFIXES = {".pyc", ".pyo"}
INCLUDE_TOP_FILES = {"SKILL.md", "CITATION.cff", "citation.bib", "README.md", "README.en.md", "LICENSE", "requirements.txt", "CHANGELOG.md"}
INCLUDE_DIRS = {"agents", "assets", "references", "scripts", "resources", "examples"}


def validate_skill_md(skill_md: Path) -> str:
    text = skill_md.read_text(encoding="utf-8")
    m = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n", text, re.S)
    if not m:
        raise ValueError("SKILL.md 缺少合法的 YAML frontmatter")
    fm = m.group(1)
    name_m = re.search(r"^name:\s*([a-z0-9-]+)\s*$", fm, re.M)
    desc_m = re.search(r"^description:\s*.+", fm, re.M)
    if not name_m:
        raise ValueError("SKILL.md frontmatter 缺少合法的 name（小写字母、数字、连字符）")
    if not desc_m:
        raise ValueError("SKILL.md frontmatter 缺少 description")
    return name_m.group(1)


def main() -> int:
    parser = argparse.ArgumentParser(description="校验并打包 Skill 目录为可分发的 .skill 文件")
    parser.add_argument("skill_dir", type=Path, help="包含 SKILL.md 的目录")
    parser.add_argument("--out", type=Path, help="输出 .skill 文件路径")
    args = parser.parse_args()

    skill_dir = args.skill_dir.resolve()
    skill_md = skill_dir / "SKILL.md"
    if not skill_md.exists():
        raise SystemExit(f"找不到 SKILL.md：{skill_md}")
    name = validate_skill_md(skill_md)

    out_path = (args.out or (skill_dir / "dist" / f"{name}.skill")).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)

    packed: list[str] = []
    with ZipFile(out_path, "w", ZIP_DEFLATED) as zf:
        for child in sorted(skill_dir.iterdir()):
            if child.is_file() and child.name in INCLUDE_TOP_FILES:
                arcname = f"{name}/{child.name}"
                zf.write(child, arcname)
                packed.append(arcname)
            elif child.is_dir() and child.name in INCLUDE_DIRS:
                for p in sorted(child.rglob("*")):
                    if not p.is_file() or p.is_symlink():
                        continue
                    parents = p.parents[:len(p.relative_to(skill_dir).parts)-1]
                    if (p.name in {"last-sync.json", "case-matches.json", "case-matches.html", "strategy.json", "strategy.md"} or ".sqlite3" in p.name
                            or any(q.name in {"originals", "rosters", "reports", "study", "private-archives"} or q.name.startswith("case-library")
                                   or (q / "cases.sqlite3").exists() or (q / "manifest.json").is_file()
                                   for q in parents)):
                        continue
                    rel_parts = set(p.relative_to(skill_dir).parts)
                    if rel_parts & EXCLUDE_DIRS or p.name in EXCLUDE_FILES or p.suffix in EXCLUDE_SUFFIXES:
                        continue
                    arcname = f"{name}/{p.relative_to(skill_dir).as_posix()}"
                    zf.write(p, arcname)
                    packed.append(arcname)

    with ZipFile(out_path) as check:
        if check.testzip() is not None:
            raise SystemExit("生成的 .skill 压缩包校验失败")
    print(f"已校验并打包 {len(packed)} 个文件 -> {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
