# Design events, identity, and consent

Choose event names, link events to the right customer, and keep product activity separate from email permission.

[Open the current guide](https://www.attunemail.com/docs/events)

## Outcome, prerequisites, and ownership

[Help section](https://www.attunemail.com/docs/events#outcome-prerequisites)

This guide produces a small, governed event catalog that a developer can implement and a lifecycle operator can use without reverse-engineering product code. Begin after the quickstart has proved one staging connection. Bring a list of lifecycle moments, your application identifiers, the existing consent model, and one proposed journey goal.

The lifecycle operator owns the business meaning of each event and the conditions that consume it. The developer owns where the fact is created, identifier stability, serialization, and backward compatibility. Consent policy is shared with the appropriate legal or privacy owner. A catalog is ready only when those responsibilities agree on examples and failure behavior.

## Name business facts, not interface clicks

[Help section](https://www.attunemail.com/docs/events#event-catalog)

A durable event describes a fact the business will still recognize after the interface changes. Prefer trial.activated, onboarding.completed, report.exported, or subscription.cancelled over clicked_blue_button. Use a consistent vocabulary, keep the meaning stable, and create a new event when the meaning changes. Do not embed customer data, plan names, or experiment variants in the event name; those belong in properties.

Start with the trigger and goal events for one journey instead of inventorying every click. Write a one-sentence definition, identify the system of record, and state when the event must not be emitted. Event names accept letters, numbers, dots, underscores, spaces, and hyphens and may be up to 120 characters, but a shorter dot-separated convention is easier to search and govern.

| Event | Definition | Primary owner | Typical consumer |
| --- | --- | --- | --- |
| trial.activated | A workspace gains an active trial once | Billing service | Trial onboarding journey |
| onboarding.completed | The required setup checklist is complete | Application service | Onboarding goal and exit |
| subscription.cancelled | A subscription enters cancelled state | Billing source | Retention journey |
| form.submitted | A managed form accepts a valid submission | AttuneMail hosted forms | Welcome or lead-routing flow |

## Keep properties useful and compatible

[Help section](https://www.attunemail.com/docs/events#properties)

Properties explain an event and qualify automation. Send values that support segmentation, personalization, debugging, or goals, rather than copying an entire domain object. Stable scalar fields are easiest to operate. Include source time when delayed delivery matters, but do not replace the original business time with the retry time. AttuneMail accepts a properties object up to 50,000 serialized JSON characters.

Treat an observed schema as a contract. A silent change from plan: growth to a nested plan object can stop an existing condition from matching even though requests continue to succeed. Introduce a new field, update consumers, compare results, and then retire the old field. Avoid raw URLs with sensitive query strings, access tokens, free-form secrets, or data that no lifecycle use case requires.

## Resolve identity, aliases, and groups

[Help section](https://www.attunemail.com/docs/events#identity)

Prefer your durable application user ID whenever it exists. An anonymousId is useful before signup; identify connects a known user to traits such as email; alias records an intentional identifier transition; and group attaches company or account context. User and anonymous identifiers may be up to 255 characters. Keep them opaque and stable rather than using an email address that can change.

An alias should describe a real transition, not compensate for inconsistent identifiers. Preserve the anonymous ID through signup, then send alias or identify according to the producer flow and confirm the histories converge on the intended customer. For B2B programs, use group for account traits while keeping person-level consent and suppression on the customer. A company relationship does not make every employee eligible to receive email.

1. **Choose the primary ID** Use the durable application or billing customer ID shared by the systems that produce lifecycle facts.
2. **Carry anonymous context** Retain anonymousId until a known user is established so pre-signup behavior is not stranded.
3. **Record deliberate transitions** Use alias for a real old-to-new identifier transition, and verify both histories resolve once.
4. **Attach account context** Use groupId and group traits for company-level qualification without replacing the person identity.

**Identity merges have consequences** Before changing identifier rules, test controlled customers and inspect their full histories. A mistaken merge can qualify the wrong person and is harder to unwind than a rejected event.

## Keep consent separate from observation

[Help section](https://www.attunemail.com/docs/events#consent)

An accepted event proves that AttuneMail observed a fact. It does not prove permission to send marketing email. Signup, purchase, authentication, and product activity can inform a journey while consent, unsubscribe, complaint, bounce, and suppression state independently determine eligibility. Model the lawful basis and permission evidence explicitly for each communication category and jurisdiction relevant to your program.

When consent changes, record the source, timestamp, policy or disclosure version, and relevant scope. Hosted forms can create permission evidence because the form owns the disclosure and confirmation behavior. Native billing or authentication webhooks should never be treated as marketing opt-in. Operational email may have a different basis, but it still needs an approved purpose and suppression handling.

| Signal | What it can establish | What it cannot establish alone |
| --- | --- | --- |
| form.submitted | A documented form interaction and submitted fields | Confirmed permission unless the configured consent flow proves it |
| stripe.checkout.session.completed | A billing outcome | Marketing consent |
| clerk.user.created | An account exists | Eligibility for promotional email |
| unsubscribe or complaint | A suppression requirement | Permission for another campaign category without explicit policy |

## Validate the catalog and govern changes

[Help section](https://www.attunemail.com/docs/events#governance-verification)

For every event, test the happy path, a missing optional property, a duplicate messageId, an anonymous-to-known transition, and a customer who must be suppressed. In the observed schema, compare names and types with the written contract. In a draft journey, prove both qualification and non-qualification, then send the goal event and confirm the exit happens before later actions.

Publish the catalog beside application release notes. Require review when an event name, identifier, property type, consent interpretation, or source of record changes. Track a producer owner and a lifecycle owner so schema warnings have somewhere to go. The next guide connects Segment-compatible gateways and native Stripe, Clerk, and Supabase sources to this shared model.
