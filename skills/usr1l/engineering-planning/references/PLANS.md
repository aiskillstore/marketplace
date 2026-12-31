# Engineering plan

Name the intended outcome in the title. Use these ten sections for a full plan. For focused work, combine or omit sections as appropriate. Keep each decision and its supporting evidence together.

## 1. Purpose, context and objectives

Identify who faces the problem, how they handle it today and why a change matters. State the objective that will guide design and scope decisions.

## 2. User requirements, intended outcomes and acceptance criteria

Connect each user requirement to its intended outcome and an observable condition for acceptance. Include explicit restrictions and behavior the user expects to preserve. Distinguish requested outcomes from inferred needs.

## 3. Existing system, technical context and dependencies

Trace relevant behavior through the current implementation, interfaces, data and tests. Cite evidence that affects the plan. For a new system, establish the starting environment and integration points. Identify dependencies, their owners and what remains unverified.

## 4. Assumptions, constraints and known limitations

Separate confirmed constraints and known limitations from working assumptions. Explain how each affects the design. For consequential assumptions, state how to validate them and which decisions depend on the result.

## 5. Functional requirements

Describe what the system must do for each supported workflow. Specify relevant inputs, permissions, state transitions, outputs and responses to invalid requests. Explain why any inferred behavior is necessary.

## 6. Non-functional requirements

Identify applicable requirements for security, privacy, accessibility, reliability, performance and maintainability. Use established targets where available. Explain how to establish missing thresholds when they affect acceptance.

## 7. Scope and explicit exclusions

Define what the requested delivery includes, excludes and defers. Ground each addition in the request, project evidence or a stated technical necessity. For an MVP, identify the smallest usable outcome that tests the core assumption. Retain safeguards appropriate to the actual risks.

## 8. Alternative approaches and trade-offs

Compare viable alternatives for consequential decisions against the same criteria, including cost, compatibility, risk and reversibility where relevant. Explain the recommendation, its drawbacks and what evidence would change it.

## 9. Proposed system design and implementation

Describe component responsibilities, interfaces and ownership of state. Trace a representative request or event through the system, including where data crosses boundaries or persists. Identify the checks that protect trust boundaries and existing contracts.

For credible failures, describe detection, user-visible effects, consistency guarantees and recovery. Account for interruption, partial completion and concurrent changes where relevant. Identify irreversible steps and any required authorization before proceeding.

Order implementation steps by dependency. Give each step a reviewable result, its prerequisites and a check with an expected outcome. Keep related tests with the change. For deployed changes, include rollout, monitoring and criteria for stopping or reverting.

## 10. Testing and verification strategy

Map acceptance criteria and material risks to checks, expected results and evidence to collect. Cover normal use, boundaries, failures, recovery and regressions as applicable. Follow project testing guidance. Distinguish proposed checks from completed checks and state what simulations leave unverified.
