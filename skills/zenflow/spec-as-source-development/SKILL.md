---
name: spec-as-source-development
description: >-
  Keep human intent authoritative in a living README and linked requirements,
  derive subordinate technical design, and implement and verify software against
  those sources. Use when the user requests Spec-as-Source Development (SASD),
  or a project explicitly adopts this workflow.
---

# Spec-as-Source Development

**A lightweight spec-driven development framework for keeping human intent authoritative while making implementation regenerable.**

Deliberate human decisions define what the software should do. The README and linked requirements preserve that intent; the agent derives technical sub-specifications, implementation, and verification from it. Discoveries feed back into explicit human decisions and revisions. Keep the specification concise, current, and sufficient to rebuild the required behavior without reverse-engineering the old implementation.

This skill governs the authority and evolution of requirements and their relationship to design, implementation, and verification. Specific engineering practices, such as test-driven development or isolated test development, are left to project instructions and optional companion skills.

## Establish the sources

Read the relevant requirements, technical design, and working instructions before changing behavior. Inspect the affected implementation to understand the work, without treating its current behavior as proof of what is wanted.

Use these document roles, respecting equivalent locations already designated by the project:

| Source | Authority |
| --- | --- |
| `README.md` and explicitly linked requirements | Product purpose, observable behavior, desired qualities, and constraints. Human intent governs what is wanted. |
| `ARCHITECTURE.md` | Consequential technical choices, interfaces, data models, implementation sub-specifications, and useful rationale. Design governs how requirements are realized and remains subordinate to them. |
| `AGENTS.md` | How to work in the project: this workflow, document locations, engineering practices, and development/check commands. |

Prefer an existing `DESIGN.md` over creating a competing architecture document. Extract requirements into a linked `REQUIREMENTS.md` or focused documents only when useful. Give each decision one authoritative home; link instead of duplicating it. Document roles matter more than filenames. Do not create empty documents to satisfy a template.

## Capture decisions and expose gaps

The human authors and deliberately revises the requirements. The agent may help explore possible edits or draft wording, but agent-written requirements remain proposals until the human has carefully reviewed them and accepted them as expressing conscious, intentional decisions.

When the human states a decision in conversation, accept it without asking again. The request determines what to do now.

- For discussion, planning, or review alone, leave project files unchanged. Identify any decisions that still need recording.
- For a specification-only change, update the authoritative source and flag any remaining implementation work. If editing that source would itself change behavior, leave it unchanged, explain why, and present the proposed wording separately.
- When asked to implement a change, ensure its authoritative source records the decision before building it. Carry the change through verification.

Preserve the human's meaning and wording. Apply exact human-authored or already accepted edits directly. Report any requirement wording you draft for review. When handing off unreviewed wording, distinguish it from the accepted decision in the source or its linked review. Get a human decision before implementing any additional expectation you identify.

Usage instructions in the README, such as installation, commands, and configuration, describe observable behavior and are requirements. When implementation introduces usage the requirements do not specify, decide it as routine engineering unless it is consequential, document it in the README, and report the wording as drafted.

Capture qualities and constraints as well as features. “Make it pretty” establishes a visual expectation; it does not authorize an invented design system or arbitrary metric. Use examples or a focused question when the distinction affects the result.

Actively expose consequential omissions, ambiguities, contradictions, and conflicts between sources and implementation. Explain their effect, propose useful options, and obtain human judgment where needed. Keep proposals and unresolved questions visibly separate from accepted requirements. Continue independent work while a consequential decision is unresolved.

Use engineering judgment for routine implementation details within accepted requirements. Necessary engineering work can follow from requirements without becoming additional product scope.

When fixing a defect, add appropriate regression coverage. If existing requirements already state or clearly imply the correct behavior, avoid inventing a new requirement. If the defect reveals a missing expectation, resolve and capture it. Apply the same distinction to technical commitments in the design.

