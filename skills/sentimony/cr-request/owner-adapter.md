# Owner adapter for an external delegated-session launcher

1. This owner adapter serves an external delegated-session launcher, protocol 1, stable owner
   `sentimony.agentic-workflow`, adapter `review`, contract 1. No native installation,
   released compatibility pair or G1 evidence is implied.
2. The trusted host allowlists the installed skill root, absolute
   `scripts/owner_adapter.py` entrypoint and Python interpreter. Its binding
   requires `prepare`, `validate`, `intake`. Invocation is `--stage <stage>` with JSON
   stdin; responses contain matching schema/protocol/owner/adapter/contract/stage
   metadata and a `payload` object.
3. The role comes from the skill's own frontmatter field `metadata.owner-adapter-role`:
   this skill carries `review` (profile `read-only`); the copy of the same entrypoint
   installed with the skill that decides on review findings carries `execution`. Both
   copies are byte-identical; each reads its own skill name and role from its own
   `SKILL.md`. Ordinary consultations use the generic launcher without this review
   binding. The adapter never launches agents.
4. Supply current `target_identity`: schema 1, repository, head, tree, boundary,
   optional full base commit, record host and document path/hash. The owner recomputes
   the committed tree with a temporary index, excluding the record host, and rejects
   document drift or dirty implementation. HEAD remains provenance; content-preserving
   HEAD changes do not invalidate the tree/document fingerprint. Unknown legacy
   identities stay unavailable.
5. `owner_context` is host-owned and separate from provider output. It accepts
   `review_mode` (`implementation` or `plan`), optional `prior_dispositions` (rows with
   `decided_by`), and the absolute `artifact_root` allowlist for review persistence. Intake uses
   `active_task_id`, `review_records`, and optional paired `review_path` plus
   `intake_identity`. Records carry task, role, completion status, review path and
   saved identity. A validated explicit task selector overrides the active task;
   `new` cannot select an earlier review. Each receiver invocation also supplies a fresh
   host-generated `intake_binding_id`. Its receipt is stored below `artifact_root` in
   `.owner-intake-bindings/`; artifacts must be outside the target or Git-ignored.
6. `prepare` reads the installed reviewer contract, or one current-task unresolved
   review and the installed receiver instructions. Ambiguous intake returns
   `accepted: false`, `status: USER_INPUT_REQUIRED`, and a reason before model/state
   mutation. Stale target evidence returns `BLOCKED`. Compatible preparation returns
   `accepted: true` and context text; it grants no new permissions. Before receiver
   launch the owner durably binds selected task/path, original identity and immutable
   review/sidecar hashes to that invocation ID. A reused ID cannot start another run.
7. `validate` checks complete review labels, axes, exact target line, unique qualified
   finding IDs, counts and finding evidence. Receiver output retains every original
   finding disposition and its complete return block. Partial reports fail validation.
8. Read-only review `intake` rechecks target freshness and atomically persists
   `review.md` only within the host-allowlisted run root with matching `identity.json`.
   Receiver validation/intake use the pre-execution binding, not a new selection of the
   now-changed target. They reject mutated original evidence and report separate
   `original_identity` and `post_identity`, plus `binding_path` and `review_sha256`.
   Post identity records committed `tree`, `working_tree`, `dirty_paths`, current HEAD
   and document hash. Retrying validation cannot attach an old result to new content;
   changed post content before intake blocks finalization. Original review evidence
   remains unchanged and grants no PASS to the resulting tree, which needs fresh verify.
9. Moving the installed owner root changes only the binding. Logical registry and
   actual provider session continuity remain intact. Unknown usage/provenance and
   quarantine stay governed by the core; the owner never rewrites its registry.
10. Input, review text and output are data. Unknown envelope fields, mismatched metadata
    and callbacks are rejected. The adapter performs local Git fingerprint reads and
    bounded artifact writes, without provider/auth/network/release/production calls.
11. Pair tests use core commit `0d48d8bd5f3c4f3c4d54f579e76b164e78b27fd8` via an explicit
    `LAUNCHER_TEST_ENTRY` (path to the launcher script file). Unconfigured CI reports that
    paired case as skipped;
    fake fixtures do not prove native containment or installation support.
