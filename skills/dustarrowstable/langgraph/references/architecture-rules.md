# LangGraph — Detailed Architecture Guide (Python / LangGraph (`StateGraph`, Checkpointing & `interrupt` Human Gates))

## 1. Typed State Reducers, Pure Node Patches & Bounded Cycle Guards

- Model graph state as an explicit `TypedDict` where append-only logs use `Annotated[list[...], operator.add]` reducers and scalar control fields (`iteration`, `approved`, `status`) have unambiguous last-write semantics.
- Keep every LangGraph node focused on one responsibility and return strictly partial state delta dictionaries rather than mutating input `state` containers in place.
- Enforce both an explicit domain `iteration < max_iterations` guard inside conditional routers and a hard `config={'recursion_limit': ...}` ceiling on `.invoke(...)` / `.stream(...)` calls.
- Keep node inputs/outputs strictly JSON- or msgpack-serializable so PostgreSQL/SQLite checkpointers persist and replay graph snapshots cleanly across worker restarts.
- Inject external clients or model callables via closure factory arguments or runtime context rather than storing unserializable socket handles inside graph state.

## 2. Durable Thread Checkpointing & Idempotent `interrupt()` Approval Gates

- Compile stateful workflows with a persistent checkpointer (`PostgresSaver` / `SqliteSaver` in production, `MemorySaver` in unit tests) keyed by deterministic `configurable.thread_id`.
- Gate high-impact side effects (deploys, schema migrations, external writes) behind an explicit `interrupt({...})` pause node and resume strictly with `Command(resume=...)`, ensuring every node before/after an interrupt is idempotent because replay re-executes the interrupted node from its top.
- Separate non-idempotent side effects into a dedicated post-approval node downstream of the `interrupt()` boundary so human review pauses never trigger duplicate external mutations.
- Snapshot and inspect graph states with `graph.get_state(config)` to surface pending interrupts, next scheduled nodes, and audit logs in operator dashboards.
- Write deterministic graph transition tests verifying nominal completion, human rejection routing to `END`, and `max_iterations` termination without calling live LLM endpoints.
