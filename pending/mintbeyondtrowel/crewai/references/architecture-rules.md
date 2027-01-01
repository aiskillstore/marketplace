# CrewAI — Detailed Architecture Guide (Python / CrewAI (`Agent`, `Task`, `Crew`, `output_pydantic` & Guardrails))

## 1. Narrow Agent Roles, `allow_delegation=False` & Execution Ceilings

- Default every production CrewAI `Agent` to `allow_delegation=False` with a narrow, non-overlapping `role`/`goal` and explicit per-agent `max_iter`, `max_rpm`, and `max_execution_time` caps so agents never bounce tasks in infinite delegation loops.
- Attach only the minimal read-only or scoped tool set each specific agent needs; keep code/data-gathering agents strictly separate from review or synthesis agents.
- Prefer `Process.sequential` with explicit `Task(context=[upstream_task])` dependency lists for repeatable production pipelines, reserving hierarchical manager processes only when dynamic routing is explicitly tested and bounded.
- Disable cross-run shared `memory=True` on multi-tenant requests unless tenant-isolated storage namespaces are explicitly configured to prevent cross-customer context bleed.
- Externalize agent roles, goals, and task templates into versioned YAML or typed Python builder factories so prompt edits go through clean diffs and deterministic regression tests.

## 2. Typed `output_pydantic` Contracts & Deterministic Task Guardrails

- Bind every machine-consumed CrewAI `Task` to an explicit `output_pydantic=BaseModel` contract so downstream services read validated typed fields instead of scraping brittle prose.
- Attach deterministic Python `guardrail` validators returning `(True, output)` or `(False, feedback)` with bounded `guardrail_max_retries` to catch empty evidence lists, invalid severities, or missing citations automatically.
- Inspect `crew_output.token_usage` and per-task `pydantic` outputs at the end of every kickoff, persisting structured run diagnostics without logging sensitive prompt payloads.
- Separate pure Python guardrail functions from LLM execution so unit tests verify every rejection branch offline in milliseconds.
- Set `verbose=False` in production container logs (routing structured step callbacks to your observability pipeline instead of noisy ANSI console banners).
