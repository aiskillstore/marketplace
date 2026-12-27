# Customers

Add and find people, manage consent, and build audiences for customer work.

[Open the current guide](https://www.attunemail.com/docs/accounts)

## Find and update a person

[Help section](https://www.attunemail.com/docs/accounts#people-accounts)

Open Customers → People. Search for a name or email, or use the company filter to narrow results. Open the person to review their Overview or Timeline and edit their details.

Changing a person’s company changes that association. Use Settings → Customer data → Field definitions to add an optional field, such as a select field called Onboarding stage. Set the value on the person and reopen their profile to verify it.

## Add people manually or import CSV

[Help section](https://www.attunemail.com/docs/accounts#add-import)

To add one person, go to Customers → People → Add people → Add manually. Company is a person property here. Choose an existing company or enter its name. The record’s marketing permission is handled separately.

For a contact list, go to Customers → People → Add people → Import CSV. Choose the contact and suppression exports together. Confirm the Source platform and select the Email column. The importer reads subscription status from recognized columns and filenames. Prepare recognized status values in the CSV, including pending for unconfirmed contacts and unsubscribed for opt-outs. An unrecognized status can default to subscribed in the preview. Review Sendable, Do not send, Bounce / complaint, and Skipped rows against your exports before confirming the import.

Use Download import review to save the proposed result. Confirm Permission to email only for contacts marked subscribed who agreed to receive your email. Existing workspace unsubscribes and active suppressions still apply after import. Start with a small controlled import and check the saved people, then confirm the eligible recipients in Campaigns before scheduling.

For linked CRM records, open Settings → Customer data → Import & migration. Start with the contact and suppression exports. Under Companies, deals, and relationships, add the separate Companies CSV, Contacts CSV, and Deals CSV files you need. Select Queue relationship data. If marketing permission is unverified or mixed, leave the permission confirmation unchecked so the CRM contacts import as pending. After the import, check company references, deal contact links, and saved permission states.

Rebuild active tasks, workflows, and forms in AttuneMail. Keep the old provider or a secure archive accessible for past campaign reports, mailbox history, and activity records.

## Keep consent and suppression intact

[Help section](https://www.attunemail.com/docs/accounts#permission)

Preserve permission and suppression fields during import. For example, an address marked unsubscribed should keep that status. Check the person after import and use Data quality to review permission and delivery issues.

If a pending person gave marketing permission outside AttuneMail, an owner, admin, or editor can record it with Mark as subscribed in the customer profile. The same action is available in People → selected contacts → Actions, including when you open the profile from Inbox. Creating or linking a person does not subscribe them.

Choose Conversation, Email request, or Other offline permission. Add a short note explaining where permission was received and what communication was agreed, then confirm that the selected contacts gave permission to receive marketing emails from your business. No uploaded proof is required. This records your attestation; AttuneMail does not independently verify it.

Review the affected and skipped contacts after saving. Only pending contacts with unrecorded permission can change. Previous unsubscribes, withdrawals, complaints, bounces, and active suppressions stay protected; already-subscribed people stay unchanged. Ordinary edits and imports cannot restore protected recipients. If saving fails, review the error and retry with the entered details.

Reopen the profile to check permission details. Workspace owners and admins can check Settings → Audit log for the actor and the before-and-after states. Marking someone as subscribed does not send, schedule, or activate any communication.

## Connect people to customer work

[Help section](https://www.attunemail.com/docs/accounts#relationship)

From a person’s profile, add a task for the agreed next step. Confirm the associated person and company before you save, and check for existing work in All tasks.

If a person is missing, check the workspace, filters, and import result. For a connected list, check Contact sync in Settings before re-importing records.

## Build and verify an audience

[Help section](https://www.attunemail.com/docs/accounts#audiences)

Open Customers → Audiences. Choose a manual list when membership is curated or a dynamic audience when the same rules should apply each time. For example, match a company, a role, and subscribed status, then inspect which people qualify. Someone who unsubscribes stops matching a subscribed-only rule. Check campaign eligibility separately before sending.

For a dynamic audience, use Recorded customer event with the exact event name. Test events do not qualify. For clicks, opens or inactivity, enter a whole number of days from 1 to 3650. Inactive for N days excludes newer contacts. Check the resulting audience again before scheduling. A contact who stops matching an activity filter can be excluded before delivery.

For signups collected from a public form or landing page, choose the destination audience when you build the form.
