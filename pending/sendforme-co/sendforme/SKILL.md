---
name: sendforme
description: Mail real paper letters for the user (US First-Class, Certified Mail, certified with return receipt, international) through SendForMe. Use when the user needs something sent by post - a demand letter, a credit dispute, a cancellation that must be in writing, a records request, a note to family, a letter to many customers - or asks to "mail", "send a letter", "certified mail" or "snail mail".
---

# SendForMe: mail letters for the user

SendForMe prints and mails letters. You write the letter (or the user brings a PDF), SendForMe lays it out, shows a proof, prints it, mails it and tracks it.

## Connect

- MCP (best): `https://sendforme.co/mcp`. Claude Code: `claude mcp add --transport http sendforme https://sendforme.co/mcp`. OAuth asks for nothing.
- No MCP: REST at `https://sendforme.co/v1` (same fields; see https://sendforme.co/openapi.json). Previews need no key.

## The main path

1. **Formal letter?** Call `letter_guide(kind)` first (26 kinds: disputes, demands, deposit, cancellations, records, FOIA, IRS, appeals...). Ask the user only for facts you don't already know.
2. **`preview_letter`** with `to`, `from` (the user's own name and US address), `body` (markdown), and options. Free.
3. **Show the user** `letter_url` (the proof: every page as printed, with the envelope windows), the price and any `warnings`. Fix and preview again if needed.
4. **`send_letter(letter_id)`**. The first letter returns `needs_setup`: show `message_for_user` exactly (the link must be visible), then `wait_for_setup(setup_code)`. It mails itself once they pay. Later letters go straight out, with an undo window (`cancel_letter`).
5. **`get_letter`** follows it: printed, mailed, in transit, delivered. Certified letters include the USPS tracking number and a mailing record PDF.

## Writing the body

- Put only the letter's text in `body` (markdown): no addresses, no date, no 'Sincerely', no signature. Those come from to/from/date/closing/signature and are laid out for you (addresses show through the envelope windows).
- Greeting: leave it out and one is made from the recipient ("Dear Ms. Lee," / "To whom it may concern:"), or pass `salutation`.
- Formal letters: `subject` (the Re: line) and `references` (account, claim or invoice numbers). Certified letters get the "Via Certified Mail" line automatically.
- Markdown that prints well: short paragraphs, **bold** for amounts and deadlines, numbered lists for demands or items, a pipe table for itemized amounts. Avoid headings in personal letters.
- Length: one page is about 350 words with a letterhead. Two pages is fine for disputes; past three, move evidence to attachments.
- Signature: "script" (default, blue ink), "handwritten", "typed", "image" (the account's saved signature), or the person can sign on the approval page. `signer_name`/`signer_title` print under it.
- Attachments: copies of evidence (PDFs or photos) go in `attachments` and are listed with `enclosures`.
- Personal notes: font "handwriting", letterhead "none", signature "handwritten" reads like a real note.

## Choosing the mail class

- First-Class ($2.49): everyday letters, notes, invoices.
- Certified ($10.99): proof of mailing + tracking.
- Certified with electronic return receipt ($13.99): proof of delivery (signature). Default for legal notices, disputes, demands, deadlines.
- International ($4.49): automatic for non-US recipients.

## Other things it does

- Bring a PDF: `upload_file` returns an upload URL (`curl -T file.pdf URL`), then `pdf: "f_..."`. An address page is added only if page 1 isn't blank where the windows go.
- Attachments (evidence, photos): `attachments: [...]`, listed in `enclosures`.
- Mail merge: `recipients: [...]` with `{{first_name}}` etc. in body; preview, then `send_letter(batch_id)`.
- `check_address` verifies an address (USPS data) or finds a business's address by name.
- `must_arrive_by` warns if it won't make a deadline; `mail_date` schedules it.

## Rules

- Always the user's real return address. Never letters in someone else's name, threats, or harassment.
- Not legal advice, not service of process. Say so if the user is relying on it for a lawsuit.
- Never put full SSNs, card numbers or passwords in letters unless the user explicitly insists and the recipient requires them.
