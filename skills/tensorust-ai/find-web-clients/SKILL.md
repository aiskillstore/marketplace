---
name: find-web-clients
description: Find a real local business that needs a website and get the person ready to pitch it. Use when someone wants web design clients, freelance website work, leads for websites, a first customer for sites they build with AI, or asks which businesses near them have a bad, broken or missing website. Not for building the site itself.
license: MIT
metadata:
  author: Tensorust LLC
  version: "1.0.0"
---

# Find web clients

The person can already make a website. They need someone to pay for it. Get them from "a city" to "a message ready to send" in one conversation.

This skill uses the First Client tools: `find_clients`, `find_and_prepare`, `open_client`, `check_business`, `my_clients`, `update_client`, `account`. Your app may show them with a prefix.

If the tools are missing, add the server and ask the person to reload:

- Claude Code: `claude mcp add --transport http first-client https://firstclient.tensorust.com/mcp`
- Codex: `codex mcp add first-client --url https://firstclient.tensorust.com/mcp/oauth`. It opens the sign-in page by itself.
- Anything else: https://firstclient.tensorust.com/agents

If you have a terminal and cannot add a server, the npm package `first-client` does the same work: `first-client "barbers in Yonkers, NY" --json`.

## 1. Get the place

You need a US city, county or ZIP code. If they said "near me" and you do not know where they are, ask one question: "Which city or ZIP code?" Do not guess.

Pass their own words for the rest. "Hair places", "needs online booking", "$1,000" and "this weekend" all work. "A better website" means any problem, so leave `problem` out.

## 2. Choose the right call

| They want | Call | Cost |
|---|---|---|
| To look around or compare | `find_clients` | Free |
| Several businesses with pitches or demos | `find_and_prepare` with `count` and `max_credits` | 1 credit for each new business |
| One business from a list | `open_client` with its `id` | 1 credit, once |
| A business they already know | `check_business` with name and city | 1 credit only if it qualifies |
| What they opened before | `my_clients` | Free |
| Where a client stands now, or the price they agreed | `update_client` | Free |

**Ask before you spend.** The credits are the person's money. Show the free list first, name your pick, say that opening it costs 1 credit and how many they have left, then stop and wait for a yes.

- "Find me a business" is not a yes. "Find ten and prepare the pitches" is a yes for ten.
- One yes opens one business. If it turns out to be a bad choice, say so and ask before you open another.
- Never set `max_credits` above what they asked for. If a call times out, look in `my_clients` before you try again.

When a reply contains a `message` with a link, give the person that message and link as written.

## 3. Help them choose one

Pick one to start with and say why, in two sentences. Prefer:

1. A problem the owner can see in ten seconds on their own phone.
2. A project the person can finish in the time they have.
3. A business they can walk into or call today.

Before it is opened, show the kind of business, the problem, the score and the price range. A table works for five or more. After it is opened, add the name, the proof and the demo link.

## 4. Prepare the pitch

Use `pitch_message` or `email_body` from the reply. Change the greeting, their name and the tone. Keep every fact as it is.

Have them do these before they send anything:

- Open the business's page and see the problem themselves. If it is not there any more, drop it.
- For "No website", search the web for the name and the town once. If there is a site after all, or the business is a branch of a chain, do not pitch it.
- Read the `before_you_send` list from the reply.
- Look at the demo. It must keep its "Unofficial concept" label.

## 5. Track it

After they send, call `update_client` with the `id` and `status` "contacted". Later use "replied", "won" with the `value`, or "lost". Offer to write the follow-up when a few days have passed with no answer.

When an owner says yes, use the `close-web-client` skill. To build the site, use `build-client-site`.

## Rules

- Say only what the reply proves. Do not add problems, numbers, reviews or rivals.
- "Could not check" is not a problem. Never tell an owner their site is broken because a check failed.
- The person says who they are. They never pose as a customer.
- One message, then one follow-up. Stop when the owner says no. No marketing texts without consent.
- Do not promise the person any income, and do not promise the owner more customers or a search ranking.
