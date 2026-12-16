#!/usr/bin/env python3
"""Claude Code PreToolUse hook: block file writes that break the repo layout.

Reads the hook event (JSON) on stdin. Exit code 2 blocks the tool call and the
reason printed on stderr is shown to the agent. Rules: docs/code_organisation.md.

Always blocked (create or edit):
    - anything under sources/ (read-only copies of earlier work), except the
      workspace READMEs sources/README.md and sources/<category>/README.md;
    - generated files (STRUCTURE.md, CODEBASE.pdf, RESULTS.pdf): regenerate them instead.
Blocked only when creating a new file:
    - new files in the repo root, apart from ROOT_FILES;
    - new top-level folders;
    - version or backup suffixes (_v2, _new, _final, _old, ...);
    - summary, plan and notes files;
    - new markdown or HTML outside docs/decisions/ and the core docs in CORE_DOCS. Results go in
      experiments/<run>/entry.json (built into experiments/RESULTS.pdf), never in a report file.
"""

from __future__ import annotations

import json
import os
import re
import sys

ROOT_FILES = frozenset(
    {
        "README.md",
        "CLAUDE.md",
        "AGENTS.md",
        "CODEBASE.pdf",
        "STRUCTURE.md",
        "pyproject.toml",
        "uv.lock",
        ".gitignore",
        ".env.example",
    }
)
TOP_DIRS = frozenset(
    {
        "src",
        "tests",
        "docs",
        "experiments",
        "scripts",
        "scratch",
        "data",
        "sources",
        ".claude",
        ".github",
    }
)
CORE_DOCS = frozenset(
    {
        # The project's standing docs; edit this list to match docs/ (see SKILL.md, step 2).
        "docs/approach.md",
        "docs/context.md",
        "docs/coding_guidance.md",
        "docs/code_organisation.md",
        "docs/compute_and_experiments.md",
    }
)
READ_ONLY_DIRS = ("sources/",)
GENERATED_NAMES = frozenset(
    {"STRUCTURE.md", "STRUCTURE.generated.md", "CODEBASE.pdf", "RESULTS.pdf"}
)
BAD_SUFFIX = re.compile(r"(_v\d+|_final|_new|_old|_backup|_copy|_fixed|_tmp)\.[A-Za-z0-9]+$")
BAD_NOTES = re.compile(
    r"^(SUMMARY|NOTES?|PLAN|TODO|CHANGES|REPORT|RESULTS|ANALYSIS|PROGRESS|STATUS)[\w-]*\.md$",
    re.IGNORECASE,
)
MD_HOMES = (
    re.compile(r"^docs/decisions/"),
    re.compile(r"^\.claude/"),
    re.compile(r"^scratch/"),
)


def reason_to_block(rel: str, exists: bool) -> str | None:
    """Return why writing ``rel`` (repo-relative, '/'-separated) breaks the layout, or None."""
    parts, name = rel.split("/"), rel.rsplit("/", 1)[-1]
    is_source_doc = parts[0] == "sources" and len(parts) <= 3 and name == "README.md"
    if rel.startswith(READ_ONLY_DIRS) and not is_source_doc:
        return "sources/ is a read-only copy; copy the code into src/<pkg>/ and edit it there"
    if name in GENERATED_NAMES:
        return (
            f"{name} is generated; run scripts/gen_structure.py, scripts/make_codebase_map.py "
            "or scripts/make_results_pdf.py instead of editing it"
        )
    if exists:
        return None  # editing an existing file is always fine
    if len(parts) == 1 and name not in ROOT_FILES:
        return "new files are not allowed in the repo root"
    if len(parts) > 1 and parts[0] not in TOP_DIRS:
        return f"'{parts[0]}/' is not an approved top-level folder"
    if not rel.startswith("scratch/") and BAD_SUFFIX.search(name):
        return "version or backup suffixes are not allowed; edit the original file"
    if not rel.startswith("scratch/") and BAD_NOTES.match(name):
        return (
            "summary, plan, notes and results files are not allowed; results go in "
            "experiments/<run>/entry.json, the rest in the reply or an existing doc"
        )
    if rel in CORE_DOCS:
        return None
    if rel.startswith("experiments/") and name.endswith((".md", ".html")):
        return (
            "results go in experiments/<run>/entry.json, built into experiments/RESULTS.pdf "
            "by scripts/make_results_pdf.py; never a markdown or HTML report"
        )
    if (
        name.endswith((".md", ".html"))
        and len(parts) > 1
        and not any(p.match(rel) for p in MD_HOMES)
    ):
        return (
            "new markdown or HTML belongs in docs/decisions/; "
            "results go in experiments/<run>/entry.json"
        )
    return None


def main() -> int:
    """Read the hook event from stdin and return the hook exit code."""
    event = json.load(sys.stdin)
    tool_input = event.get("tool_input", {})
    path = tool_input.get("file_path") or tool_input.get("notebook_path")
    if not path:
        return 0
    root = os.environ.get("CLAUDE_PROJECT_DIR", os.getcwd())
    full = os.path.abspath(path if os.path.isabs(path) else os.path.join(root, path))
    rel = os.path.relpath(full, root).replace(os.sep, "/")
    if rel.startswith(".."):
        return 0  # outside the repo; not this hook's job
    why = reason_to_block(rel, os.path.exists(full))
    if why:
        print(f"Blocked writing {rel}: {why}. See docs/code_organisation.md.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
