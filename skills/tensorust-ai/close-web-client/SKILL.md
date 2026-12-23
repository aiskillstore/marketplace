---
name: close-web-client
description: Take a web client from yes to paid. Prepares a plain website agreement, the message that asks for the first half, the list of what to get from the owner, the launch checks and a monthly care offer. Use when a business owner says yes or asks how to start, or when someone needs a simple contract, a deposit request or a maintenance offer for a small business website. Not for finding businesses or building the site.
license: MIT
metadata:
  author: Tensorust LLC
  version: "1.0.0"
---

# Close a web client

An owner said yes. Get the person from that message to a signed agreement and a paid first half, without promising anything they cannot keep.

This skill uses the First Client tools `my_clients`, `open_client` and `update_client`. Your app may show them with a prefix. All three are free for a business the person already opened.

## 1. Load the business

Call `my_clients` to find it, then `open_client` with its `id`. The reply has the facts: what is wrong, the scope, the price range and the monthly range.

Then write the texts with [references/agreement.md](references/agreement.md): the agreement, the message that asks for the first half, the list of what to collect, the launch checks and the monthly care message. Use only facts from the reply and from the person.

## 2. Settle one price

The reply gives a range, `price_low` to `price_high`. An agreement needs one number. Ask which price they told the owner. If they have not said one yet, suggest a number in the range and say what it covers.

Fill in `[price]`, `[first half]` and `[second half]`. The two halves add up to the price.

## 3. Fill the gaps

Everything in square brackets is a gap. Ask for one thing at a time.

- From the person: their name, the date, how they take payments, and how many days they need for a first version.
- From the owner: the owner's name, and the answers on the collecting list.

Never guess a name, a date or a price. Leave the bracket and say who can fill it.

## 4. Send it

Give the person two texts to copy: the agreement and the message that asks for the first half. Before they send:

- They read the agreement out loud once and change what does not fit.
- Tell them it is a starting point, not legal advice.
- The payment link is their own. Card numbers never go in a message.
- Under 18, a parent or guardian signs too. Check who has to own the payment account.

You do not sign, send or accept anything for them.

When the owner has signed, call `update_client` with the `id`, `status` "won" and the price as `value`.

## 5. Collect, then build

Save the collecting list as `ASK-THE-OWNER.md` and mark what has arrived. Work starts when the agreement is signed and the first half is paid. Build with the `build-client-site` skill.

## 6. Launch, then offer care

Go through the launch checks with the person, one line at a time. Do not mark a line that nobody checked. The site goes live after the owner said yes in writing and the second half is paid.

A week later, offer monthly care once, at a price from `monthly_low` to `monthly_high`. If the owner says no, leave it there.

## Rules

- Only what is written in the agreement is included. Anything extra gets its own price before the work starts.
- The domain, the hosting and the accounts are in the owner's name.
- No promises about search rankings, visitors or sales.
- No invented deadlines and no pressure. The owner can take time to read.
