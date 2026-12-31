# Routing

## Pass 1. Identify the work

Read the request, corrections and applicable project guidance. Identify the intended outcome, what already exists, what must stay stable and what evidence could change the approach. Choose a provisional primary type below. Read its reference to guide investigation. Add another only for a distinct decision or risk the primary type leaves uncovered.

- [New project](types/NEW-PROJECT.md) for a new standalone system, including a first usable version.
- [Feature](types/FEATURE.md) for new or changed behavior in an existing system, including a new component.
- [Bug fix](types/BUGFIX.md) for restoring an established expectation when the failure can be reproduced.
- [Refactor](types/REFACTOR.md) for changing internals while preserving observable contracts.
- [Migration](types/MIGRATION.md) for transitioning data, interfaces, platforms or versions where compatibility or cutover matters.
- [Optimization](types/OPTIMIZATION.md) for improving a measurable property under stated constraints, even when the baseline is missing.
- [Investigation](types/INVESTIGATION.md) for answering a technical question, an unreproduced defect or uncertainty that blocks a responsible design. Keep a proposed fix conditional on evidence.

## Calibrate the work independently

- **Delivery scope.** Derive the deliverable from the request, project evidence and justified necessities. Treat an MVP or prototype as a scope constraint. Identify what it must demonstrate. Preserve safeguards for the actual data, users and exposure.
- **Planning depth.** Scale investigation to complexity, risk, uncertainty, dependencies and reversibility. Trace the relevant behavior, contracts, tests and failure paths. Expand into dependencies, history or primary documentation when a decision depends on them. For a focused local change, stop once the evidence supports a verifiable approach. Treat consequential trade-offs, cross-system dependencies, material uncertainty and hard-to-reverse changes as reasons for substantive review.
- **Output verbosity.** Follow the requested length and format independently. A short answer can require substantial investigation. Compress the presentation while retaining material risks and unresolved decisions.

## Pass 2. Check the evidence

Before drafting, compare the provisional type, scope and depth with what the evidence establishes. Confirm or reroute, load newly relevant guidance and discard inapplicable assumptions. If the evidence changes the route, investigate the newly exposed questions before settling on a design. Revisit affected decisions after corrections.

For mixed work, order the parts by dependency and use each reference only where it changes a decision. Produce a coherent plan without repeating the shared sections for each type. When evidence is unavailable, state what remains unknown, how to establish it and which next step depends on the result.
