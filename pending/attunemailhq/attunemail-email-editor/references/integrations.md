# Connect a source or start with a CSV

Start with a CRM export or an available configured connection. For product events, follow the provider-specific setup below.

[Open the current guide](https://www.attunemail.com/docs/integrations)

## Start with a CRM export

[Help section](https://www.attunemail.com/docs/integrations#crm-imports)

For your first audit, export the supported contacts, companies, or deals from your existing CRM. Keep source IDs, owner information, relevant activity, and contact permission states where available.

Create an AttuneMail workspace and import the supported files. Review field mappings and missing information before acting on a finding. HubSpot and Pipedrive data can be brought in through supported exports; use a configured CRM connection when it is available in your workspace.

Use Settings → Connected accounts to review the available mailbox integrations. Read and reply to synced support conversations in Inbox. Reply insights requires connected email history or configured reply events. Review marketing permission separately from CRM and mailbox data.

## Outcome, prerequisites, and source ownership

[Help section](https://www.attunemail.com/docs/integrations#outcome-prerequisites)

By the end of this guide, each important source will have an isolated AttuneMail connection, a documented event mapping, and a controlled test proving identity and processing. Bring the event catalog from the previous guide, administrator access to the source, a staging environment, and test customers whose inboxes and records your team controls.

The developer or source administrator owns endpoint configuration, payload integrity, secrets, retries, and cutover. The lifecycle operator owns which provider events are useful, their canonical meaning, and the journeys allowed to consume them. Native connections normalize trusted provider payloads; the Segment-compatible API is the flexible path for application facts and event gateways.

| Source | Choose it when | Identity to verify |
| --- | --- | --- |
| Segment or RudderStack | A trusted server pipeline already emits Segment-style calls | userId, anonymousId, groupId, and aliases |
| Stripe | Billing outcomes originate in Stripe | Stripe customer ID and customer email when present |
| Clerk | Account lifecycle originates in Clerk | Clerk user ID and primary email |
| Supabase | Database changes are the required source of record | Explicit row ID and email fields in the table record |

## Connect Segment or RudderStack

[Help section](https://www.attunemail.com/docs/integrations#segment-rudderstack)

In Workflows → Event sources, create a Segment-compatible server source. Save its one-time write key in your server’s ATTUNEMAIL_WRITE_KEY environment variable. In the Segment or RudderStack Node.js SDK, set the host to https://www.attunemail.com and the batch path to /v1/batch. Both clients send batches to https://www.attunemail.com/v1/batch. Supported calls include track, identify, group, alias, page, and screen.

Preserve the producer's original messageId during forwarding and retries. For a gradual cutover, mirror a narrow, non-sensitive event set into a staging connection, compare accepted counts and observed schemas, then verify anonymous-to-known identity. Create a distinct production connection before moving live traffic. Dual delivery is safest when both destinations receive the same logical message ID.

## Connect Stripe billing events

[Help section](https://www.attunemail.com/docs/integrations#stripe)

In Workflows → Event sources → New event source, select Stripe native webhook. Choose Create source and copy the native webhook URL shown once. Treat the URL as a secret. In Stripe, add that exact destination and subscribe only to billing events used by a journey or goal. Begin in Stripe test mode. Do not wrap the body, add a custom schema, or infer marketing consent from checkout; the native route expects the provider payload and performs the provider-specific normalization.

Stripe event types become stripe.{event.type}. The Stripe event ID supplies idempotency. AttuneMail uses data.object.customer as an external customer identifier when present and considers customer_email or email fields for identity traits. Verify the mapping with checkout completion, subscription update, and payment failure examples before deciding which event is a trigger versus a diagnostic signal.

1. **Separate test and live mode** Use different AttuneMail connections so test billing records cannot enroll production customers.
2. **Select a narrow event set** Subscribe to lifecycle facts you have defined, not every Stripe event available.
3. **Inspect identity** Confirm the Stripe customer and email resolve to the intended controlled customer.
4. **Prove consent remains independent** Confirm a payment event can be observed while a suppressed customer remains ineligible to send.

## Connect Clerk account events

[Help section](https://www.attunemail.com/docs/integrations#clerk)

In Workflows → Event sources → New event source, select Clerk native webhook and choose Create source. Copy the one-time URL into Clerk as a webhook endpoint and treat it as a secret. Select only user or session events that represent a documented lifecycle fact. Send the untouched Clerk body. Event types become clerk.{event.type}; AttuneMail prefers the svix-id header, then a payload ID, then a stable payload hash to identify a repeated delivery.

When present, the user ID and primary email are extracted from data. Test with a non-production account and compare the resolved customer to your application user ID strategy. clerk.user.created can start account onboarding, but it should not serve as proof of marketing permission. Choose a product outcome such as onboarding.completed as the journey goal so onboarding stops when value is reached.

**Keep the provider payload intact** The native endpoint owns normalization. A proxy may forward the request, but it should not wrap or rename fields unless your team switches to the documented Segment-compatible contract.

## Connect Supabase database changes

[Help section](https://www.attunemail.com/docs/integrations#supabase)

In Workflows → Event sources → New event source, select Supabase native webhook and choose Create source. Use the one-time URL as the destination for the relevant Supabase Database Webhook and treat it as a secret. Send the native insert, update, or delete payload to the one-time URL. Names normalize to supabase.{schema}.{table}.{operation}, which makes the database lineage explicit. Restrict the webhook rather than streaming unrelated or sensitive tables.

AttuneMail examines record or old_record fields for likely IDs and email values, but implicit extraction is not a substitute for a reviewed model. Confirm which row represents the person, which represents an account, and whether an update is meaningful enough to emit. Database changes can be noisy; prefer a purpose-built outbox or view when a raw row update would create repeated or ambiguous lifecycle events.

## Validate, cut over, and troubleshoot

[Help section](https://www.attunemail.com/docs/integrations#cutover-troubleshooting)

For every connection, record its environment, source administrator, credential or URL rotation procedure, subscribed events, identity extraction, consent interpretation, expected volume, and consuming journeys. Send controlled examples, inspect source lineage and observed schemas, repeat a delivery to prove idempotency, and verify an unresolved identity is retained for diagnosis without starting a journey.

If a provider reports success but no usable event appears, compare environments, inspect the exact destination, search by provider event ID, and check whether identity could be resolved. A rotated or paused connection rejects new deliveries. An accepted provider payload can still fail normalization if required structure is missing. Keep the source's delivery log and AttuneMail processing record together during incident review.

The API reference covers customer events, contact sync, live workspace keys and MCP tools for AI agents.
