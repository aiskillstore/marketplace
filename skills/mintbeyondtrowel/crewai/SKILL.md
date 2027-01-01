---
name: crewai
description: "Production CrewAI multi-agent architecture covering narrow least-privilege roles, `allow_delegation=False` defaults, typed `output_pydantic` task contracts, deterministic guardrails, and execution ceilings."
license: MIT
metadata:
  category: "Agent Orchestration Frameworks"
  version: "2.4.0"
---

# CrewAI

Production CrewAI multi-agent architecture covering narrow least-privilege roles, `allow_delegation=False` defaults, typed `output_pydantic` task contracts, deterministic guardrails, and execution ceilings.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-crewai.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/crewai/scripts/check-crewai.mjs --json || node "$HOME/.agents/skills/crewai/scripts/check-crewai.mjs" --json || node "%USERPROFILE%/.agents/skills/crewai/scripts/check-crewai.mjs" --json || node .claude/skills/crewai/scripts/check-crewai.mjs --json || node .cursor/skills/crewai/scripts/check-crewai.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/crewai/scripts/check-crewai.mjs`, `.claude/skills/crewai/scripts/check-crewai.mjs`, `.cursor/skills/crewai/scripts/check-crewai.mjs` and global `-g` installs at `~/.agents/skills/crewai/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Orchestrating multi-agent Python workflows using CrewAI (`Agent`, `Task`, `Crew`, `Process.sequential`)
- Enforcing strict `output_pydantic` schemas and deterministic Python `guardrail` validators on CrewAI tasks
- Bounding agent cost and runtime with explicit `max_iter`, `max_rpm`, `max_execution_time`, and `allow_delegation=False`
- Structuring explicit `context=[...]` task DAGs and disabling uncontrolled memory/delegation drift in production crews

## Architecture & Implementation Rules

### 1. Narrow Agent Roles, `allow_delegation=False` & Execution Ceilings
- Default every production CrewAI `Agent` to `allow_delegation=False` with a narrow, non-overlapping `role`/`goal` and explicit per-agent `max_iter`, `max_rpm`, and `max_execution_time` caps so agents never bounce tasks in infinite delegation loops.
- Attach only the minimal read-only or scoped tool set each specific agent needs; keep code/data-gathering agents strictly separate from review or synthesis agents.
- Prefer `Process.sequential` with explicit `Task(context=[upstream_task])` dependency lists for repeatable production pipelines, reserving hierarchical manager processes only when dynamic routing is explicitly tested and bounded.

### 2. Typed `output_pydantic` Contracts & Deterministic Task Guardrails
- Bind every machine-consumed CrewAI `Task` to an explicit `output_pydantic=BaseModel` contract so downstream services read validated typed fields instead of scraping brittle prose.
- Attach deterministic Python `guardrail` validators returning `(True, output)` or `(False, feedback)` with bounded `guardrail_max_retries` to catch empty evidence lists, invalid severities, or missing citations automatically.
- Inspect `crew_output.token_usage` and per-task `pydantic` outputs at the end of every kickoff, persisting structured run diagnostics without logging sensitive prompt payloads.

### 3. Reference Pattern (`src/crews/release_audit_crew.py`)

