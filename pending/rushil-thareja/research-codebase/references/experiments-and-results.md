# Experiments and results

## 1. Lifecycle

| Step | Output | Where |
|---|---|---|
| 1. Plan | Question, data + split, method + variants, metric, decision it informs | The reply (not a file) |
| 2. Code | `eval/<name>_experiment.py` with `run()`; `scripts/run_<name>.py` | `src/`, `scripts/` |
| 3. Smoke test | ~20 items: throughput, tokens/call, failure rate, sanity of outputs | `scratch/` or `raw/` |
| 4. Approval (if paid) | Cost table → one question → explicit yes | The reply |
| 5. Run | Cached, resumable, seeded, every raw score logged | `experiments/<run>/raw/` |
| 6. Record | `entry.json`, `results.json`, figures | `experiments/<run>/` |
| 7. Decide | Decision file + approach-doc update, same commit | `docs/decisions/`, `docs/approach.md` |
| 8. Clean up | Stop GPU apps, empty `scratch/`, cost actual vs estimate | The reply |

A good plan line: *"Does adding page neighbours to the hybrid pool raise top-5 gold-page recall on test
by more than noise (~5 pts)? If yes, drop the tree from retrieval."* If no result would change any
decision, don't run it.

## 2. The run folder

`experiments/YYYY-MM-DD-short-name/`: date first so folders sort; name is short kebab-case and must
equal `entry.json`'s `date` + `name`. One folder per experiment, not per variant: variants are rows.
Rerunning the same experiment on a later day with changed code is a new folder; a rerun that fixes a
bug overwrites the same folder and says so in `notes`.

```
2026-12-10-pool-ranker-ablation/
  entry.json        result for the PDF (validated)
  results.json      every number, machine-readable (also what later experiments load)
  grid_dev.json     intermediate tables as needed (split, grids, diagnostics, spend)
  figures/*.png
  raw/              per-call logs, cached scores, traces (git-ignored)
```

Later experiments may read an earlier run's `raw/` or `results.json` (cached scores, baselines). Point
at them with module constants (`BASELINE_RUN = REPO_ROOT / "experiments" / "...-baselines" / "raw"`).

## 3. `entry.json`

```json
{
  "date": "2026-12-10",
  "time": "15:20",
  "name": "pool-ranker-ablation",
  "answer": "≤3 sentences, ≤700 chars: what was tested, what came out (with the numbers), what it means for the decision.",
  "table": {"columns": ["Configuration", "Top 5", "Gap (test)", "Gap cut, 95% CI"],
            "rows": [["Current (9 Dec)", "78.0%", "17.4", "-"],
                     ["A: hybrid + neighbours, spans", "82.1%", "12.5", "+4.8 [+1.4, +8.5]"]]},
  "notes": ["Questions: 150, split 75 dev / 75 test by domain and type (seed 20261210). Choices made on dev; test run once.",
            "Gap: mean over k=1..10 of best-possible recall minus recall, in points. CI: paired bootstrap over questions."],
  "figures": ["figures/recall_at_k.png"],
  "appendix": [{"heading": "Sample clusters", "lines": ["c12: ...", "c40: ..."]}],
  "run": {"commit": "uncommitted on top of abc1234", "data": "Dataset @def5678, 150 questions",
          "model": "provider/model-1.14, pinned provider X", "approval": "user approved $1.30 (cap $2.50) on 2026-12-10",
          "estimate": "$1.80", "actual_cost": "$2.00", "wall_time": "40 min"}
}
```

Required: `date`, `name`, `answer`, `table` (rows the same width as columns). Optional: `time` (UTC
HH:MM, orders same-day runs), `notes` (≤12 items ≤300 chars), `figures` (PNG files in the folder),
`appendix` (≤2,000 lines total), `run`. `make_results_pdf.py` rejects anything else with the reason.

**Writing it**
- **Answer** leads with the result, then what it means. Numbers in it. No method narrative.
- **Table**: first column names the variant in words a reader understands ("Hybrid + neighbours, no
  rerank"), not `cfg_b`. Put the baseline/current system as the first row. Include cost and latency
  columns when they matter to the decision. Strings for formatted numbers (`"82.1%"`) are fine.
- **Notes** are the key: define every row label and every column; state the split, seed and what was
  dropped and why. A reader of the PDF alone should need nothing else.
- **Run facts**: exact command with secrets removed, seed, environment or lockfile, commit (or `uncommitted on top of <hash>`), data with version, model with version and
  provider, approval wording and date, estimate, actual cost, wall time.
- Never also write the result as markdown, HTML or a long chat essay. The reply gets 3–5 lines.

## 4. Figures

- `plt.style.use("docs/mono.mplstyle")`: black, white and greys; series told apart by line style,
  marker, hatch. Save PNG to `figures/`, list it in `entry.json`.
- Add a figure only when it shows what the table can't (a curve over k, a distribution, a trade-off).
- Put figure code in `eval/figures.py` or the experiment's report function, not in a notebook.

## 5. Making results trustworthy

- **Split before looking.** Stratified dev/test split with a fixed seed, saved to the run folder. Make
  every choice (thresholds, variants, prompts) on dev; run test once; report test. If test numbers were
  ever seen before a choice, say so in notes.
- **Noise first.** Estimate it before comparing (n=150 binary questions ≈ ±6–8 pts at 95%). Use a
  **paired bootstrap over questions** for differences and report the interval. A difference inside
  noise is "no difference"; don't spend money rerunning to chase it.
- **Ceilings and baselines.** Always report a cheap baseline (BM25, random, current system) and, where
  possible, the best-possible score (oracle ordering) so gains read as "share of the gap closed".
- **Diagnose the stage.** Split pipelines into stages and measure each (e.g. pool recall vs. ranking
  quality) so you know which one limits the result.
- **Log every raw score.** Then threshold sweeps, new rankers and new combinations are free and offline:
  one paid scoring pass feeds the whole grid. Check the assumption that makes reuse valid (e.g. a
  score doesn't depend on what else was in the call: rank correlation 0.997 → reuse OK).
- **Pin and record**: model versions, provider, tokenizer revision, data commit, seeds.
- **Hand-check samples.** Read 10–20 outputs by eye before trusting any aggregate; generated
  questions and labels need hand-checking.

## 6. Decisions and the approach doc

When a result settles something, write `docs/decisions/YYYY-MM-DD-topic.md` (template in
`templates/decision.md`): **Decision**, **Why** (with the numbers and run folder), **Rule** if any,
**Settings** and **Code** touched, who agreed and when. Update `docs/approach.md` in the same commit
(build order, module map, open items). The approach doc says what is true now; decisions say why it changed.

## 7. Experiment code pattern

See `templates/experiment_module.py` and `templates/run_script.py`. Shape:
- module constants: `NAME`, `DATE`, `OUT`, `SEED`, grids;
- pure helpers (split, metrics, aggregation) that tests can hit;
- `run(...)`: load inputs → for each item skip if done → compute (via clients with cache + meter) →
  append to `raw/*.jsonl` → aggregate → write `results.json` → return a small dict;
- `report(...)`: read `results.json` → figures → `entry.json`.
