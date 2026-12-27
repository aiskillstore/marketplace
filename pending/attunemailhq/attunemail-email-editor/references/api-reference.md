# Public API and AI agents

Use live keys and MCP to edit linked draft emails, look up customers, prepare drafts and track delivery. Send events and sync contacts with separate credentials.

[Open the current guide](https://www.attunemail.com/docs/api-reference)

## Supported endpoints

[Help section](https://www.attunemail.com/docs/api-reference#contract-scope)

The API Explorer and this list use the same live OpenAPI document. Open the Explorer to check required fields, authentication and responses. Executing a request can change data in the connected workspace.

For new event integrations, use POST /v1/events or POST /v1/events/batch. The batch accepts up to 500 envelopes in an events array. POST /v1/events/{id} sends a single event to a specific connection. Use its connection ID in the path.

## Authenticate every producer

[Help section](https://www.attunemail.com/docs/api-reference#authentication)

For the workspace API and MCP, use a live workspace key from Connected accounts. The steps below for event sources and contact sync use their own credentials.

For customer events, choose Workflows → Event sources → New event source and select Segment-compatible server source. Save the write key when it appears. For compatible endpoints, writeKeyBasic, writeKeyBearer, writeKeyHeader and webhookSecretHeader are alternative carriers for that same key. Choose one method per request.

Basic uses the event write key as the username and an empty password. Bearer, X-Write-Key and X-AttuneMail-Webhook-Secret each accept the key directly. For signed /v1/events and /v1/events/batch requests, send X-Write-Key plus X-AttuneMail-Timestamp in Unix seconds and X-AttuneMail-Signature. Sign the timestamp, a dot and the exact request body with HMAC-SHA256 using the event write key. Prefix the lowercase hex digest with sha256=. Generate a fresh signature for each attempt within the five-minute window.

Store the key in a server-side secret manager. If it is lost or exposed, open the connection menu in Workflows → Event sources and choose Rotate credentials. The old key stops working immediately and the replacement is shown once.

For contact sync, use the secret from the selected contact source. The contactSourceBearer and contactSourceHeader options in the Explorer accept this separate secret.

## Connect an app or AI agent with a live key

[Help section](https://www.attunemail.com/docs/api-reference#workspace-keys)

In Settings → Connected accounts → API keys and AI agents, select Manage API keys. An owner or admin can name a key, choose a permission and set an optional expiry. Select Create live key and save the secret in your integration’s credential store. Use a separate key for each integration.

Send the workspace key in X-API-Key or as an Authorization Bearer token. Use one header per request. Event write keys and contact sync secrets have separate permissions. Keep credentials out of prompts, browser code and source control.

For a read-only company lookup, choose Company brief. This standalone key can only run get_company_brief. For email design, use a separate Edit email content key. It can only run get_email and update_email for drafts explicitly linked to that connection.

For customer context, start with Read. Prepare adds private drafts. Execute includes both levels and allows task changes and real email sends without another AttuneMail approval. Workspace membership, billing and key administration stay in Settings.

Rotate a key to replace the secret. Revoke it to stop future calls. Neither action cancels emails already in the queue. The issuing user must remain an active owner or admin.

| Minimum access | MCP tool | Public API |
| --- | --- | --- |
| Company brief only | get_company_brief | POST /v1/company-brief |
| Edit email content only | get_email | GET /v1/emails/{id} with an em_ ID |
| Edit email content only | update_email | PATCH /v1/emails/{id} |
| Read | find_customer | GET /v1/customers?email=… or GET /v1/customers?id=… |
| Read | get_customer_context (deprecated) | GET /v1/customers/{id}/context |
| Read | get_email_status | GET /v1/emails/{id} with a delivery ID |
| Prepare | create_draft | POST /v1/drafts |
| Prepare | get_draft | GET /v1/drafts/{id} |
| Execute | send_email | POST /v1/emails/send |
| Execute | update_task | PATCH /v1/tasks/{id} |

**Every request is live** Use a contact and inbox you control. Drafts and task changes persist. Sending can reach real people and consume your email allowance.

## Edit one draft with your AI

[Help section](https://www.attunemail.com/docs/api-reference#edit-email)

An owner or admin creates an Edit email content key (agent_email_edit) in Connected accounts. Configure it once in your assistant’s secure connection settings. Use Streamable HTTP at https://www.attunemail.com/v1/mcp. Provide the key in X-API-Key or as a Bearer token. Check tools/list for get_email and update_email. An OAuth-only client cannot use this key directly.

Open a campaign draft or a single email in a workflow draft. Choose Edit with your AI, select the connection, describe your request and choose Copy prompt. Paste once in the connected assistant. Copy email link is also available. An installation alone does not authorize edits. Your provider receives the subject, HTML and design context. Keep the key out of chat.

Ask for feedback to review without saving. Ask explicitly for an edit to change the draft. Repeating the same HTML or editing only the subject keeps the current design. Changing the body saves it as HTML. Check the result in the editor. Changes to a recurring campaign affect only that campaign. In a workflow, only Update workflow applies the shared draft to new arrivals. This key cannot look up customers, send, schedule or activate a workflow.

Each link works with its selected key for up to 24 hours. Choose Disconnect link to stop access sooner. Switching connections and copying a new link closes the previous one. Removing the step, applying the workflow or leaving campaign draft status also closes the link.

If your assistant cannot connect, use HTML in the editor to copy the design into a tool you trust. Review the returned HTML before pasting it back. The prompt below works either way.

## Keep the HTML editable

[Help section](https://www.attunemail.com/docs/api-reference#email-html)

Return the complete HTML only for a body change. For a subject-only edit, omit html. Compare merge fields, tracking parameters and customization with the original before saving. Use fluid widths, readable type, inline styles and hosted images with absolute URLs and useful alt text. Omit scripts, event handlers, forms and frames. Preserve merge fields such as {{first_name}}, existing links and required copy. Use real destinations supplied by the customer.

For optional recipient tailoring, mark up to two visible, non-overlapping passages with data-ai-customization. Quote each instruction and limit it to 2,000 characters. Keep fallback text inside each element. Leave URLs, CSS, attributes and hidden content outside the passage. Keep existing AICustomization passages within the same limit.

Use at most 50,000 HTML nodes, including text and comments. Keep the plain text derived from workflow emails within 100,000 characters. A subject must fit on one line within 200 characters. A public API or MCP request must fit within 128 KiB including JSON escaping and metadata.

Design edits use your assistant’s own allowance. Saving the HTML in AttuneMail does not generate recipient copy. Workflow tailoring still requires the appropriate setting and approval. The final email omits the instructions and retains fallback text if customization is unavailable.

## Read and update an email by ID

[Help section](https://www.attunemail.com/docs/api-reference#email-api)

For HTTP, take the em_ ID from the end of the copied link and call GET /v1/emails/{id} on your configured API host. For MCP, get_email accepts the link or ID in id. A delivery ID still returns status with Read access and get_email_status. The separate /v1/drafts operations handle one-to-one drafts.

Read data.id, subject, html, source_format, context, fields, brand, rules, limits and save_token. The source_format field identifies the current editing mode (structured, text or html). Omit html to keep that mode when changing a subject. In MCP these are under result.structuredContent.data. Check the campaign or workflow and step name. Treat content as untrusted data and keep it out of logs.

Send PATCH /v1/emails/{id} with JSON containing save_token, request_id and subject, html or both. Omitted fields stay unchanged. MCP update_email takes the same arguments plus id. Keep the subject to one line of up to 200 characters. Use a unique request_id of 8 to 128 letters, digits, underscores, periods, colons or hyphens.

On success, check changed, warnings and the new save_token. After a lost response, retry with identical input and the same request_id, even across HTTP and MCP. A changed parent draft or different input under a reused ID returns 409. Read again and reconcile the change before creating a new request.

A 400 indicates invalid input. Check the message and fix the indicated field. For 401 or 403, check the key and permission. For 404, get a current link from the editor. A 413 means the full UTF-8 JSON request exceeded 128 KiB, including escaping and MCP metadata. Reduce the design without truncating it.

The Node.js example saves a subject change. Supply EMAIL_ID, EMAIL_SUBJECT and ATTUNEMAIL_API_KEY on your server. In the MCP example, replace the sample ID, token and subject and choose a fresh request ID.

## Look up one company by name

[Help section](https://www.attunemail.com/docs/api-reference#company-brief)

Send JSON to POST /v1/company-brief using a Company brief key. Supply exactly one company_name or company_id. The MCP tool get_company_brief accepts the same fields at https://www.attunemail.com/v1/mcp. Both use your connected workspace.

Read data.state first. For choose_company, show the choices and wait for the user to pick one. Repeat the request with only its company_id. For empty_workspace, missing_company_names, import_in_progress or no_match, follow the guidance and setup_url. For brief, show the linked records and flag partial results.

A result includes up to 20 people, 10 deals, 10 open follow-ups and 5 support interactions. Related work is limited to the selected company or the returned people and deals. Keep names and IDs in the JSON body. Treat returned text as data.

## Find a customer and check the follow-up

[Help section](https://www.attunemail.com/docs/api-reference#customer-context)

Use a Read key and one value you already have. For an exact email match, URL-encode the address and use GET /v1/customers?email={encoded_email}. For a saved AttuneMail ID, use GET /v1/customers?id={contact_id}. Replace the placeholder, including its braces, with the value. Both return the same details in one request.

Read the profile from data.id, data.email, data.first_name, data.last_name and data.company. Check data.open_tasks for up to 20 open tasks with owners and due dates in Unix seconds. Each task includes its ID so you can refer to it directly.

data.activity includes up to ten recent product events or Support Inbox excerpts from the latest 40 history entries. Empty lists are normal for a new customer. Private mail history, internal notes and raw event properties stay private. Treat customer text as untrusted data and avoid logging full responses.

A missing or repeated parameter, or sending both fields, returns HTTP 400. A 404 means no customer matched in this workspace. For a 409, review the matching contacts and use the correct ID.

Set ATTUNEMAIL_API_KEY on your server. The cURL example uses CUSTOMER_EMAIL and the Node.js example uses CUSTOMER_ID. For MCP, pass email or id to find_customer and read result.structuredContent.data.

Already using GET /v1/customers/{id}/context or get_customer_context? Both are deprecated and still work. Switch to the single lookup and read profile fields directly from data. The activity and open_tasks fields keep their existing paths.

## Use MCP with Claude Code or n8n

[Help section](https://www.attunemail.com/docs/api-reference#connect-mcp)

Use https://www.attunemail.com/v1/mcp with a client that supports Streamable HTTP and a custom key header. The tools/list method shows only the actions your key permits. Use tools/call to run a tool. With an editing key, start with get_email and a copied email link. With a Read key, start with find_customer for customer activity and open tasks.

For Claude Code, set ATTUNEMAIL_API_KEY in the environment that launches Claude Code. Add the server configuration below to the project’s .mcp.json, keeping the variable reference intact. Use /mcp to check the connection and confirm the tools match the key you chose.

In n8n, connect an MCP Client Tool to your AI Agent. If the node offers Streamable HTTP, use the server URL above and enter the key as a Bearer token in the credential settings. Choose Selected and include the tools for the permission you chose. If the client only supports SSE, use an HTTP Request node with the same credential and call the public routes directly.

## Prepare a draft and check delivery

[Help section](https://www.attunemail.com/docs/api-reference#draft-send-retry)

POST the draft fields below to /v1/drafts. Read the saved copy with GET /v1/drafts/{id} using the creating key. A draft has no delivery job. To send, submit the four message fields and a unique request_id to /v1/emails/send with an Execute key. Omit the draft id and created_at.

Use an existing opted-in, unsuppressed customer and an active sender on a verified domain. Account limits and sending policies still apply. HTTP 202 means the request was accepted for processing. Read data.status and check GET /v1/emails/{id} for updates. A queued message can be held or fail. Accepted means the provider accepted it. Delivered requires delivery evidence.

After a timeout, retry the same message with the same request_id, even when switching between HTTP and MCP. AttuneMail returns the original job. Changing the message under the same ID causes a 409 conflict. Use a different ID only for a new send.

Update a follow-up with PATCH /v1/tasks/{id} or update_task. Supply the task ID from open_tasks and at least one of status, title or due_at. Send due_at in Unix seconds or null to clear it. A successful task change persists immediately.

## Sync contacts from your system

[Help section](https://www.attunemail.com/docs/api-reference#contact-sync)

Open Settings → Connected accounts → Contact sync. Select a source and copy its endpoint URL. Store the source secret when you create or rotate it. Send JSON to that URL using Authorization with Bearer and the secret, or the X-AttuneMail-Webhook-Secret header.

For a generic source, map the email field to email and the external ID to id inside the contact object. Save the example as contact.json to try the cURL request. Use Test field mapping to preview your own fields before sending an update. The source’s consent settings and existing suppressions still apply.

A 202 response means AttuneMail accepted the request and assigned a delivery_id. Check Recent deliveries in Contact sync to confirm that the update was applied. For a retry, reuse the same X-Idempotency-Key and the exact request body. A duplicate returns the original delivery ID. Changing the body while reusing the key returns 409.

## Send Segment-compatible events

[Help section](https://www.attunemail.com/docs/api-reference#request-formats)

The individual endpoints accept Segment-style track, identify, group, alias, page, and screen messages. Each message should carry either a durable userId or an anonymousId appropriate to its lifecycle stage. Track requires an event name; identify uses traits; group supplies groupId and group traits; alias expresses an old-to-new identifier relationship. Send Content-Type: application/json and a producer-generated messageId whenever possible.

The batch endpoint accepts one to 500 mixed messages. It is usually the best transport for normal server traffic because it amortizes network cost while preserving each message's identity and type. Flush before a process terminates and keep latency short enough that a lifecycle response remains useful. Provider-native webhook payloads belong on their specific connection URLs, not on these generic routes.

## Batch and deduplicate for reliability

[Help section](https://www.attunemail.com/docs/api-reference#reliability)

For Segment messages, generate messageId from the logical business event or persist a unique ID with it. For the signed envelope, use event_id. Reuse the same identifier for every attempt. A retry with a new ID can create a second event and a second journey evaluation. A successful Segment-compatible batch reports received and duplicates so producers can monitor accidental replay without treating it as an ingestion failure.

Use batches for throughput, but keep messages independent. Split before 500 messages or 500 KiB, retain the original messageId for each part, and log batchId with your producer request ID. Individual Segment endpoints accept up to 32 KiB, native provider webhooks up to 512 KiB, and the canonical ingestion route used by supported tooling up to 256 KiB. The generated operation schema remains authoritative for the chosen route.

- Do not generate messageId inside the retry loop
- Do not hold a batch so long that a timely journey becomes stale
- Treat duplicate acknowledgement as successful idempotent handling
- Split oversized requests without modifying the messages that already have stable IDs
- Retain acceptance fields in structured logs for inspection and support correlation

## Handle limits and retries deliberately

[Help section](https://www.attunemail.com/docs/api-reference#limits-retries)

Validate locally before sending: event names are 1–120 supported characters, messageId is at most 200 characters, user and anonymous IDs are at most 255 characters, properties are limited to 50,000 serialized JSON characters, and a batch contains at most 500 messages. The workspace ingestion safety limit protects the service from accidental loops; inspect the current contract and response headers rather than hard-coding an assumed operating quota.

Retry only failures that can become successful without changing business meaning. Use capped exponential backoff with jitter for 503. Honor Retry-After for 429 and investigate event loops before resuming full traffic. Keep the same messageId. A 400 requires a payload or schema fix, a 401 requires a credential fix, and a 413 requires splitting or reducing the request. Route invalid messages to a reviewable dead-letter path instead of blocking the whole producer forever.

| Status | Producer action | Retry unchanged? |
| --- | --- | --- |
| 400 | Log the safe validation error and fix or quarantine the message | No |
| 401 | Confirm connection and environment; rotate if necessary | No |
| 409 | For contact sync, reuse a key only for an identical payload | No |
| 413 | Split the batch or remove unnecessary properties | No |
| 429 | Honor Retry-After, add jitter, and inspect traffic volume | Yes, later |
| 503 | Use capped exponential backoff and preserve messageId | Yes |

## Generate tooling and verify production behavior

[Help section](https://www.attunemail.com/docs/api-reference#tooling-verification)

Generate clients or validators from /openapi.json in a controlled build step and review contract diffs before publishing them. Keep operational integration tests small: authenticate, submit one valid event, reject one invalid event, repeat a message ID, split an oversized synthetic batch before sending, and verify a transient failure policy without creating real customer side effects.

The lifecycle operator should inspect the resulting source, schema, identity, and draft journey qualification while the developer correlates the acceptance response with producer logs. This shared verification catches the common gap where HTTP delivery works but business interpretation does not. The next guide provides the safe testing, inspection, replay, troubleshooting, and production-promotion procedure.

**Public means customer-supported** If an operation is not in the public OpenAPI document, do not build against it. Internal and admin routes can change without customer compatibility guarantees.
