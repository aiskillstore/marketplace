# <Project>: rules for coding agents

Read these project guides before editing. Open them directly if your agent does not expand imports.

@docs/approach.md
@docs/coding_guidance.md
@docs/code_organisation.md
@docs/compute_and_experiments.md

**Source of truth:** `docs/approach.md` says what is built and how. Build in its §13 order, put each step in
the module its §14 names, follow its §15 rules. Background: `docs/context.md`; where they differ, approach.md wins.

**Answer format:** direct, to the point. Lead with the answer. No filler.

## Repo rules
- Read docs/code_organisation.md before creating any file.
- Edit existing files; never create copies (_v2, _new, _final, _old).
- Never create summary, plan, notes or report files. Say it in the reply.
- Results are a PDF, never markdown: each run writes `experiments/<YYYY-MM-DD-name>/entry.json` (answer of 3
  sentences or fewer, one table, notes defining rows and columns, optional PNG figures, run facts);
  `scripts/make_results_pdf.py` builds `experiments/RESULTS.pdf`, newest first.
- Docs and visuals are succinct and monochrome (`docs/mono.mplstyle` for plots).
- Put temporary work in scratch/ and remove only your own temporary files.
- Every package and file starts with a one-line docstring.
- New top-level folders or packages need approval first; record it in docs/decisions/.
- Paid compute follows docs/compute_and_experiments.md.
- At the end of a task: list files added, changed and removed.
- CODEBASE.pdf, experiments/RESULTS.pdf and every STRUCTURE.md are generated. Never edit them (the Stop hook
  regenerates them).

## Workspace rules
- **`sources/` is read-only.** Copy code into `src/<pkg>/<package>/` and note the origin in the module docstring.
- **Code style:** PEP 8 via ruff; stdlib → third-party → local imports; type hints; Google docstrings.
- **Paid APIs need approval:** cost table and an explicit yes at any size; one test call is exempt.
  GPU jobs: estimate ≤ $<N> on allowed hardware is stated, then run; anything above needs a yes.
- **Data:** <customer / licensed datasets> go to no outside API or GPU without approval.
- **Secrets** are in `.env` (git-ignored), read only by `src/<pkg>/common/config.py`. Never print, log or commit them.
- Never run experiments on production machines.

## Before finishing
```bash
uvx ruff format src tests scripts && uvx ruff check src tests scripts
uv run pytest
python scripts/gen_structure.py --check && .venv/bin/python scripts/make_codebase_map.py --check
.venv/bin/python scripts/make_results_pdf.py --check
git status
```

On a login node, preview jobs with `scripts/gpu_job.py`. Submit through the scheduler and run experiments only on allocated workers. Record job IDs and actual GPU usage.
