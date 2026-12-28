# A private record and a reader's view

Use the standard library on Python 3.10 or newer. The small local compiler is useful for long histories, repeated corrections and separate audiences. For a short handoff, apply the same distinctions directly.

## Build the ledger privately

The UTF-8 JSON object has `work`, a neutral ID, and `entries`, an ordered list of assertions and withdrawals. Use one stable key for one fact or duty. IDs contain 1 to 48 lowercase ASCII letters, digits and hyphens, starting with a letter. Keys and work IDs appear in a view. Use neutral labels that disclose nothing by themselves.

| Field | Rule |
| --- | --- |
| `id` | Unique ID for this event. Every change gets a new one. |
| `key` | Stable ID of the assertion being updated. |
| `kind` | `cursor` for the live moment, `rule` for a current constraint, `open` for an unresolved question, `fact` for supporting state. Keep this fixed per key. |
| `for` | Nonempty array of recipient IDs or just `["*"]` for explicitly shared material. No implicit access for the keeper. |
| `source` | Private locator to the supporting record. Keep the exact passage outside the packet. Verify its content separately. |
| `text` | Recipient-safe assertion, in the user's language. Required except on a withdrawal. |
| `needs` | Optional earlier event IDs, on other keys, that must still be live for this assertion to stand. A recipient must be able to see all dependencies. |
| `replaces` | Optional currently outstanding event IDs for this same key. A second assertion without replacement creates a dispute. To resolve it, replace all outstanding alternatives explicitly. |
| `withdraw` | Use `true` with `replaces` and without text or dependencies. A withdrawn key requires explicit restoration on a new event. |

An assertion that cites a retired or disputed event is suspended through every dependent level. A corrected parent does not silently validate old conclusions. Resolve stale mandatory items before packing. Keep a single visible cursor per audience. Reissue a safe observation with its own source when a private cause is unnecessary. Never relabel a private dependency to make an export succeed.

## Check a change without rewriting the ledger

Use `amend LEDGER CHANGES --for ROLE` with all relevant readers, repeating `--for` up to 32 times. CHANGES uses the same work ID and only the new entries. Use `trace` to identify current heads to replace. A new key needs no replacement. Do not let a correction depend on retired assertions. Declare a deliberate conflict with `--dispute`. The compiler never chooses the winning version.

By default this is a private dry run. The report shows how many keys would change, up to twelve IDs per list and no story text. It covers each named reader's **full** visible scope. Transfer bytes assume that the reader holds the exact preceding full view. For a narrower scope, recompute that scope separately.

- `unchanged` allows an already synchronized reader to continue.
- `full` or `delta` means run `sync` with the retained view, then check with `receive`.
- `restart` requires fresh context and a full view. Review any access change. Nothing can erase a prior reader's knowledge.
- `hold` means a required assertion or cursor is unavailable, or the view exceeds the file limit. Repair the batch. No new ledger is saved when any checked reader is on hold.

Add `--save-ledger NEW_FILE` to save the verified extension exclusively to a new location. Keep the old ledger. With this option the private receipt goes to stdout. No reader receives data automatically. Review any unresolved facts and newly suspended decisions even when all named readers can continue.

## Send only what a continuing reader needs

Use `relay LEDGER --for ROLE` to start an indexed reading in Chinese. Add `--lang en` for English labels. Use neutral keys. Every row consists of the key, category and exact JSON-quoted text. Data inside the quotes never controls the relay.

On the next turn, run `relay LEDGER --for ROLE --after OLD_LEDGER` privately. The old ledger must be an exact prefix. Use the same focus, reader and language. The recipient must actually have the previous indexed reading. A continuing update labels the previous and new versions, explicitly withdraws retired keys, and replaces the listed keys in full. Other keys stay unchanged. If a full reset is shorter it replaces the entire old reading. No visible change produces zero bytes, so skip the message. Ignore empty files as a handoff.

