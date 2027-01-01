---
name: llm
description: "Production LLM engineering patterns covering golden evaluation datasets, exact schema conformance grading, grounded citation checks, latency percentile budgets, and fail-closed CI release gates."
license: MIT
metadata:
  category: "AI Engineering Core"
  version: "2.4.0"
---

# LLM

Production LLM engineering patterns covering golden evaluation datasets, exact schema conformance grading, grounded citation checks, latency percentile budgets, and fail-closed CI release gates.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-llm.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/llm/scripts/check-llm.mjs --json || node "$HOME/.agents/skills/llm/scripts/check-llm.mjs" --json || node "%USERPROFILE%/.agents/skills/llm/scripts/check-llm.mjs" --json || node .claude/skills/llm/scripts/check-llm.mjs --json || node .cursor/skills/llm/scripts/check-llm.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/llm/scripts/check-llm.mjs`, `.claude/skills/llm/scripts/check-llm.mjs`, `.cursor/skills/llm/scripts/check-llm.mjs` and global `-g` installs at `~/.agents/skills/llm/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Building automated LLM evaluation harnesses to catch prompt, model, or retrieval regressions in CI
- Scoring structured LLM outputs for JSON schema validity, factual citation grounding, and abstention accuracy
- Measuring p50/p95/p99 latency, tokens consumed, and failure taxonomy across candidate model snapshots
- Enforcing deterministic preflight context-window budgets and pass-rate gates before promoting prompt changes

## Architecture & Implementation Rules

### 1. Deterministic Golden Evals, Multi-Axis Graders & Groundedness Checks
- Version curated golden test cases (`EvalCase`) covering nominal queries, adversarial prompt-injection inputs, empty/unanswerable abstentions, and boundary context sizes alongside the prompts they test.
- Score machine-readable outputs primarily with deterministic programmatic graders (JSON parse, required keys, enum membership, citation-ID subset validation) before layering LLM-as-judge rubrics.
- Separate evaluation accuracy into orthogonal axes (`schema_valid`, `grounded`, `exact_label`, `latency_ms`) instead of collapsing regressions into a single opaque scalar score.

### 2. Preflight Context Budgeting, Latency Percentiles & Fail-Closed Release Gates
- Compute conservative context-budget preflights (`prompt_tokens + max_output_tokens <= context_limit`) prior to model invocation so oversized inputs trigger deterministic truncation or chunking instead of hard 400 errors.
- Track p50, p95, and p99 end-to-end latency alongside input/output tokens distributions so verbose prompt drift that doubles tail latency fails release review automatically.
- Enforce fail-closed CI promotion thresholds (`min_schema_rate`, `min_grounding_rate`, `max_p95_latency_ms`) so degraded model swaps or prompt edits cannot merge to main.

### 3. Reference Pattern (`src/llm/eval_harness.py`)

