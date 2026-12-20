# Mailbox discovery

## Establish coverage

1. Confirm which mailbox the connector is using with a profile lookup or a harmless user-approved message. Give each distinct mailbox an opaque label. Keep aliases, forwarding rules and provider sign-ins in mind. Two addresses reaching one inbox may still be different registrations.
2. Build a coverage table per mailbox and source. Record the earliest searchable date, latest checked instant, included folders, languages, inaccessible ranges, truncation and the next cursor or date range. Use UTC for checkpoints and the user's timezone in reports. Only report full coverage of what the connector actually exposes.
3. Search from the oldest accessible mail to now. Include archived messages, Sent, spam or junk and trash where supported and authorized. Start with metadata. Read only the relevant parts of strongest evidence, prior requests and responses. Avoid fetching attachments, clicking trackable links, changing read state or moving mail when unnecessary.
4. Page to exhaustion. When a provider caps, ranks or truncates results, subdivide by year, month, day or folder until the window is verifiable. Overlap boundaries, deduplicate by mailbox and stable message ID, and record gaps. A page of top hits cannot establish absence. Resume interrupted windows before calling the pass complete.

## Run overlapping searches

Translate terms into the languages found in the mail. Adapt queries to the connector. Run smaller groups when OR or folder syntax is unsupported.

| Signal | Starting terms or evidence |
| --- | --- |
| Registration | welcome, verify your address, activate account, confirm registration, username, complete your profile |
| Account use | signed in, new device, security alert, account settings, password changed, account recovery, authentication |
| Services and purchases | trial, receipt, license, subscription, renewal, loyalty points, order history, invoice, member number, booking |
| Previous action | closure, erase, data request, unsubscribe, deletion, deactivated, case, ticket, identity, action required, delivery failure |
| Other languages | welkom, verifieer, inloggen, verwijderen, opzeggen, mijn account, lidmaatschap, Konto, löschen, Bestätigung, cuenta, eliminar, borrar, compte, supprimer |

For Gmail-style search, try separate passes such as these when supported.

    in:anywhere {subject:welcome subject:activate subject:"verify your email" subject:registration}
    in:anywhere {subject:"new sign-in" subject:"password changed" subject:"security alert"}
    in:anywhere {subject:receipt subject:invoice subject:membership subject:trial}
    in:sent {deletion erase opheffen verwijderen}
    in:anywhere {from:example.org "Example Service" "case-reference"}

Replace placeholders with verified service terms. For Outlook-style connectors, select the correct linked account before each call. Combine a mailbox-wide date filter and pagination with separate sender, subject and folder searches. Check Sent Items, Archive, Junk and Deleted Items explicitly if mailbox-wide coverage is unclear. Never assume Gmail syntax works in Outlook. Search snippets may omit the relevant reply or only show a quoted earlier message.

## Reconcile profiles

- Build candidates by service, provider and mailbox. Check every candidate across **all** authorized addresses using verified historical names, official domains, sender aliases, app names, support vendors and receipt references. Look for a second profile even when the first is closed. Search outgoing mail for an existing case. Confirm sender relationships before contacting a new address.
- Use the actual registration address in the original message. A forwarded email, alias, relay or plus address is a clue. Verify who owns the profile before merging or acting. Preserve separate profile IDs if different logins exist on one mailbox.
- An app and its website can share a profile. Several brands can share one login. Mark dependencies explicitly. Do not count the same account twice. Do not merge separate accounts simply because support combined two tickets.
- For a brand group, look for a migration notice, a named list of participating brands or a provider statement about what deletion affects. Map former names, apps and domains to the user's protected choices. Check each brand's activity before presenting a decision. See [One account across several brands](execution.md#one-account-across-several-brands).
- **Confirmed** means reliable evidence of this person's registration, such as a personalized registration, an authenticated profile or a provider confirmation. Record when it was seen. A past registration does not establish that it remains active.
- **Likely** means credible but ambiguous evidence, such as a subscription receipt or a password reset email. **Weak** covers marketing, unsolicited codes, generic invoices, third-party notices and guest checkouts. Distinguish an app-store purchase from a vendor login. Do not probe a login or initiate a password reset to test existence.
- A prior confirmed deletion stays closed. An old email found later does not reopen it. When a service reports a breach or a new message contradicts an earlier conclusion, examine dates and addresses before escalating.

## Optional sources

Use a previously prepared list of service domains and anonymous mailbox labels. If a password manager is a source, ask for a domain-only list. A user with a Google Password Manager style CSV can run the optional [local domain extractor](register.md#local-domain-extractor) themselves before sharing anything. Never request a raw vault export. A saved login may be obsolete. Cross-check it against independent evidence.

## What to deliver before action

Show the coverage table, totals by confidence, deduplication decisions and unresolved conflicts. Provide an editable list by profile, a short list of likely shared logins, and a way to filter hundreds of rows. Explicitly identify excluded services, inaccessible mailboxes and suspicious lookalike domains. End with the next decision the user can make.