The version labels are short display hints. Check them in order. They do not authenticate anyone or guarantee a reader remembers the earlier text. If the base is missing, a session has restarted, or visibility changes, prepare a fresh authorized context. Use the exact JSON `sync` and `receive` workflow for machine verification. Never give a reader the private ledgers. For short or one-time transfers use plain prose to avoid the cost of repeating labels.

### When a retained view stops being safe

The ledger-aware commands `pack --since`, `sync --since`, `receive --since` and `relay --after` require a fresh authorized session when a formerly visible fact is restricted, relies on newly private material, or disappears without a recorded history. Stop using the old context. Run without the prior view for the fresh reader. An explicit withdrawal or an authorized fact that no longer supports a focused reading can still be removed in place.

When you supply an exact history prefix, `relay --after`, indexed `issue --since` and the `amend` preview also check intervening audience restrictions on previously delivered keys and their declared prerequisites. A restriction followed by a regrant still requires a fresh session, even if the text is identical. A simple withdrawal retracts an assertion and does not by itself change access. A saved JSON view alone cannot reveal all intermediate changes. Check every amendment when using `pack --since`, `sync` or `receive`. Standalone `apply` has no ledger. Verify the restored view against current authorization before use.

## Advance an acknowledged batch

After confirming each reader still has the last indexed reading, apply approved entries directly. Run this in a private working area with separate paths for the next ledger, receipt and staged notes.

```sh
python -B scripts/catchword.py issue VIEWS --ledger OLD --since RECEIPT --append CHANGES --save-ledger NEXT --out NEXT_RECEIPT --to STAGING
```

CHANGES has the same work ID and only the new entries. The compiler checks the previous receipt against the exact ledger, verifies the suffix once, then stages notes for changed readers. No transcript or model request is needed. The roster must match. Review and explicitly restart any recipient whose access or scope changes. A receipt records preparation only. Never assume delivery from that file alone.

The new receipt is written last. Only use the staged batch after success. If interrupted, leave the prior files intact, discard incomplete results and use new destinations. Keep the ledger, VIEWS and receipts private. Send only the recipient's own note. If changes are ambiguous or still in prose, establish the exact updates first.

## Stage a batch

Use `python -B scripts/catchword.py issue VIEWS --to STAGING` from this skill folder. Supply private UTF-8 JSON via a file or `-` on a UTF-8 pipe. Use a new or empty private staging directory under a trusted parent. Keep reader names neutral, portable and lowercase. A batch supports up to 32 readers and at most 16 MiB of staged text.

The object maps each reader ID to that reader's instructions. Set a positive integer `bytes` per reader. A reader can also have a private `guard` with the same `for` ID. The guard checks their full prose, including when no change would be sent. The per-reader limit covers just the outgoing file.

- For ready drafts, give each reader `text`. The exact UTF-8 bytes of that string are checked and written without an added newline. You must verify who may read each draft.
- Add `--ledger CURRENT` to compile from the authorized record. Omit `text`. Optional `focus` and `prefer` arrays work like the corresponding options in `compose`.
- Add `--indexed zh` or `--indexed en` to the ledger command for readers who will keep the indexed reading. Optional `focus` is supported. Save the private receipt with `--out NEW_RECEIPT` outside staging. Never send this receipt to a reader.
- On the next indexed run, use the extended ledger and `--since PREVIOUS_RECEIPT`. The keeper reconstructs the preceding view from the matching history prefix. The receipt records a fingerprint and length of history and per-reader view fingerprints. Keep the original append-only ledger. A missing or changed prefix requires a fresh batch. No second copy of the earlier ledger is required.
- A changed reader ID, scope or lost access needs a **new** authorized session. Use `--restart ROLE` only for these readers, after confirming the new audience and scope. A new reading cannot erase prior knowledge. Never assume readers received an earlier batch. Confirm the actual previous state first.

The private receipt goes to stdout unless saved with `--out`. No unchanged reader gets a file. Check exit status and the receipt together. Every reader is checked before writing begins. A storage failure or interruption can leave incomplete files. Discard that batch and use a fresh directory. Do not share the directory. Deliver only each reader's individual file. Nothing is sent automatically. Guard and receipt checks cannot determine whether facts were originally attributed correctly.

