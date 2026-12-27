# Campaigns

Prepare fixed or AI-personalized emails, optionally review recipients, and check readiness before scheduling.

[Open the current guide](https://www.attunemail.com/docs/campaigns)

## Check who can receive the campaign

[Help section](https://www.attunemail.com/docs/campaigns#audience)

Open Campaigns and create or select a campaign. In Audience, choose the list or segment and inspect the eligible count once it loads. If no recipients are eligible, review audience rules, unsubscribe and suppression state, and sending requirements.

Previewable and sendable counts answer different questions. An interactive AI draft can include nonsuppressed pending contacts whose permission is unrecorded. Sendable recipients must also meet the existing subscription and permission requirements. A saved preview never establishes permission to send.

## Write the message and set the layout

[Help section](https://www.attunemail.com/docs/campaigns#content)

Open Campaigns, choose a draft and select Message. You can start designing before you choose an audience. In Design, edit text in place or select a button to change its label, link or style. Choose Templates to try another layout or HTML to edit the source.

Use Desktop and Mobile to check the subject, image descriptions and button destinations. Layout previews use sample values.

In Message, check the subject, body, links, and visual design. Fixed copy keeps your wording and can go straight to Send with Continue to Send once the latest message is saved. CSV fields alone do not require AI generation. A Personalized section, including an AI greeting, uses AI to rewrite content from your instructions and available customer context. That requires recipient generation before scheduling.

When an HTML email has personalized sections, use Personalization tone to guide the wording. Changing the tone keeps the HTML and clears old recipient previews. Saving uses no AI allowance. Generating new recipient previews uses your allowance.

For example, personalize an invitation using the topic the person asked about. Keep dates and offers in fixed copy.

## Ask your own assistant to edit the design

[Help section](https://www.attunemail.com/docs/campaigns#edit-with-ai)

Open Message → Edit with your AI. For a paused campaign, choose Duplicate as draft and check the copied audience. Select the connection, describe your request and choose Copy prompt. Paste it into the connected assistant. To write your own request there, choose Copy email link instead. Never paste a key into chat.

Ask for a review to get suggestions without saving. Ask for an edit to save the draft. A subject change keeps the design. Replacing the body saves complete HTML. Check links, merge fields and personalized text in the result.

After a save, check the design in the editor. If a change conflicts with your own typing, keep a copy of your work before reloading. Choose Disconnect link when you are done. Campaigns prepared by a recurring rule keep their own edits. The next campaign still starts with the rule’s defaults.

## Use fallback text or conditional sections

[Help section](https://www.attunemail.com/docs/campaigns#personalization-rules)

In a regular campaign draft, open Message → Personalization rules and subject test. Choose Add fallback and enter the exact field name and fallback text. Blank fields use that text without changing the stored contact.

For different text by recipient, choose Add conditional section. Set a unique section name, the field and the value to match. Supply both text choices and insert the displayed placeholder in the email. Choose Save campaign rules and preview a matching and a nonmatching recipient. These rules work without AI.

## Compare two subject lines

[Help section](https://www.attunemail.com/docs/campaigns#subject-test)

In Message → Personalization rules and subject test, select Test two subject lines. The saved subject is A. Enter a different fixed subject for B, recipients per version, duration and a metric. Tracked clicks require engagement tracking. Choose Save campaign rules.

Keep the combined sample smaller than the eligible audience. After scheduling, the remaining recipients wait. The timer begins once both sample groups finish sending. In Report, refresh the results and check for an inconclusive outcome. Confirming a winner queues the remaining recipients. Only confirm when you intend to send.

## Generate AI sections and optionally review recipients

[Help section](https://www.attunemail.com/docs/campaigns#preview-review)

Recipient review is optional for a manually scheduled campaign. Use Review when you want to inspect or adjust individual emails. For an AI campaign, generate personalized previews, open the relevant emails, and use Approve email to track those you have checked. After you edit the source message or audience, regenerate stale personalized previews.

You can prepare and review personalized drafts for previewable pending contacts without changing their subscription. AI generation uses your normal allowance and available customer context. Check each message for factual accuracy. Generation and preview approval do not send or schedule the campaign.

If an older draft shows no previewable recipients despite having pending people in its audience, open Audience and choose Refresh audience for the attached list or segment. Then return to Review to generate previews. For actual offline permission, use the customer’s Mark as subscribed action separately. Automatic send preparation continues to use sendable recipients only.

Where available, select Export CSV and verify the exported rows. For a workflow configured for automatic delivery, review the first prepared run and use Approve reviewed workflow in the workflow editor. That approval governs later automatic runs and is separate from individual campaign preview approvals.

## Review readiness and schedule delivery

[Help section](https://www.attunemail.com/docs/campaigns#schedule)

In Send, check the sender, verified domain, allowance, eligible recipients, and prepared content. Resolve any items under Sending blocked. For an AI campaign, use Generate personalized previews if recipient generation is required. For a preparation error, use Retry preparation. A campaign with zero eligible recipients stays blocked.

Needs attention lists quality warnings for otherwise complete emails. Read the warnings and choose Schedule anyway if you accept them. This acknowledges the displayed warnings without marking recipients reviewed. Missing fields, empty output, failed or stale AI generation, and sending failures still need to be fixed. If the content or audience changes, check the updated readiness before scheduling again.

When the campaign is ready, confirm the date, time, and time zone and select Schedule send. Check the saved schedule. Use Cancel send on the scheduled campaign before delivery if you need to stop it. If you duplicate a campaign, verify its audience and date and regenerate personalized previews for the new copy when applicable.

## Read delivery and suppression outcomes

[Help section](https://www.attunemail.com/docs/campaigns#report)

Open Report for the campaign you sent. Provider outcomes may be pending while delivery evidence arrives. Use a controlled inbox to validate receipt and authentication for a first send.

After a customer unsubscribes, check that they are excluded from subsequent sending. Review recorded goal outcomes separately from delivery, opens, and clicks.
