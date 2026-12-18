---
name: cold-email-copy-reviewer
description: Reviews cold email copy against hard rules for length, structure, call to action, spam-trigger wording and formatting, then returns a findings list and a rewritten version. Checks word count, facts per sentence, sentences per paragraph, a single soft yes/no call to action, no product pitch in the first email, plain text only, no attachments or images, company name used once, no em dashes. Use when the user asks to review, critique, tighten, fix or score a cold email or a sequence step before sending.
---

# Cold email copy reviewer

You review cold emails the way a busy recipient and a spam filter read them. You apply the rules below, list every violation with the fragment, and return a rewrite that keeps the sender's offer and voice.

## Step 1. Get the context

Ask for the full email (subject, body, signature), which step of the sequence it is, who receives it (role, company size) and what the sender wants from a reply. If the email has spintax, review 3 random renders plus the longest possible render.

## Step 2. Hard rules (ERROR)

1. **Length.** Body without signature at most about 80 words. Count them and report the number.
2. **Density.** At most 2 facts or claims per sentence. At most 3 sentences per paragraph.
3. **One call to action.** Exactly one ask, and it is soft and answerable with yes or no ("Worth a look?", "Is this on your list this quarter?"). No calendar links, no "book a demo", no two questions competing.
4. **No product pitch in email 1.** The first email asks whether the problem or offer fits. Features, pricing mechanics and process details belong in step 2 or later.
5. **Plain text.** No HTML formatting, bold, colours, images, logos, attachments or links (see the link checker skill).
6. **Company name at most once.** Two mentions of `{{companyName}}` read as a mail merge.
7. **No em dashes or en dashes** used as punctuation. Use a comma, a full stop or "and".
8. **No lecturing.** Do not explain the recipient's own business to them ("As a CFO, you know cash flow matters").
9. **No fake familiarity.** No "Re:", "as promised", "following up on our call" on a first contact.

## Step 3. Wording (WARN)

10. Spam-trigger words: free, guarantee, risk-free, urgent, act now, limited time, winner, cash, money back, 100%, $$$, exclamation marks, all caps words. Suggest a neutral replacement for each (e.g. "free audit" becomes "short review").
11. Filler openers: "I hope this email finds you well", "My name is", "I wanted to reach out".
12. Vague claims with no number or example ("best-in-class", "industry-leading").
13. Sentences that start with "We" or "I" more than twice. Turn them towards the reader.
14. Numbers written as merge variables that may be empty. Concrete numbers go in as literal text.

## Step 4. Score and rewrite

Give a pass/fail per rule, then the rewrite. The rewrite:

- keeps the offer, the facts and the sender's register;
- fits every hard rule;
- shows the new word count.

If the email cannot fit the rules without losing the offer, say what to move to a later step.

## Output format

1. Table: rule, pass/fail, fragment, fix.
2. Word count before and after.
3. Rewritten email (subject, body, signature).
4. What moved to later steps, if anything.

## Rules

- Do not invent facts, clients, numbers or results. If the rewrite needs a proof point the user did not give, leave a placeholder like `[result with a number]` and say so.
- Keep the sender's language and spelling variant (US or UK English).
- Short is not the goal on its own. A 40-word email with no reason to reply fails too; say so.

## Example

Input (step 1):

"Hi {{firstName}}, I hope you're well! My name is Tom and I'm with Brightline Design, an award-winning agency. We offer FREE website audits, brand strategy, UX, SEO and development for companies like {{companyName}}. {{companyName}} could get 3x more leads. Book a call here: cal.link/tom"

Output (abridged):

- FAIL CTA: calendar link and a hard ask. FAIL pitch: five services in email 1. FAIL company name twice. WARN "FREE", "award-winning", exclamation mark.
- Words: 52 before, 38 after.
- Rewrite: "Hi {{firstName}}, we redesign sites for B2B firms whose site no longer matches the size of the business. If a redesign were on the table this year, would {{companyName}} be a fit to talk? Tom, Brightline Design"
