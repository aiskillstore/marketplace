# Layout and code

## 1. The layout

```
repo/
  README.md            what the project is, the tree below, how to navigate, common commands
  CLAUDE.md            short rules for coding agents; AGENTS.md is a symlink to it
  CODEBASE.pdf         generated: visual map of src/<pkg>; never edited
  STRUCTURE.md         generated: index of every folder's class diagram; never edited
  pyproject.toml       package, ruff (PEP 8, import order, docstrings), pytest
  .env / .env.example  secrets (git-ignored) / their names with empty values
  .claude/settings.json  hooks: guard before writes, map + results refresh at end of turn
  src/<pkg>/
    __init__.py        one-line docstring: what the project is
    common/            config, shared types, cost meter, clients (all side effects)
    <job_a>/           one package per responsibility, e.g. data/, parse/, model/, retrieve/
    <job_b>/
    eval/              datasets, question sets, metrics, one module per experiment
  tests/               mirrors src/<pkg>
  docs/
    approach.md        SOURCE OF TRUTH: what is built, build order, module map, how to work
    context.md         background and the lead's steers (approach.md wins on conflict)
    coding_guidance.md
    code_organisation.md
    compute_and_experiments.md
    mono.mplstyle      monochrome figure style
    decisions/         YYYY-MM-DD-topic.md, one short file per decision
  experiments/
    RESULTS.pdf        generated: every result, newest first
    YYYY-MM-DD-short-name/
      entry.json       the result (validated)
      results.json     full numbers
      figures/*.png    monochrome figures listed in entry.json
      raw/             bulky outputs, logs, caches (git-ignored)
  scripts/             thin entry points (run_*, build_*, setup_*) + repo tools (guard, generators)
  sources/             read-only byte-exact copies of earlier work, NN_category/
  scratch/             temporary, git-ignored, clean up only files you created
  data/                datasets, caches, built artefacts; git-ignored
```

Use this as a starting point for new projects. Respect the existing layout and its rules for adding packages.

**Why each piece**
- `experiments/` holds outputs, never code. Code that produced a run lives in `src/<pkg>/eval/` and
  is versioned; the run records the commit. Re-running means checking out the commit, not hunting for a script.
- `scripts/` is thin so the same logic is importable from tests, notebooks and other experiments.
- `sources/` keeps old work exact, so old numbers stay explainable, while new code is held to the rules.
  Old scripts usually hard-code paths to their original location: never run them from `sources/`.
- `scratch/` gives agents a legal place for throwaway work, which is what stops throwaway files
  appearing everywhere else.
- `data/` is git-ignored: datasets, HTTP caches, embedding stores, built indexes (`data/<dataset>/...`).

## 2. Packages and layers

Dependencies point one way, e.g. `api → retrieve → index → parse → common`. `eval` sits on top and
may import anything; **nothing imports `eval`** (keeps benchmark-only code out of the product).
`common` imports no other package. `CODEBASE.pdf` page 1 draws the arrows; check it after a change.

Inside each package, four layers:
1. **Data** (`common/types.py`, package-local `models.py`): `@dataclass`es, no I/O.
2. **Pure logic**: takes data, returns data. Never opens files, calls the network or reads env.
   This is where the research ideas live, and it is all unit-testable.
3. **Clients** (`common/clients/<provider>.py`): HTTP, GPU, SDK calls, cache, cost metering.
4. **Entry points** (`scripts/`): argparse, logging setup, one call into `src`, print the result.

Experiments are modules too: `eval/<name>_experiment.py` exposes `run(run_name, ...) -> dict` (does the
work, writes `results.json`, `raw/`, figures) and optionally `report(...)` that writes `entry.json`.
Shared metrics (`recall_at_k`, bootstrap) go in `eval/metrics.py`, not copied per experiment.

Size: aim for under ~400 lines per module (flagged in orange on the map) and ~50 per function.

## 3. Style

- PEP 8 via ruff: `line-length = 100`, rules `E W F I N D UP B SIM`, Google docstring convention,
  `tests/**` exempt from `D`. Config in `templates/pyproject.toml`. `sources/`, `scratch/`, `data/` excluded.
- `from __future__ import annotations` first in every module.
- Imports: stdlib → third-party → local, one blank line between, absolute (`from pkg.tree import cluster`).
  Relative only within one sub-package. No `import *`, no `sys.path` hacks. Imports inside functions
  only for heavy optional deps (`torch`, `modal`) or to break a cycle, with a comment.
- Naming: modules `snake_case`; classes `CapWords`; exceptions end in `Error`; functions are verbs
  (`load_tree`); constants `UPPER_SNAKE` at module top; private `_name`.
