"""<Name> experiment: <the question it answers, one line>.

Variants are rows of one table. Choices are made on dev; test is run once. Every raw score is
logged to raw/ so later sweeps are offline.
"""

from __future__ import annotations

import json
import random
from collections.abc import Sequence
from pathlib import Path

from pkg.common.clients.response_cache import ResponseCache
from pkg.common.config import REPO_ROOT, settings
from pkg.common.costs import CostMeter

NAME = "<short-name>"
DATE = "<YYYY-MM-DD>"
SEED = 20260101


def out_dir(run: str) -> Path:
    """The run folder, created on first use."""
    path = REPO_ROOT / "experiments" / run
    (path / "raw").mkdir(parents=True, exist_ok=True)
    return path


def split(ids: Sequence[str], seed: int = SEED) -> dict[str, str]:
    """Assign each id to dev or test, half each, reproducibly."""
    order = sorted(ids)
    random.Random(seed).shuffle(order)
    return {qid: ("dev" if i % 2 == 0 else "test") for i, qid in enumerate(order)}


def done_ids(path: Path) -> set[str]:
    """Ids already written to a JSONL results file, so a restart skips them."""
    if not path.exists():
        return set()
    return {json.loads(line)["id"] for line in path.read_text().splitlines() if line.strip()}


def run(run: str, smoke: int = 0, cap_usd: float = 1.0) -> dict:
    """Score every item, resumably, under a hard cap; write results.json and return a summary."""
    # Aggregate completed jobs into the experiment folder separately before report().
    out = settings.job_dir or out_dir(run)
    raw = settings.job_dir or out / "raw"
    meter = CostMeter(cap_usd=cap_usd)
    cache = ResponseCache(raw / "responses.jsonl")
    items = ...  # load from settings.data_dir
    items = items[:smoke] if smoke else items
    scores_path = raw / "scores.jsonl"
    seen = done_ids(scores_path)
    with scores_path.open("a") as f:
        for item in items:
            if item.id in seen:
                continue
            score = ...  # client call through cache and meter
            f.write(json.dumps({"id": item.id, "score": score}) + "\n")
            f.flush()
    results = ...  # aggregate per variant and split
    (out / "results.json").write_text(json.dumps(results, indent=1))
    (out / "spend.json").write_text(json.dumps({"usd": round(meter.spent_usd, 4)}))
    return {"run": run, "spent_usd": round(meter.spent_usd, 4)}


def report(run: str) -> None:
    """Write entry.json (and figures) from results.json."""
    out = out_dir(run)
    results = json.loads((out / "results.json").read_text())
    entry = {
        "date": DATE,
        "name": NAME,
        "answer": "...",
        "table": {"columns": ["Variant", "Metric (test)"], "rows": [...]},
        "notes": ["Define every row and column here."],
        "run": {"commit": "...", "data": "...", "model": settings.chat_model, "seed": SEED},
    }
    (out / "entry.json").write_text(json.dumps(entry, indent=1))
