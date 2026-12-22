---
name: stop-email-going-to-spam
description: Find out why email from a domain lands in spam, bounces or never arrives, and fix its SPF, DKIM and DMARC records. Use when someone says their business email goes to junk, Gmail or Outlook refuses their mail, order or contact-form messages do not arrive, or they ask to set up SPF, DKIM or DMARC. Uses the ArabyHost MCP server when it is connected, and works for any domain.
---

# Stop email going to spam

Find out what happened to one real message before changing any record.

## 1. Which fault is it

| What the person says | Start with |
|---|---|
| "It goes to spam" | The three records below, then the message itself |
| "It bounced" | The bounce text. The code and the last sentence name the reason |
| "It never arrived" | The sending server's log: `track_email`, or **Track Delivery** in cPanel |
| "The website's forms do not arrive" | How the site sends: through `mail()`, or signed in to a mailbox over SMTP |
| "I receive nothing" | MX records, and whether the mailbox is full |

## 2. Read the records as the world sees them

`check_email_setup` does this in one step. By hand:

```bash
dig +short MX example.com
dig +short TXT example.com | grep spf1
dig +short TXT default._domainkey.example.com   # the name before ._domainkey depends on the sender
dig +short TXT _dmarc.example.com
```

- **SPF** lists the servers allowed to send. There must be exactly one record starting with `v=spf1`. Two records count as none. Add a second service inside the same record with its `include:`, and keep it under 10 DNS lookups.
- **DKIM** signs each message. Every sending service has its own key, so the host's key does not cover a newsletter service.
- **DMARC** says what to do when both fail, and where to report. Start with `v=DMARC1; p=none; rua=mailto:postmaster@example.com`, read the reports for a few weeks, then move to `quarantine`.

Gmail and Yahoo ask for all three from anyone who sends in bulk.

## 3. Fix

- If the DNS is at the same host, `fix_email_dns` writes the missing record after a yes.
- If the DNS is elsewhere, give the exact name, type and value to paste there, and say which company that is. `dig +short NS example.com` tells you.
- Never delete an existing SPF or MX record before writing down its value.

## 4. When the records are right and it is still spam

- **New domain:** a domain a few weeks old has no reputation. Write to people who answer, in small numbers, and grow slowly.
- **Website forms:** the visitor's address must be in `Reply-To`, not in `From`. Mail that claims to come from the visitor's Gmail address fails every check.
- **The message:** one picture with no text, shortened links, or an attachment to someone who never wrote before.
- **Bought lists:** no record repairs these. Say so plainly.
- **A stolen password:** if the log shows messages nobody wrote, change that mailbox's password first, before anything else.

## 5. Prove it

Send one message to a Gmail address, open it, and choose **Show original**. SPF, DKIM and DMARC should each say PASS. DNS changes can take an hour or more to reach everyone, so test again before trying another fix.