When implementing, keep durable expectations and consequential technical decisions out of chat-only history, temporary plans, and test-only assertions.

## Derive the necessary design

Develop technical sub-specifications only to the depth needed for the selected work. Record consequential boundaries, interfaces, dependencies, algorithms, and rationale when they will guide implementation or future changes. Connect them to the requirements they serve. Leave incidental details to the code.

Make routine technical choices autonomously. Seek a human decision when a choice would change product intent or introduce a consequential product tradeoff not already decided. Once a design decision is documented, follow it or deliberately revise it before implementing a conflicting approach.

Avoid restating requirements, narrating the codebase, or preserving task breakdowns as permanent specification. Generated design must not silently add product expectations.

## Implement the README

“Implement the README” covers all agreed behavior in the README and linked requirements except what is marked as planned. For a narrower request, complete only the specified work while honoring all applicable requirements. If the human explicitly asks to implement a planned item now, update the source to mark only that item as in scope before building it. Leave the rest of the specification intact. Consider remaining planned behavior in the design without implementing it.

Identify the change from the human's request and the current requirements, including newly linked files. Account for relevant edits whether committed or uncommitted. The latest commit may be a checkpoint or a specification change awaiting implementation.

For a new iteration, compare against the last version where the affected requirements, design, implementation, and tests were known to agree, if available. During refinement, use the sources you last read and the human's feedback. If history is unavailable, work from the current sources and the request. Ask a focused question if the intended change remains unclear. Never discard changes you did not make.

Reconcile the affected design, implementation, and tests with the requirements and verify the result.

### Marking planned behavior

Any clear marker works, for example:

- A `Planned features` section for deferred features.
- A `[Planned]` prefix on a feature bullet.
- An inline note such as `[Planned: allow filtering to unfinished tasks]`, scoped to the enclosed detail.

## Verify against intent

Derive expected outcomes from the requirements, independently of the implementation's answers. For each affected behavior, identify what would demonstrate conformance. Use meaningful tests, inspection, or direct evaluation appropriate to the requirement, and check applicable architectural constraints too.

Code can inform test mechanics, coverage, and internal correctness checks. It cannot establish intended product behavior. Do not bless observed outputs as expected results without grounding them in the specification. Tests can cover implied cases and internal invariants without turning every assertion into another requirement.

For a covered defect, demonstrate the failure and correction where practical. For a subjective quality, use direct evaluation or agreed examples rather than pretending a passing unit test proves satisfaction. State what was checked, what passed, and what remains uncertain. Passing tests alone does not establish that the specification is complete.

## Commits and acceptance

Follow the human's instructions and the project's workflow for branching, checkpoints, review, and publication. In the default Git workflow, wait for human acceptance, then commit the affected requirements, design, code, and tests together. Make earlier commits when the request or project workflow calls for them, such as for checkpoints, previews, or pull requests. Never infer acceptance or permission to merge or publish from a commit.

Before opening or updating a pull request, check the entire diff against the intended base. Isolate the requested changes while preserving unrelated work.

## Revise freely and leave durable context

When revising a decision, update its source in place and reconcile the affected design, implementation, and tests within the requested scope. Remove obsolete statements and use version history where available. Earlier approval, generated plans, and existing tests do not overrule an explicit revision.

Distinguish withdrawal of a feature from removal of redundant wording; clarify consequential ambiguity rather than guessing. Do not rewrite requirements to excuse accidental implementation drift.

Preserve enough intent and consequential design to recreate required behavior. Any outcome that must survive regeneration belongs in those sources. Code and tests may be revised or regenerated as useful; this does not require wholesale rewrites or promise identical code. Verify each resulting implementation against the retained intent.

Finish with a concise account of the intent changed, including requirement wording you drafted, the result, verification, and unresolved decisions or incomplete work. Leave current documents sufficient for the next session to continue without relying on this chat. Keep documentation and verification proportional to the change.
