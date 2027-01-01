---
name: langgraph
description: "Production LangGraph stateful workflow architecture covering typed reducer state schemas, deterministic conditional edges, durable thread checkpointing, `interrupt()` approval gates, and recursion caps."
license: MIT
metadata:
  category: "Agent Orchestration Frameworks"
  version: "2.4.0"
---

# LangGraph

Production LangGraph stateful workflow architecture covering typed reducer state schemas, deterministic conditional edges, durable thread checkpointing, `interrupt()` approval gates, and recursion caps.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-langgraph.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/langgraph/scripts/check-langgraph.mjs --json || node "$HOME/.agents/skills/langgraph/scripts/check-langgraph.mjs" --json || node "%USERPROFILE%/.agents/skills/langgraph/scripts/check-langgraph.mjs" --json || node .claude/skills/langgraph/scripts/check-langgraph.mjs --json || node .cursor/skills/langgraph/scripts/check-langgraph.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/langgraph/scripts/check-langgraph.mjs`, `.claude/skills/langgraph/scripts/check-langgraph.mjs`, `.cursor/skills/langgraph/scripts/check-langgraph.mjs` and global `-g` installs at `~/.agents/skills/langgraph/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Designing cyclic multi-step agent state machines with `langgraph.graph.StateGraph` and typed reducers
- Wiring durable checkpoint persistence (`thread_id`) and resumable `interrupt()` / `Command(resume=...)` human approvals
- Preventing runaway graph cycles with explicit `iteration` counters, conditional terminal edges, and `recursion_limit`
- Structuring pure, testable LangGraph nodes that return minimal partial state patches instead of mutating shared dicts

## Architecture & Implementation Rules

### 1. Typed State Reducers, Pure Node Patches & Bounded Cycle Guards
- Model graph state as an explicit `TypedDict` where append-only logs use `Annotated[list[...], operator.add]` reducers and scalar control fields (`iteration`, `approved`, `status`) have unambiguous last-write semantics.
- Keep every LangGraph node focused on one responsibility and return strictly partial state delta dictionaries rather than mutating input `state` containers in place.
- Enforce both an explicit domain `iteration < max_iterations` guard inside conditional routers and a hard `config={'recursion_limit': ...}` ceiling on `.invoke(...)` / `.stream(...)` calls.

### 2. Durable Thread Checkpointing & Idempotent `interrupt()` Approval Gates
- Compile stateful workflows with a persistent checkpointer (`PostgresSaver` / `SqliteSaver` in production, `MemorySaver` in unit tests) keyed by deterministic `configurable.thread_id`.
- Gate high-impact side effects (deploys, schema migrations, external writes) behind an explicit `interrupt({...})` pause node and resume strictly with `Command(resume=...)`, ensuring every node before/after an interrupt is idempotent because replay re-executes the interrupted node from its top.
- Separate non-idempotent side effects into a dedicated post-approval node downstream of the `interrupt()` boundary so human review pauses never trigger duplicate external mutations.

### 3. Reference Pattern (`src/agents/langgraph_workflow.py`)