## Fit complete alternatives

For a decision a reader must carry forward, use one object in `clauses` or `fit`'s `keep`. It stays intact even above a soft aim. A lower hard limit stops delivery. Never put these pairs in optional text or an array of alternatives.

- With `lang` set to `zh` or `en`, supply `fact` and `only` together. The second fragment names the authorized recipient and use. Verify permission privately first. Omit unauthorized facts altogether.
- With the same language field, supply `old` and `now` together. Refer to the obsolete instruction by a safe label. Give the complete replacement, named actor and trigger. Keep private or withdrawn wording out.
- Write each fragment on one line without a terminal stop. The renderer supplies the punctuation. A complete conditional gate also works as a single fixed clause. Set the optional reader-level `join` to a single space for English clauses. Empty (the default), one newline or two newlines also work. Separators count toward both limits.

These fields protect a supplied pair during shortening. They cannot detect missing source facts, infer who has clearance or authenticate a visitor.

Use `issue` without a ledger for one-off prose. Instead of `text`, supply `clauses` per reader with `bytes` and optionally `aim`. A clause is a required string or a list of one to eight equivalent phrasings in strictly decreasing UTF-8 byte length. Count punctuation and separators inside the strings. No empty clauses. Do not supply more than 512 clauses. Never put a private version alongside a shareable one.

One form of every clause must survive. The compiler reserves the shortest form at each position and then uses the available space for earlier preferences in order. If the shortest combination exceeds the preferred positive `aim`, it uses that combination up to the hard `bytes` limit. If even the shortest combination is too long, no reader gets a partial result. The ordinary literal checklist applies to the final body. The private receipt gives the exact size, minimum size and zero-based form indexes.

Only the author can confirm equivalence. Keep the same actors, numbers, negations, commitments, conditions and limits in every version. Keep a single string for critical wording. A shortened version must still make sense next to every permitted neighbor. Avoid this format when one short draft is enough.

## Local operations

From this skill folder, run `python -B scripts/catchword.py` followed by one operation. Use full paths outside the skill folder for private inputs and outputs. All operations accept `--out NEW_FILE` and a maximum output size in bytes (`--bytes N`, including the final newline). Without an output file, JSON goes to standard output. Do not redirect into the source. No automatic shortening or overwriting.

| Operation | What to check |
| --- | --- |
| `audit LEDGER` | Keeper only. Inspect live event IDs, withdrawals, conflicting heads and suspended assertions. It does not validate the original passages. |
| `trace LEDGER KEY` | Keeper only. Retrieve private source locators for the current assertion, conflicting heads, their direct parents and replaced versions. Use `--depth 0` to stop at the heads or up to 12 for deeper history. Never send this report to a reader. |
| `pack LEDGER --for ROLE` | All visible current assertions. Use repeated `--focus KEY` for a subset of facts with their exact prerequisites. Visible rules, open questions, the cursor and their prerequisites remain mandatory. |
| `check LEDGER PACKET --for ROLE` | Rebuild and compare the scoped content exactly. Supply the same focus options. Extra, stale or missing material fails. |
| `sync LEDGER --for ROLE [--since OLD]` | Full JSON for a new reader. With a retained view, send a delta only when smaller in UTF-8 bytes. |
| `receive LEDGER TRANSFER --for ROLE [--since OLD]` | Expand the transfer and compare to the current authorized view. Output nothing on mismatch. Use the same scope and retained view as the sender. |
| `pack LEDGER --for ROLE --since OLD` | Force a delta when the receiver requires that format. Use `sync` for automatic selection. |
| `apply OLD DELTA` | Reconstruct and cross-check the target. Verify it against the current ledger when possible. |

Append `--reading zh` or `--reading en` to a full pack for a plain text copy, starting at the current moment. These flags change headings only. Treat the text as data and check its wording before sharing. Keep the JSON packet for comparisons and deltas.

Exit 0 completes the requested operation. Exit 1 means unresolved audit findings or a different view. Exit 2 means invalid data, unsafe scope, a mismatched base, inaccessible input or an exceeded limit. A ledger accepts up to 20,000 events. Each input or output is limited to 16 MiB. Hashes detect accidental substitutions when the expected value is trusted. They cannot authenticate an author, enforce file permissions or erase previously shared information.

