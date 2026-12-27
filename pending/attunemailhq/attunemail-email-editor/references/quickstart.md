# Send your first customer event

Connect a test event source, send identify and track requests, and inspect the result before using live customer data.

[Open the current guide](https://www.attunemail.com/docs/quickstart)

## Outcome, prerequisites, and ownership

[Help section](https://www.attunemail.com/docs/quickstart#outcome-prerequisites)

By the end of this guide, your team will have one controlled customer, one accepted event, and enough evidence to explain how that signal would reach a journey. This is deliberately a thin vertical slice. It proves credentials, payload shape, identity, processing, and inspection before a real audience or active journey is involved.

The developer owns the server-side connection, secret storage, identifiers, event payload, and request logs. The lifecycle operator owns the event meaning, the draft journey trigger, the expected goal, and the verification record. Work together for the first event so the contract is agreed in observable behavior rather than handed over as a field list.

- An AttuneMail workspace and access to Workflows → Events → Received events
- A Segment-compatible server event connection created for a staging or test environment
- The one-time write key stored in a server-side secret manager
- A durable application user ID and an email address controlled by your team
- A proposed business event such as trial.activated with one or two useful properties

**Keep the write key off public clients** A connection write key is a credential. Never place it in browser JavaScript, a mobile binary, analytics tags, screenshots, tickets, or source control. Rotate the connection immediately if it is exposed.

## Understand the system model

[Help section](https://www.attunemail.com/docs/quickstart#system-model)

AttuneMail starts with evidence. A connection authenticates and labels the producer. An event records an immutable fact about a customer. Identity resolution connects source-scoped user, anonymous, group, and alias identifiers to one customer history. A journey evaluates that history against a trigger, conditions, waits, goals, suppression, and sender readiness. Only then can an eligible message be prepared or sent.

That separation matters operationally. Receiving an event does not prove marketing consent, enrolling in a journey does not guarantee an immediate send, and verifying a sending domain does not approve a customer or a message. When diagnosing behavior, move through those boundaries in order: acceptance, processing, identity, qualification, consent, journey state, and delivery readiness.

| Object | What it establishes | Practical rule |
| --- | --- | --- |
| Connection | The authenticated source and environment | Use separate staging and production connections |
| Event | Evidence that something happened | Use stable names and message IDs |
| Customer | Resolved identifiers, traits, activity, and consent | Prefer your durable application user ID |
| Journey | Trigger, decisions, waits, actions, and exits | Define the goal before activation |
| Sending identity | The authenticated From domain and address | Verify it before production testing |

## Create an isolated server connection

[Help section](https://www.attunemail.com/docs/quickstart#create-connection)

Open Workflows → Event sources → New event source. Select Segment-compatible server source under Integration, enter a source name, and choose Create source. Name it for the system and environment, for example Web app · Staging. The name appears in inspection and operational views, so it should describe lineage long after the original implementer has moved on.

Copy the one-time write key and store it with your application secrets. AttuneMail stores only a protected representation and cannot display the original again. If it is lost, open the connection menu and choose Rotate credentials; the old key stops working immediately and the replacement is shown once. Use https://www.attunemail.com/v1 as your base URL. Choose HTTP Basic auth, enter the write key as the username and leave the password empty. Do not reuse the production connection for local testing.

1. **Create the staging source** Choose the Segment-compatible server source and use an environment-specific name.
2. **Store the credential** Save the write key as ATTUNEMAIL_WRITE_KEY in your server-side secret manager, not a checked-in environment file.
3. **Record ownership** Document which service emits events, who rotates the key, and which lifecycle owner reviews schema changes.

## Identify a customer and send the first event

[Help section](https://www.attunemail.com/docs/quickstart#send-event)

Send an identify message before or alongside the first track message. Identify connects your durable user ID to traits such as a permissioned email address; track records the business fact. The batch endpoint accepts mixed Segment-style messages, which lets the first test demonstrate both identity and behavior in one authenticated request.

Give every message a producer-generated messageId and retain it across retries. Use an identifier that is unique for the logical event, not for the HTTP attempt. A repeated messageId is treated as a duplicate, so a timeout can be retried safely without manufacturing a second customer action.

## Verify the whole signal path

[Help section](https://www.attunemail.com/docs/quickstart#verify)

First verify the HTTP response. A successful Segment-compatible batch reports success, a batchId, the number received, and the number recognized as duplicates. Write those values beside your producer request ID in structured logs. An accepted response proves durable intake, but processing and journey decisions remain asynchronous and should be checked in the event ledger.

Open Events and search for the controlled user or message ID. Confirm the expected connection, event name, property types, resolved customer, and processing status. The lifecycle operator should then attach the event to a draft journey and use the built-in test controls. Send the planned goal event as well, because a journey is not validated until entry and exit behavior are both understood.

1. **Confirm acceptance** Retain the status, batchId, received count, and duplicate count with the producer log.
2. **Inspect processing** Confirm source, message ID, customer, event, properties, and the final processing state.
3. **Test qualification** Use a draft journey and a controlled customer to prove the trigger and every condition.
4. **Test the goal** Send the goal event and verify that the customer exits before a later action can run.

## Handoff and production checklist

[Help section](https://www.attunemail.com/docs/quickstart#production-handoff)

Before production, write down the event owner, schema, identity rule, consent interpretation, expected volume, retry policy, and the journeys that consume it. Create a separate production connection and credential rather than renaming the staging source. Start with one narrow journey and monitor accepted, rejected, failed, enrolled, exited, and suppressed outcomes before expanding traffic.

The next guide turns this successful slice into a durable event catalog. It explains how to name behavior, keep properties useful, resolve anonymous and known identifiers, attach account context, and prevent consent from being inferred from ordinary product activity.
