# New project

## Investigation

- Identify the first users, their main task and the environment where they must complete it. Check for existing assets, platform requirements and external contracts that constrain a new build.
- Trace one complete workflow from input to observable result. Identify what data must survive a restart, who may access it and which dependencies could prevent delivery.

## Decision rules and safeguards

- Derive the first release from the requested outcomes. For an MVP, identify what the smallest usable workflow must demonstrate and what evidence would change the next decision.
- Justify foundational choices such as runtime, storage and deployment against current constraints. Defer speculative infrastructure. Retain protections for sensitive data, access and recovery wherever the workflow requires them.

## Planning adaptations

- In sections 3 and 8, distinguish inherited constraints from proposed foundations. Explain which choices would be costly to reverse.
- In section 9, map responsibilities, data ownership and trust boundaries. Resolve feasibility risks early, then sequence the setup and components needed to demonstrate the first complete workflow before extending it.
- In section 10, plan a clean setup check and an end-to-end demonstration in the target environment. Include recovery from a consequential startup or dependency failure where applicable.