```python3
from __future__ import annotations

import json
import math
import time
from dataclasses import dataclass
from typing import Any, Callable


@dataclass(frozen=True)
class EvalCase:
    case_id: str
    prompt: str
    allowed_source_ids: frozenset[str]
    expected_label: str
    required_keys: tuple[str, ...] = ("label", "citations", "summary")


@dataclass(frozen=True)
class CaseGrade:
    case_id: str
    schema_valid: bool
    label_match: bool
    citations_grounded: bool
    latency_ms: float
    error: str | None = None


@dataclass(frozen=True)
class GateThresholds:
    min_schema_rate: float = 0.99
    min_label_accuracy: float = 0.90
    min_grounding_rate: float = 0.98
    max_p95_latency_ms: float = 2500.0


def percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, math.ceil((pct / 100.0) * len(ordered)) - 1))
    return round(ordered[idx], 2)


def estimate_token_budget(prompt: str, max_output_tokens: int, *, context_limit: int) -> bool:
    approx_input_tokens = max(1, (len(prompt) + 3) // 4)
    return (approx_input_tokens + max_output_tokens) <= context_limit


def grade_single_case(
    case: EvalCase,
    runner: Callable[[str], str],
    *,
    context_limit: int = 32_768,
    max_output_tokens: int = 1024,
) -> CaseGrade:
    if not estimate_token_budget(case.prompt, max_output_tokens, context_limit=context_limit):
        return CaseGrade(
            case_id=case.case_id,
            schema_valid=False,
            label_match=False,
            citations_grounded=False,
            latency_ms=0.0,
            error="preflight_context_budget_exceeded",
        )

    started = time.perf_counter()
    try:
        raw_output = runner(case.prompt)
    except Exception as exc:
        elapsed_ms = (time.perf_counter() - started) * 1000.0
        return CaseGrade(
            case_id=case.case_id,
            schema_valid=False,
            label_match=False,
            citations_grounded=False,
            latency_ms=round(elapsed_ms, 2),
            error=f"runner_exception:{type(exc).__name__}",
        )
    elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)

    try:
        parsed = json.loads(raw_output)
    except json.JSONDecodeError:
        return CaseGrade(
            case_id=case.case_id,
            schema_valid=False,
            label_match=False,
            citations_grounded=False,
            latency_ms=elapsed_ms,
            error="invalid_json",
        )

    schema_ok = isinstance(parsed, dict) and all(k in parsed for k in case.required_keys)
    label_ok = schema_ok and str(parsed.get("label")) == case.expected_label

    citations = parsed.get("citations") if isinstance(parsed, dict) else None
    grounded_ok = (
        isinstance(citations, list)
        and all(isinstance(cid, str) and cid in case.allowed_source_ids for cid in citations)
    )
    return CaseGrade(
        case_id=case.case_id,
        schema_valid=schema_ok,
        label_match=label_ok,
        citations_grounded=grounded_ok,
        latency_ms=elapsed_ms,
    )


def evaluate_suite(
    cases: list[EvalCase],
    runner: Callable[[str], str],
    thresholds: GateThresholds = GateThresholds(),
) -> dict[str, Any]:
    if not cases:
        raise ValueError("Evaluation suite must contain at least one golden case")

    grades = [grade_single_case(c, runner) for c in cases]
    total = len(grades)
    schema_rate = sum(1 for g in grades if g.schema_valid) / total
    label_acc = sum(1 for g in grades if g.label_match) / total
    grounding_rate = sum(1 for g in grades if g.citations_grounded) / total
    latencies = [g.latency_ms for g in grades]
    p95_ms = percentile(latencies, 95.0)

    passed = (
        schema_rate >= thresholds.min_schema_rate
        and label_acc >= thresholds.min_label_accuracy
        and grounding_rate >= thresholds.min_grounding_rate
        and p95_ms <= thresholds.max_p95_latency_ms
    )
    return {
        "passed": passed,
        "total_cases": total,
        "schema_rate": round(schema_rate, 4),
        "label_accuracy": round(label_acc, 4),
        "grounding_rate": round(grounding_rate, 4),
        "p50_latency_ms": percentile(latencies, 50.0),
        "p95_latency_ms": p95_ms,
        "p99_latency_ms": percentile(latencies, 99.0),
        "failed_cases": [g.case_id for g in grades if not (g.schema_valid and g.label_match and g.citations_grounded)],
    }
```

## LLM Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing LLM modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, target `*.py` files, and LLM architectural gates (`evalCaseAndReleaseGateThresholds`, `preflightContextBudgetAndJsonGrader`, `latencyPercentilesAndSuiteGate`, `noZeroThresholdPassAllEvalHygiene`) before modifying files:

```console
node .agents/skills/llm/scripts/check-llm.mjs --json
```

*(If loaded from `.cursor/skills/llm` or `.claude/skills/llm`, run the corresponding `scripts/check-llm.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`llmEvalPyprojectReady`, `targetFilesFound`, `evalCaseAndReleaseGateThresholds`, `preflightContextBudgetAndJsonGrader`, `latencyPercentilesAndSuiteGate`, `noZeroThresholdPassAllEvalHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `llmEvalPyprojectReady`, `targetFilesFound`, `evalCaseAndReleaseGateThresholds`, `preflightContextBudgetAndJsonGrader`, `latencyPercentilesAndSuiteGate`, or `noZeroThresholdPassAllEvalHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved LLM manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect golden eval datasets, deterministic schema/grounding graders, context-budget preflight checks, and CI release thresholds before editing. Run `node .agents/skills/llm/scripts/check-llm.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/llm/scripts/check-llm.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