```python3
from __future__ import annotations

from typing import Any

from crewai import Agent, Crew, Process, Task, TaskOutput
from pydantic import BaseModel, Field


class AuditFinding(BaseModel):
    severity: str = Field(pattern="^(low|medium|high|critical)$")
    component: str = Field(min_length=2, max_length=80)
    evidence: str = Field(min_length=10, max_length=400)
    remediation: str = Field(min_length=10, max_length=400)


class ReleaseAuditReport(BaseModel):
    release_tag: str = Field(pattern=r"^v\d+\.\d+\.\d+$")
    ready_to_ship: bool
    findings: list[AuditFinding] = Field(default_factory=list, max_length=20)
    executive_summary: str = Field(min_length=20, max_length=600)


def validate_audit_report_guardrail(output: TaskOutput) -> tuple[bool, Any]:
    '''Deterministic CrewAI task guardrail enforcing severity/ship consistency.'''
    report = output.pydantic
    if not isinstance(report, ReleaseAuditReport):
        return (False, "Output must validate cleanly against ReleaseAuditReport schema.")

    has_blocking = any(f.severity in {"high", "critical"} for f in report.findings)
    if has_blocking and report.ready_to_ship:
        return (
            False,
            "Contradictory report: ready_to_ship must be False whenever high or critical findings exist.",
        )
    if not report.findings and not report.ready_to_ship:
        return (
            False,
            "When ready_to_ship is False, at least one concrete AuditFinding with evidence is required.",
        )
    return (True, output.raw)


def build_release_audit_crew(*, llm: Any, release_tag: str, changelog_excerpt: str) -> Crew:
    collector = Agent(
        role="Release Evidence Collector",
        goal="Inventory changed components, dependency updates, and risk areas from the release diff.",
        backstory="Principal release engineer focused on factual evidence without speculation.",
        llm=llm,
        allow_delegation=False,
        max_iter=4,
        max_rpm=20,
        max_execution_time=90,
        verbose=False,
    )

    auditor = Agent(
        role="Production Readiness Auditor",
        goal="Produce a strictly typed ReleaseAuditReport with grounded findings and ship readiness.",
        backstory="Staff SRE enforcing fail-closed release verification criteria.",
        llm=llm,
        allow_delegation=False,
        max_iter=4,
        max_rpm=20,
        max_execution_time=90,
        verbose=False,
    )

    collect_task = Task(
        description=(
            f"Analyze release {release_tag} changelog excerpt and enumerate concrete risk points:\n"
            f"<changelog>\n{changelog_excerpt[:8000]}\n</changelog>"
        ),
        expected_output="Bulleted list of impacted components and verifiable change risks.",
        agent=collector,
    )

    audit_task = Task(
        description=(
            f"Synthesize the collected evidence for release {release_tag} into a ReleaseAuditReport. "
            "Mark ready_to_ship=False if any high or critical finding is present."
        ),
        expected_output="Valid ReleaseAuditReport matching exact Pydantic constraints.",
        agent=auditor,
        context=[collect_task],
        output_pydantic=ReleaseAuditReport,
        guardrail=validate_audit_report_guardrail,
        guardrail_max_retries=2,
    )

    return Crew(
        agents=[collector, auditor],
        tasks=[collect_task, audit_task],
        process=Process.sequential,
        memory=False,
        verbose=False,
    )
```

## CrewAI Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing CrewAI modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, `uv.lock`, target `*.py` files, and CrewAI architectural gates (`boundedNonDelegatingAgents`, `pydanticOutputAndDeterministicGuardrail`, `sequentialProcessAndIsolatedMemory`, `noUnboundedDelegationCrewHygiene`) before modifying files:

```console
node .agents/skills/crewai/scripts/check-crewai.mjs --json
```

*(If loaded from `.cursor/skills/crewai` or `.claude/skills/crewai`, run the corresponding `scripts/check-crewai.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`crewaiPydanticPyprojectReady`, `targetFilesFound`, `boundedNonDelegatingAgents`, `pydanticOutputAndDeterministicGuardrail`, `sequentialProcessAndIsolatedMemory`, `noUnboundedDelegationCrewHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `crewaiPydanticPyprojectReady`, `targetFilesFound`, `boundedNonDelegatingAgents`, `pydanticOutputAndDeterministicGuardrail`, `sequentialProcessAndIsolatedMemory`, or `noUnboundedDelegationCrewHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved CrewAI manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect CrewAI agent `allow_delegation`/iteration limits, task `context` DAGs, `output_pydantic` schemas, and deterministic guardrails before editing. Run `node .agents/skills/crewai/scripts/check-crewai.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/crewai/scripts/check-crewai.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