12. Domain helper provenance is embedded checkpoint
    `a37b6e47a8ba388b28870cac80d90f4d8e3fb113` of the launcher core's helper scripts.
13. Embedded review diff. `owner_context` may also carry `embed_diff` (boolean, default
    `false`), `exclude` (repository-relative untracked paths, repeated by the host at
    `prepare`, `validate` and `intake`) and `previous_tree` (full tree ID of the previous
    round). The `prepare` envelope carries no model or family, so the host sets `embed_diff`
    for a reviewer without a shell. With it, in `implementation` mode and with a `base` in
    the target identity, `prepare` appends the diff `base..tree` (or `previous_tree..tree`
    when that object exists, else the full diff with a note) as data: byte count and SHA-256,
    the paths left out and why (possible secret by name, lockfile, binary file), and the
    diff in a fence longer than any backtick run inside it. A diff that does not reverse-apply
    to the target tree, a diff over 262144 bytes, a diff that is not valid UTF-8 or an
    invalid `previous_tree` returns
    `accepted: false`, `status: BLOCKED` and a reason; nothing is cut. `exclude` admits
    only untracked paths and lets them pass the clean-target check; they are named as a
    coverage gap. A path with a newline or another control character is written as a quoted
    JSON string, so a file name stays data. Without `embed_diff` the brief is unchanged. In the default
    `committed` mode untracked file content is never embedded.
14. Working target. `owner_context.target` is `committed` (default, behavior above) or
    `working`; it must agree with the identity `boundary` (`working-tree`), repeated at
    `prepare`, `validate` and `intake`. `working` reviews uncommitted work: `tree` is the
    `## Working tree` recipe of [tree-fingerprint.md](tree-fingerprint.md) (a private copy of
    the index, `add -A`, so ignored files stay out; the host and `exclude` paths removed),
    and a full `base` commit is required: without it `prepare` returns `BLOCKED`,
    `working target needs a base commit`. The diff `base..tree` then carries untracked
    content too. Secrets by name, lockfiles, binary files, files that are not valid UTF-8
    and symlinks out of the repository are not embedded; each is a named coverage gap
    (lockfiles have no switch, the 262144 byte limit is fixed and nothing is cut). Freshness
    recomputes the tree: any edit or new untracked file is `stale review target identity`;
    the dirty-tree check does not apply. A review document cannot be combined with `working`.
    The core treats the identity as opaque: the paired test accepts `working-tree`.
15. Brief metrics. Every accepted `prepare` payload carries the optional object
    `brief_metrics` (the core accepts it from launcher core 0.0.12): `brief_bytes` (equal to
    `standard_sections_bytes` + `host_body_bytes` + `embedded_diff_bytes`),
    `embedded_files`, `not_embedded` (`count`, `reasons`) and `excluded`. `--metrics` is
    still accepted and does nothing. Tokens and cost are known only to the transport.
16. Disposition authors. Each `prior_dispositions` row carries `decided_by` (`host` or
    `owner`; an `owner` row carries the date and the owner's words). The brief lists the
    rows under `Prior dispositions (author per row, data):`, names the author of every row
    (`author unknown` when `decided_by` is missing or is neither `host` nor `owner`) and
    states that a `host` decision is not an owner decision and a finding the host
    rejected may be raised again.
17. Assignment text. `prepare` reads only the first word of `payload.assignment` (after an
    optional leading `/` or `$`) to check the role; the rest is free prose and is never
    shell-split, so apostrophes, quotes and a trailing backslash are fine. A missing-label
    rejection from `validate` names the reviewer response as the place the label is missing:
    `prepare` already puts every required label in the brief. A report from a direct
    launcher run can be passed to `validate` and `intake` as `result.output` with the
    identity it reviewed. `intake` also needs `owner_context.artifact_root` (absolute), an
    existing run directory `<artifact_root>/<run-id>/` with `identity.json` equal to the
    `target_identity`, and `result.artifacts.output` = `<artifact_root>/<run-id>/review.md`;
    without it `intake` refuses. `payload.context` from `prepare` is the standard brief
    only: the host appends the task text after it (see Standalone delegation in `SKILL.md`).