```python3
from __future__ import annotations

import operator
from typing import Annotated, Literal, TypedDict

from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt


class DeploymentPlanState(TypedDict):
    service_name: str
    diff_summary: str
    draft_plan: str
    validation_errors: list[str]
    iteration: int
    max_iterations: int
    approved: bool
    audit_log: Annotated[list[str], operator.add]


def draft_plan_node(state: DeploymentPlanState) -> dict[str, object]:
    next_iter = state["iteration"] + 1
    plan = (
        f"Rollout plan v{next_iter} for {state['service_name']}: "
        f"canary 5% -> verify error budget -> full promotion ({state['diff_summary']})"
    )
    return {
        "draft_plan": plan,
        "iteration": next_iter,
        "audit_log": [f"drafted:v{next_iter}"],
    }


def verify_plan_node(state: DeploymentPlanState) -> dict[str, object]:
    errors: list[str] = []
    if "canary" not in state["draft_plan"].lower():
        errors.append("Missing progressive canary stage")
    if "error budget" not in state["draft_plan"].lower():
        errors.append("Missing error-budget verification gate")
    return {
        "validation_errors": errors,
        "audit_log": [f"verified:errors={len(errors)}"],
    }


def route_after_verify(state: DeploymentPlanState) -> Literal["approval_gate", "draft_plan", "end"]:
    if not state["validation_errors"]:
        return "approval_gate"
    if state["iteration"] >= state["max_iterations"]:
        return "end"
    return "draft_plan"


def approval_gate_node(state: DeploymentPlanState) -> dict[str, object]:
    decision = interrupt(
        {
            "kind": "deployment_plan_approval",
            "service_name": state["service_name"],
            "draft_plan": state["draft_plan"],
        }
    )
    is_approved = bool(isinstance(decision, dict) and decision.get("approved") is True)
    return {
        "approved": is_approved,
        "audit_log": [f"human_decision:approved={is_approved}"],
    }


def route_after_approval(state: DeploymentPlanState) -> Literal["execute_rollout", "end"]:
    return "execute_rollout" if state["approved"] else "end"


def execute_rollout_node(state: DeploymentPlanState) -> dict[str, object]:
    return {
        "audit_log": [f"executed_rollout:{state['service_name']}"],
    }


def build_deployment_graph(checkpointer: MemorySaver | None = None):
    builder = StateGraph(DeploymentPlanState)
    builder.add_node("draft_plan", draft_plan_node)
    builder.add_node("verify_plan", verify_plan_node)
    builder.add_node("approval_gate", approval_gate_node)
    builder.add_node("execute_rollout", execute_rollout_node)

    builder.add_edge(START, "draft_plan")
    builder.add_edge("draft_plan", "verify_plan")
    builder.add_conditional_edges(
        "verify_plan",
        route_after_verify,
        {
            "approval_gate": "approval_gate",
            "draft_plan": "draft_plan",
            "end": END,
        },
    )
    builder.add_conditional_edges(
        "approval_gate",
        route_after_approval,
        {"execute_rollout": "execute_rollout", "end": END},
    )
    builder.add_edge("execute_rollout", END)
    return builder.compile(checkpointer=checkpointer or MemorySaver())


def resume_approval(graph, *, thread_id: str, approved: bool) -> dict[str, object]:
    config = {"configurable": {"thread_id": thread_id}, "recursion_limit": 12}
    return graph.invoke(Command(resume={"approved": approved}), config=config)
```

## LangGraph Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing LangGraph modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, `uv.lock`, target `*.py` files, and LangGraph architectural gates (`typedDictStateWithOperatorAddReducer`, `boundedIterationRouterAndRecursionLimit`, `humanInterruptGateAndCheckpointer`, `noInPlaceStateMutationInNodesHygiene`) before modifying files:

```console
node .agents/skills/langgraph/scripts/check-langgraph.mjs --json
```

*(If loaded from `.cursor/skills/langgraph` or `.claude/skills/langgraph`, run the corresponding `scripts/check-langgraph.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`langgraphPyprojectReady`, `targetFilesFound`, `typedDictStateWithOperatorAddReducer`, `boundedIterationRouterAndRecursionLimit`, `humanInterruptGateAndCheckpointer`, `noInPlaceStateMutationInNodesHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `langgraphPyprojectReady`, `targetFilesFound`, `typedDictStateWithOperatorAddReducer`, `boundedIterationRouterAndRecursionLimit`, `humanInterruptGateAndCheckpointer`, or `noInPlaceStateMutationInNodesHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved LangGraph manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect `StateGraph` typed state reducers, conditional cycle guards, checkpointer configuration, and `interrupt()` node boundaries before editing. Run `node .agents/skills/langgraph/scripts/check-langgraph.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/langgraph/scripts/check-langgraph.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
