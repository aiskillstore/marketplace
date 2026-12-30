# Migration

## Investigation

- Map source and target versions, formats, dependencies, readers and writers. Identify which combinations must coexist during rollout and recovery.
- For data migrations, trace how records, identifiers and relationships map to the target. Check for lossy conversions, concurrent writes, lock duration, capacity and downtime limits where relevant.

## Decision rules and safeguards

- Escalate conflicting requirements or ambiguity about potentially destructive changes to the user immediately. Never infer permission to discard data or break compatibility.
- Identify the last reversible step. Explain how recovery preserves writes made after cutover. Where reversal would lose data, plan to rehearse restoring and replaying changes or repairing the target in place.

## Planning adaptations

- In sections 2 and 6, define compatibility, integrity and availability checks that determine whether to proceed, pause or recover.
- In section 9, order preparation, transfer, reconciliation, cutover and retirement by dependency. Identify the authoritative source at each stage, how interrupted work resumes safely and when old consumers can retire.
- In section 10, plan a rehearsal under representative conditions. Verify compatibility, any data transformations and recovery from partial failure before irreversible steps.