- Type-hint every public function and attribute, built-in generics (`list[str]`, `X | None`).
- Pass dataclasses between modules, not loose dicts. Pydantic only at I/O boundaries.
- Classes only for state or a shared interface; otherwise functions. Inheritance ≤ 2 levels.
  Constructors light: dependencies passed in, no I/O in `__init__`.

Docstring example (first line is what the maps show):
```python
def find_section(tree: Node, label: str) -> Node | None:
    """Return the first section whose label matches, depth-first.

    Args:
        tree: Root node to search.
        label: Section label, e.g. "§ 1102.5".

    Returns:
        The matching node, or None if absent.
    """
```
Copied code says where from: `"""Chunk text into pages. Adapted from sources/02_parse/chunker.py."""`

## 4. Config

`common/config.py` is the only module that reads `os.environ` or `.env` (via `python-dotenv`; never
`source .env`). It holds, as a frozen dataclass `Settings` plus `settings = Settings()`:
- paths (built from `REPO_ROOT = Path(__file__).resolve().parents[3]`, never absolute literals);
- model IDs **pinned to a version or revision hash**, never "latest";
- provider pins, prices per million tokens **with the date checked** in a comment;
- thresholds, caps, budgets, seeds, sweep grids.

Comment each setting with *why* that value (e.g. "0.04 picked 25% of docs and caught 94% of moves on
the first check"). The config becomes the project's memory of tuned values. See `templates/config.py`.

Experiments may keep run-local constants (`NAME`, `DATE`, `OUT`, `SEED`, budgets) at the top of their
module; anything the product uses goes in `config.py`.

## 5. Interfaces, errors, logging

- `typing.Protocol` for every swappable part (`Embedder`, `Ranker`, `LLMClient`, `DecisionModel`).
  The Protocol lives in the lowest package that uses it (e.g. `Ranker` in `retrieve/`, `LLMClient` in
  `common/clients/`), never in `eval/`, so product code can use the winner without importing `eval`. Baselines,
  new models and test fakes plug into the same slot, so a comparison changes one argument.
- One base exception per package, specific subclasses (`BudgetExceededError`, `OutOfCreditError`).
  No bare `except:`. Re-raise with context: `raise ParseError(...) from e`.
- `logging.getLogger(__name__)` in library code; `print` only in scripts.
- Secrets: never printed, logged, written or committed. Redact in error messages. GPU containers get
  them from the platform's secret store, never the image.

## 6. Tests

- `pytest`, `tests/` mirrors `src/<pkg>/`. Names say the behaviour:
  `test_find_section_returns_none_when_missing`.
- No network and no paid calls in unit tests: fakes through the Protocols.
- Test the pure logic hardest: metrics, splits, scoring, tree/graph manipulation, cost arithmetic,
  cache keys, resume logic ("skips items already done").
- Every bug fix comes with a test that failed before the fix.
- A metric bug silently invalidates every past result, so metric functions get hand-computed cases.

## 7. The generated maps

- `scripts/gen_structure.py` (stdlib only, parses with `ast`, never imports): a `STRUCTURE.md` in every
  folder with `.py` files (module table with line counts and first docstring line, Mermaid class
  diagram), plus a root index. `--check` fails on stale or orphaned files. Default roots
  `sources src scripts tests`.
- `scripts/make_codebase_map.py` (needs matplotlib): `CODEBASE.pdf` with the package graph, one card
  per package (files with length bars), and a "to tidy" page (missing docstrings, files over 400 lines,
  stray root files, folders outside the layout). `--check` fails if code changed since.
- Both run in the Stop hook with `-q`. Never edit their outputs; change the code or docstrings.
- Map an unfamiliar folder by reading its `STRUCTURE.md` before opening files.

## 8. The guard

`scripts/guard_paths.py` is a PreToolUse hook on `Edit|Write|MultiEdit|NotebookEdit`. Exit 2 blocks the
write and shows the reason to the agent.
- Always blocked: anything in `sources/` (except its READMEs), generated files.
- Blocked when creating: new root files outside `ROOT_FILES`, new top-level folders outside `TOP_DIRS`,
  `_v2/_final/_new/_old/_backup/_copy/_fixed/_tmp` suffixes, `SUMMARY/NOTES/PLAN/TODO/REPORT/RESULTS...md`,
  markdown or HTML outside `docs/decisions/`, `.claude/`, `scratch/` and the `CORE_DOCS` list,
  any `.md`/`.html` in `experiments/`.
- Shell-created files bypass it; the codebase map's "to tidy" page catches strays.
- If the layout changes, update the lists at the top of `guard_paths.py` and `make_codebase_map.py` first.
