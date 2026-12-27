# Test, inspect, and troubleshoot events

Find why an event or journey did not behave as expected. Inspect the result and decide whether a replay is appropriate.

[Open the current guide](https://www.attunemail.com/docs/testing-events)

## Outcome, prerequisites, and test ownership

[Help section](https://www.attunemail.com/docs/testing-events#outcome-prerequisites)

This guide produces an evidence-backed release decision for one event-driven journey. You need a staging connection, a synthetic customer with an inbox your team controls, a draft journey, its trigger and goal definitions, a verified test sender when email delivery is in scope, and access to producer logs and the AttuneMail event ledger.

The developer owns repeatable fixtures, delivery logs, message IDs, and fixes to payload or identity. The lifecycle operator owns expected qualification, timing, content state, goal exits, and suppression outcomes. Run the first end-to-end test together. A green HTTP response is not enough; success includes the intended customer state and the absence of unintended sends.

**Use a dedicated source for API tests** The workflow Dry run skips email delivery and stays outside live goal results. Events posted to the API can affect active workflows. Use a dedicated staging source and controlled recipients for producer tests.

## Build a safe end-to-end test

[Help section](https://www.attunemail.com/docs/testing-events#safe-testing)

Create test cases before clicking the journey test control. Include a customer who should enter, one who should fail a property condition, one who is suppressed, and one who reaches the goal before a delayed action. Use realistic but non-sensitive values and a unique messageId for each logical event. Keep environment names visible in connection labels and test addresses.

For a workflow test, save the event workflow and select Test workflow. Choose an event source and a controlled person, select Run without sending, then open View runs. Wait steps remain scheduled. Check the condition decisions and confirm any email step is skipped with test_event. Use an isolated staging workflow and controlled recipient for separate live-style goal-exit tests.

1. **Prove identity** Resolve the durable user ID and controlled email to exactly one expected customer history.
2. **Prove qualification** Send matching and non-matching payloads and record why each customer did or did not enter.
3. **Prove suppression** Confirm an ineligible customer stays unsent even when the behavioral trigger matches.
4. **Prove the goal** Reach the goal before a later action and confirm the journey exits in time.
5. **Prove idempotency** Repeat one messageId and confirm acknowledgement without duplicate activity.

## Inspect and replay with side effects in mind

[Help section](https://www.attunemail.com/docs/testing-events#inspection-replay)

The event ledger joins the source, message ID, resolved customer, event and properties, processing state, and journey evaluations. Start diagnosis there rather than resending blindly. Search by producer message ID or customer ID, confirm the connection and environment, compare the schema with the trigger, and note which journeys evaluated, enrolled, exited, or declined the event.

In Workflows → Events, Replay as new event runs the event through workflow evaluation again. Use it after correcting the problem and checking prior sends, re-entry rules, goals, and suppression. Repeating a producer request with the same ID exercises deduplication. Use the failed receipt retry control when available to retry processing the original receipt.

| Inspect | Question to answer | Evidence to keep |
| --- | --- | --- |
| Source and message ID | Did the expected producer emit the logical event? | Producer request ID and acceptance batchId |
| Customer | Did identifiers resolve to the intended person? | User, anonymous, alias, and email linkage |
| Properties | Do names, values, and types match conditions? | Observed schema and safe payload excerpt |
| Journey evaluation | Why did entry, exit, or suppression occur? | Timeline decision and journey version |
| Prior side effects | Could replay duplicate an action? | Send, task, wait, and goal states |

## Troubleshoot rejected or missing events

[Help section](https://www.attunemail.com/docs/testing-events#troubleshooting)

For an HTTP rejection, keep the status and safe error code beside the producer request ID. INVALID_JSON means serialization or Content-Type is wrong. INVALID_EVENT or INVALID_BATCH means fields or message shapes do not satisfy the live schema. UNAUTHORIZED points to connection, environment, or rotation. PAYLOAD_TOO_LARGE requires splitting or reducing the body. RATE_LIMITED requires honoring Retry-After and investigating loops. INGESTION_UNAVAILABLE is transient and can be retried with backoff and the same messageId.

If the request was accepted but the event is not visible, confirm the accepted and duplicate counts, wait for asynchronous processing, check that you are viewing the same environment, and search by the exact message or customer ID. Provider events without a resolvable customer can be retained for diagnosis while never starting a journey. A paused or rotated connection changes what new deliveries can authenticate.

| Status | Likely cause | Resolution |
| --- | --- | --- |
| 400 | Malformed JSON or invalid message contract | Validate against the generated operation schema |
| 401 | Missing, rotated, inactive, or wrong-environment credential | Correct the connection or rotate |
| 413 | Endpoint body limit exceeded | Split the batch or remove unnecessary data |
| 429 | Workspace safety limit reached | Honor Retry-After and stop accidental loops |
| 503 | Temporary acceptance failure | Retry with capped backoff and the same messageId |

## Diagnose enrollment and send failures

[Help section](https://www.attunemail.com/docs/testing-events#enrollment-failures)

When an event exists but no journey enrolled, check journey status, the exact event name, property types, the selected environment, unresolved identity, conditions, current enrollment, re-entry policy, and whether the goal was already reached. Record the declined reason from the timeline. Avoid weakening a condition until you have compared the incoming contract with the intended audience rule.

When a journey enrolled but email did not send, check waits and schedules, goal exits, unsubscribe, complaint, bounce, consent and suppression state, sender verification, content review, and workspace readiness controls. These are independent gates. Correct the gate that actually blocked the action; do not manufacture a second trigger event to bypass an intentional safety decision.

- Draft or paused journey
- Event name or property type differs from the trigger
- Customer is already enrolled or cannot re-enter
- Customer already reached the journey goal
- Identity cannot resolve to a customer
- Consent, suppression, sender, schedule, or review state blocks the action

## Promote one proven path to production

[Help section](https://www.attunemail.com/docs/testing-events#production-promotion)

Create a production connection and credential rather than reusing staging. Recheck the observed production schema because test and live provider payloads can differ. Activate one narrowly scoped journey, establish expected event and enrollment volumes, and monitor accepted, duplicate, rejected, failed, enrolled, exited, and suppressed outcomes. Keep a rollback owner and a clear pause condition.

Save the test cases, message IDs, screenshots or exported timelines, and release decision with the event contract. Re-run them after producer, schema, identity, consent, journey, or sender changes. Once the journey is proven, the next guide turns explicit visitor intent into managed form submissions, hosted landing pages, experiments, and consent-aware welcome behavior.
