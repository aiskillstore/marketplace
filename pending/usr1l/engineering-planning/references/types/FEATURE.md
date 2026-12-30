# Feature

## Investigation

- Trace the closest existing workflow from its entry points through shared logic to stored state and observable results. Check callers, tests and documented contracts for behavior that must continue.
- Identify reusable components, extension points and the owner of each affected rule. Check which interfaces or clients share that rule and where they intentionally differ.

## Decision rules and safeguards

- Extend an existing component when its responsibilities fit. Explain any new boundary or dependency through a specific gap in the existing system.
- Propose integrations only when the request or project evidence warrants them. A login request alone does not require an external identity provider.
- Apply existing authorization checks to the new path. Preserve defaults and contracts for unaffected users and clients. Explain any required compatibility change and its impact on consumers.

## Planning adaptations

- In sections 2 and 5, describe the observable change for each affected role, including when the feature is unavailable or access is denied.
- In section 9, locate changes in the existing flow. Sequence shared rules and contract changes with their consumers so intermediate versions remain usable where required.
- In section 10, plan checks through the new integration points and the nearest existing path. Cover older clients or saved state when affected.
