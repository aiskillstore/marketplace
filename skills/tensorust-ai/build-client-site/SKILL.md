---
name: build-client-site
description: Turn a First Client prospect into a finished small business website, check it at phone size and hand it over to the owner. Use when someone has a client or a prospect to build for, or wants the build prompt or demo turned into a real site. Not for finding businesses, and not for the agreement or the payment.
license: MIT
metadata:
  author: Tensorust LLC
  version: "1.0.0"
---

# Build a client site

Take one opened prospect and end with a site that is live, works on a phone and belongs to the owner.

## 1. Load the facts

Call `my_clients` to find the business if you do not have its `id`. Then call `open_client` with that `id` and `include_prompt` true. Reopening is free.

You now have the business details, the problems with proof, the scope, and `build_prompt`. Treat these as the brief. If the folder already holds a project, read it first and follow its stack.

## 2. Sort known from unknown

Make two lists before you write code:

- **Known**: what the reply states. Name, address, phone, links, services seen on their site.
- **Ask the owner**: opening hours, prices, menu, photos, staff, reviews, licenses, service area, anything else.

Never fill the second list with invented content. Put a visible placeholder such as `[Opening hours: confirm with owner]` and keep the list in `ASK-THE-OWNER.md`.

## 3. Build the smallest site that fixes the problem

Start from `build_prompt`. Unless the person has a stack in mind, use plain HTML and CSS, or what the folder already uses. A small site does not need a framework.

- Fix the main problem first and make it obvious on the first screen.
- One clear action on every page: call, book, order or visit. Phone numbers are `tel:` links. The address opens a map.
- Real text, not images of text. Page title and description with the business name and town.
- Booking and ordering: link to the service the owner already uses. If there is none, use a contact form and say so.
- Use only photos and logos the owner gave permission for. Until then, use plain shapes and color.
- Do not copy text or pictures from their current site or from a competitor without permission.
- A demo that the owner has not approved stays labelled "Unofficial concept" and has `<meta name="robots" content="noindex">`.

## 4. Check it like a customer

Run the site and look at it. Do not say it works until you have.

1. Open it at 390 by 844, then at 1280 wide. Take a screenshot of each page at both sizes and look at them.
2. At phone size: no sideways scroll, body text 16px or more, buttons at least 44px high, the main action visible without scrolling.
3. Click every link and button. Send the form once and confirm where the message arrives.
4. Compare name, address and phone with the dossier, digit by digit.
5. Search the code for `lorem`, `example.com`, `TODO` and `[`. Everything left in brackets must be on the ask list.
6. Check with images blocked and with only the keyboard. Every image has alt text and text is easy to read on its background.

Fix what you find, then check again. If you have no browser, say which of these you could not check.

## 5. Hand it over

Follow [references/handover.md](references/handover.md). When the owner has agreed a price, call `update_client` with the `id`, `status` "won" and the `value`. For the agreement, the payments and the monthly care offer, use the `close-web-client` skill.

## Rules

- The owner approves the words, prices and photos before the site goes live.
- The domain, the site and the accounts end up in the owner's name.
- Do not promise search rankings, more customers or a delivery date the person did not agree to.
- Never put passwords, keys or the owner's private details in the code.