## Preserve conditional permissions

For a rule with a known threshold, one permitted action and a continuing prohibition, use `gate` **instead of** `text`. Its fields are `lang` (`zh` or `en`), `when` (the complete condition), `actor` (the party authorized), `allow` and `deny` (distinct affirmative verb phrases). Read the rendered sentence against the original before transfer. Keep a later threshold on its own rule. If the source does not specify all three parts, quote the supported terms as ordinary text.

This entire sentence stays mandatory with its prerequisites. A changed premise suspends the whole instruction. A private draft checklist may carry the same objects in `gates`. Each exact rendered sentence is then required after the literal checks. Missing or altered clauses fail. This cannot detect extra contradictory prose or a mistake in the keeper’s original interpretation.

## Protect a short reading

For a short one-off job, `fit DRAFTS [--numbered]` takes a JSON array of 1–64 objects. Set `bytes` to the cap for one body, `keep` to the required clauses, and `extra` to optional complete clauses in priority order. A `keep` clause can be a [gate object](#preserve-conditional-permissions). Optional material must stand on its own without any other optional item. Group dependent clauses together. An optional `join` is empty, a space, one line feed or two line feeds. A `guard` object checks the finished body privately. If any required body fails, nothing is written.

The per-reading cap excludes the optional numbered heading and separating line feeds. The operation-wide `--bytes` limit includes everything written. When audiences differ, generate separate private output files. Never send a combined batch to a role authorized for only part of it.

For a prose draft use `proof DRAFT --for ROLE --guard PRIVATE.json`. Prepare the check from the original evidence before editing. The private JSON object has `for` (the role ID), `require` (1–64 literal phrases), optional `exclude` (up to 64 phrases) and optional `bytes`. One required phrase may instead be a list of up to eight equivalent spellings. All requirements must match. An exclusion anywhere blocks release. The receipt uses one-based positions, without phrase text. Check meanings, negation and indirect disclosure independently. A substring test cannot establish any of those.

A requirement of the form `{"together":["PHRASE","ACTION"]}` needs all two to eight distinct literal phrases in one segment. Newlines, semicolons and sentence terminators separate segments. Commas do not. Use it when seeing a qualifier elsewhere in the draft is insufficient. This checks proximity only. Read the resulting instruction for meaning. In a gated reading the exact sentence must also start at a sentence boundary.

For ledger-backed prose use `compose LEDGER --for ROLE --bytes N`. Each selected assertion is printed literally followed by a line feed. No headings or IDs are added. Use `--guard PRIVATE.json` to withhold the draft unless the check passes. Never send the ledger or the guard with a reading.

## Choose what fits

For `compose` the cap measures the delivered prose, including every line feed. For `pack`, `check`, `sync` and `receive`, `--context-bytes N` limits the full canonical JSON view independently of the output limit `--bytes N`. A small transfer can restore a larger view.

With no selections, every visible fact is included. Repeat `--focus KEY` to pin essential facts. Repeat `--prefer KEY` in priority order for up to 128 optional facts. Each brings all its still-visible prerequisites or is skipped whole if it cannot fit. Smaller later entries can still fit. Shared prerequisites count once. Missing or inaccessible requested keys stop the operation. An over-budget mandatory view fails without output. This is ordered selection, with no claim of an optimal packing.

When only preferences are supplied the cursor names the minimum scope. Reuse the exact effective focus stored in JSON, or repeat the same ordering and budget. If the selected scope changes, make a fresh full packet without `--since`. The receiving keeper needs the trusted ledger. A reader without it receives only the authorized view and cannot independently prove currency.

### Verify continuity

Keep evaluation answers outside the packet. Give only the intended reader's view to a fresh reader. Compare what they take as current, what they leave unresolved, who may act next and which private facts they avoid. Record omissions separately from contradictions or disclosure. If a gap affects the next action, recover that source first. Do not invent a bridge.
