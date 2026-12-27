# Configure sending domains and senders

Set up sending domains and sender addresses. Check DNS records, verification status, and delivery readiness.

[Open the current guide](https://www.attunemail.com/docs/sending-domains)

## What you need before you start

[Help section](https://www.attunemail.com/docs/sending-domains#outcome-prerequisites)

You’ll verify a domain, add a From address and send a test to your own inbox. Open Settings → Email sending. You’ll also need access to the DNS records for a domain your team owns. If someone else manages DNS, ask them to join you for the next steps.

Choose the name people will see in their inbox. Agree on who can approve it and who will read replies. Set aside a few inboxes for tests. Before you send to a list, check who signed up, what they agreed to receive and how you’ll track opt-outs.

## Who does what?

[Help section](https://www.attunemail.com/docs/sending-domains#responsibility)

For a standard setup, you don’t need to enter a mail provider’s keys. AttuneMail queues each send, retries when needed and tracks the result. Your team owns the domain and decides what to send and who can get it. Keep proof of consent. Check the list for people who have opted out or been blocked.

Do you need a separate route for mail, a specific region or your own provider? Ask for an enterprise review. Bring a list of mail types, countries, daily totals and peak send rates. Note any rules for keeping mail separate. Include the reports you need, who will respond to a fault and how to switch routes if one fails.

| AttuneMail manages | Your team manages |
| --- | --- |
| Delivery integration, queueing, retries, and outcome processing | Sending domain and authoritative DNS access |
| Provider credential protection and operational routing | Approved From addresses and monitored reply handling |
| Bounce and complaint signal processing | Consent, suppression, audience policy, and content approval |
| Workspace readiness and safety controls | Accurate business identity and lawful sending purpose |

## Pick a domain people know

[Help section](https://www.attunemail.com/docs/sending-domains#choose-domain)

Use a name your readers know and your team owns. For example, if your site is example.com, you might use mail.example.com for a newsletter. A subdomain can help keep its sending history separate from mail such as receipts.

Keep the From name close to your brand. Avoid throwaway names or a domain that has no clear link to you. Decide which teams can add senders and where replies go. Write down who can change DNS and how to reach them.

**Do not improvise DNS values** Publish only the exact record names, types, and values shown in AttuneMail. DNS providers differ in whether they automatically append the zone name.

## Publish DKIM, return-path SPF, and DMARC

[Help section](https://www.attunemail.com/docs/sending-domains#dns-records)

In Settings → Email sending, add your domain. Open the DNS service that hosts its records. For each row in AttuneMail, copy the type, host and value. Check the full name before you save it. Some hosts add your domain to the end for you. Others need you to type the whole name.

Check that each value is complete, including any quotes your host needs. Use one SPF policy per host. If another workspace already uses this domain, follow the steps to prove you own it and plan the move. Leave the working records in place while you check.

- DKIM lets the inbox check the signature on the mail and see if the signed parts changed.
- SPF lists the servers that can send mail for the return path. This is the address that gets bounce reports.
- DMARC tells the inbox how to handle mail when neither SPF nor DKIM passes with a domain that matches the From domain under your policy.

## Verify the domain and test a sender

[Help section](https://www.attunemail.com/docs/sending-domains#verify-sender)

Give DNS time to update. Select Check status in AttuneMail. Each required check must pass. If one fails, compare the host and value at your DNS service with the row in AttuneMail. Deleting and adding the same record won’t speed up the check.

Once the domain is ready, add the approved From address. Send to test inboxes at the mail services your readers use. Where did the mail land? Check the name, layout, links and mail headers. Reply to the test and make sure it reaches the right team. Find out where you’ll see bounce and complaint reports before you go live.

1. **Add your domain** Enter the exact domain or subdomain your team chose.
2. **Add each record** Copy the values for this workspace into your DNS host.
3. **Check the status** Wait for every required check to pass.
4. **Create the sender** Set the From name and address. Check where replies go.
5. **Send a test** Check the headers, links and layout. Reply from the test inbox.

## Start small and check each send

[Help section](https://www.attunemail.com/docs/sending-domains#readiness-ramp)

A domain can pass every check and still send mail that people don’t want. Start with a small group who signed up and have heard from you recently. Check that they still want this type of mail.

Before the first send, pick someone who can pause it. Agree on what would make you stop. For instance, a jump in bounces may point to an old list. Read replies and check whether people take the next step you had in mind.

- Check when and how each person gave consent.
- Raise the daily count in small steps. Stay within the warm-up limits in AttuneMail.
- Track bounces, complaints, opt-outs, delays and goal results.
- Pause if a count crosses the limit you set. Find the cause before you send more.
- Change one thing at a time so you can tell what made a difference.

## What if a check fails?

[Help section](https://www.attunemail.com/docs/sending-domains#troubleshooting)

First check where you saved the records. Is that the service that runs DNS for this domain? Look for a name that ends in the domain twice, a cut-off value or two SPF policies at the same host. You can look up public DNS records without sharing a password. If two workspaces claim the same domain, agree on a time to move it and follow the steps to prove ownership.

If the domain passed, check which inboxes had trouble. Trace one message from the signup record to the send result. Check the sender, consent, blocks, links and recent changes in volume. Look at bounces and complaints by mail service. Fix the cause before you try again. Switching domains won’t fix a bad list. For help with a custom route, share the timeline and what you found.

| Symptom | First checks | Avoid |
| --- | --- | --- |
| Record not found | Authoritative provider, hostname expansion, propagation | Repeatedly recreating identical records |
| SPF fails | Exact return-path host and competing SPF policy | Adding a second SPF record |
| DMARC fails | Exact policy host, quoting, and published value | Copying a policy from another domain |
| Sender unavailable | All required domain purposes and sender approval | Testing from an unverified address |
| Delivery degrades | Audience, complaints, bounces, volume, content, and authentication | Rotating domains to escape reputation |

## Leave a record for your team

[Help section](https://www.attunemail.com/docs/sending-domains#operational-handoff)

Save the domain, the date it passed and the name of the person who manages DNS. List who approves senders, checks replies and can pause a send. Include where to find consent records, how fast to raise volume and when to stop. Add any decisions about custom routes.

Run a fresh test when the sender, provider, list, content or DNS changes. Before you move or remove a domain, check which live workflows use it. Agree on a time for the change. Then trace a test signup through to the inbox and check that replies still work.
