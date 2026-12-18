# Inputs for Check Campaign Links

Everything runs locally. Use synthetic or sanitized copies. Never pass credentials, signed links, private URLs, customer data or a raw authenticated export. Use opaque IDs containing letters, numbers, underscores or hyphens, 1–64 characters. Give the same post or integration the same substitute ID in both lists. No installation, provider account or network request is needed for the examples.

From the skill folder, run any of these examples.

```sh
python3 scripts/campaign_cli.py demo
python3 scripts/campaign_cli.py queue < references/queue.json
python3 scripts/campaign_cli.py receipts < references/receipts.json
python3 scripts/check.py < references/plan.json
python3 scripts/check.py < references/saved.json
python3 scripts/check.py < references/forecast.json
```

All examples are synthetic. The queue combines several publicly reported issues. The receipt example distinguishes a sender error accompanied by a matching record from an attempt with no observed record. The plan and saved examples reconstruct a reported failure with invented rows and example.org. The forecast highlights an incomplete item list.

## Command and time limits

`scripts/campaign_cli.py` is the entry point for queue and receipt checks. Both modes accept one JSON object on standard input and return JSON with a `status` field and `retry_authorized` set to false.

| Status | Meaning | Exit code |
| --- | --- | --- |
| `checked` | No discrepancy in the supplied fields | 0 |
| `attention` | Hold, review, additional rows, conflicting sender evidence or missing confirmation | 0 or 1 with `--strict` |
| `unusable_time` | Snapshot outside the requested clock window or in the future | 1 |
| `time_passed` | A scheduled time has passed during a current queue check | 1 |
| `invalid` | Invalid arguments or unsupported input | 2 |

Use `--fresh-within MINUTES` for a current comparison, from 1 to 10,080 minutes. Supply accurate timestamps and use a reliable UTC clock. The command also respects a shorter receipt freshness limit in the data. A clock failure suppresses the entire set of decisions. Without this flag, `time_basis` is `supplied` and the answer is historical. Exit codes never grant publishing authority.

The underlying `audit_queue.py` and `receipts.py` helpers return just the domain report. The experimental `check.py` handles policy checks. These three lower-level programs do not accept the strict or wall-clock flags.

## Compare an approved batch with a Postiz queue

Run `scripts/audit_queue.py` with the [five-row example](queue.json). Work from two independent inputs. The first is what the person or system actually approved. The second is an existing [list of saved posts](https://docs.postiz.com/public-api/posts/list). Bind each approved row to the opaque post ID returned when it was created. Never infer a successful match from row order or copy the expected URL, text, time or account out of the scheduler. If the original is unavailable, leave that check unresolved.

- Set `as_of` to the observation time with offset. In `approved`, supply the opaque post `id`, approved destination `account` ID and `provider`, intended publication time `at` with explicit offset, and approved plain `text`. Use the current independently confirmed account mapping. Optional `url` is one exact, visible HTTPS destination as its own whitespace-delimited token. Supply it for every required link. Optional `group` stops an inseparable thread when one member needs review.
- Build `response.posts` by retaining only `id`, `integration.id`, `integration.providerIdentifier`, `publishDate`, `state` and `content` from the saved copy. Use consistent pseudonyms. Keep layout, whitespace and URLs intact when redacting. Never send the data outside the authorized environment. Only `QUEUE` with a future time is eligible to match. A missing, ambiguous, unassigned or malformed row needs separate confirmation.
- Read `ids_by_decision` first. Each approved ID appears in exactly one of its groups. The `exceptions` field explains why a row needs attention and can list the same ID several times. A review-only ID is never automatically a hold. `match` covers the supplied fields and nothing more. `review` handles inconclusive evidence such as an encoded space. `hold` indicates a mismatch or a dependent row. A difference in offset alone is harmless when both represent the same instant. Treat provider changes, aliases, rich text, wrappers and revoked or expired approvals as needing verification. The script does not fetch, authorize, publish, restore, cancel, attach media or verify visibility.

To recheck after a correction, add an optional `previous` object containing only the earlier `as_of` and `response`. Both snapshots must be evaluated against the same independent approval and stable post IDs. The output separates issues no longer seen, newly flagged, still flagged and matching on both reads. Do not infer the cause of a change, or use this comparison if posts were recreated under different IDs. A changed approval needs a fresh review. An immediate recheck is part of the original job.

For a local summary without post IDs use `python3 scripts/audit_queue.py --counts-only`. This counts reasons, not just distinct posts. The report still contains aggregate operational information. Keep it private unless separately authorized.

The remaining modes use `scripts/check.py`.

## 1 · Before scheduling

```json
{"check":"plan","route":{"service":"postiz","deployment":"hosted"},"posts":[{"id":"P01","format":"x_post","link":"link_with_underscore"},{"id":"P02","format":"x_post","link":"none"}]}
```

Use one delivery method and one billing cycle. List one row per destination in publication order. Each row has a unique `id`, a `format` and the original `link` requirement. Supported formats are `x_post`, `x_reply`, `x_article`, `linkedin_comment`. Use `none` for no required URL, `link_only` when the entire X message is a URL, `link_with_underscore` when the approved link includes an underscore (including utm_source), or `link` for any other requested link. Use `link_only` for a link-only X reply even if it has an underscore. For Postiz, put an optional matching `group` ID on every member of a thread or other inseparable set. A single hold or uncertainty stops the other members from clearing. For other routes review dependencies separately before using the counts. Disabling link shortening and disabling link stripping are different choices.

Choose a route from the examples below. A different scheduler needs its own account access, setup and permission. Do not presume a customer has one.

- **Postiz** — `{"service":"postiz","deployment":"self_hosted","version":"2.27.0","stripping":"on"}`. Use `hosted` or `self_hosted`. Version and effective X link stripping are optional. Supply `on` or `off` only from independent evidence about the exact deployment. Otherwise omit it. A literal environment string such as "false" can still be truthy. Never send environment values. The dated source table covers selected unmodified versions. For other builds use unknown. The X article exception covers the article body only. A normal post or reply has different behavior. The LinkedIn case is the first comment path with underscores. The main LinkedIn post uses a separate format.
- **AdaptlyPost AppSumo** — `{"service":"adaptlypost","appsumo_tier":"1","method":"bulk","available":200}`. Use tier "1" to "4" and only simple X posts, one per account, within one activation cycle. Enter uncommitted credits after other work or omit for unknown. Count charges at publication. Use `bulk`, `single_default`, `single_keep` for a confirmed single-post path with twitterKeepLinks true, or `unknown`. The proposed alternative maximizes row count by taking plain posts first, then linked posts in input order. It replaces the original proposal. No dates, priorities or links are changed. Excludes comments, extra services and all other charges.
- **Upload-Post** — `{"service":"upload-post","addon":"active","remaining":9}`. Use ordinary X posts and replies. Use `active`, `absent` or `unknown` for the X Links add-on. Remaining slots apply across all profiles on the account. Omit `remaining` unless confirmed. Count other jobs, edits and replies first. An active add-on has a maximum of 50 per billing cycle at this snapshot. Daily publishing limits still apply.

## 2 · Compare the saved X drafts

For `postiz_saved_x`, record the approved URL independently before preparing a draft. Supply a list of `expected` rows containing a pseudonymous Postiz post `id`, `integration_id` and exact public HTTPS `url`. One target per post. For an inseparable thread include all rows in `expected` with a common `group` ID. A companion row without a required link can then have `url` equal to JSON null. A companion still needs the correct stored ID and channel. Build `response.posts` from an existing [Postiz list](https://docs.postiz.com/public-api/posts/list) result. Retain only `id`, `integration.id`, `integration.providerIdentifier`, `content` and optionally `state`. Replace unrelated words with placeholders while preserving URL tokens and boundaries. Do not take the expected URL from the saved record. See [sample](saved.json).

The match requires the same post ID, X integration and exact whitespace-delimited URL, including query order, encoding and fragment. A changed link, multiple targets, code block, shortener, markup or wrapper requires review. This compares literal tokens and has no renderer. Formatted text, missing rows, duplicate IDs or a different account give no reliable match. The script never opens a URL or sees the live post. A missing URL in a supplied copy alone cannot identify the cause.

## 3 · Read an OpenTweet forecast

Use [this summary](forecast.json) for an existing [account forecast](https://opentweet.io/docs/api). Preserve the numeric fields and copy only the pseudonymous IDs from `uncovered_posts` into `uncovered_ids`. When fewer IDs than the count are present the rest stay unidentified. Keep a null `credits_needed` as null. A stated credit need that differs from the uncovered count goes to review. A trial can limit the available remedies. Check the current account rule for what will happen to each affected row. The API example and pricing page describe different windows. A forecast on an old queue cannot promise capacity on a new one.

## Check a Bluesky record before considering a retry

Use `scripts/receipts.py` and [the three-row example](receipts.json). This is a read of supplied evidence. Never post, follow destinations, log in or request publication rights. A [reported error can accompany a successful post](https://status.buffer.com/incidents/01JAVBJ182RAX73DFSZG91BH46). No action is ever authorized by this script.

1. Supply `as_of` (decision time), `observed_at` (when the source was read), and a freshness limit `max_age_minutes` chosen for this job, 1 to 10,080. Use explicit ISO timestamps with offsets throughout. The script trusts those timestamps. A historical snapshot supports only a historical conclusion. Never use a stale result as the current state.
2. Supply 1 to 25 `expected` rows from original approvals. Each has a pseudonymous job `id`, approved `account` as a did:plc identifier, inclusive expected creation window `from` and `until`, and exactly one approved HTTPS text-link destination `url`. Optional `text` compares the entire exact expected display string. Optional `media` can be `images` or `video` for a coarse media-kind check only. The displayed label can be shorter than the underlying URL. Do not derive the expected fields from the result you are testing.
3. Map each attempt to that original job `id`, a sender claim `state` of `error`, `accepted`, `published` or `unknown`, and the known `uri` in AT form with the account DID. Use null if the record ID is missing. Repeat the same job ID for multiple attempts. Preserve the platform identifier on a retry. Never bind an ID based only on the hour, same words, neighboring records or ordering. Conflicting IDs go to review.
4. Supply a recent, previously authorized [getPosts](https://github.com/bluesky-social/atproto/blob/main/packages/bsky/src/api/app/bsky/feed/getPosts.ts) result as `response.posts` for at most 25 distinct requested IDs. Keep `uri`, `author.did`, and the original `record` fields `$type`, `text`, `createdAt`, `facets`, and `embed` where needed. Preserve [UTF-8 byte ranges](https://bsky.network/docs/about-bluesky-content/post-richtext/). If sanitization changes them, rebuild a valid synthetic example or leave the check unresolved. An additional, unrelated post fails input validation.
5. Read `ids_by_result` for one outcome per job. The `by_reason` notes can overlap. `observed` means the specified fields matched at the observation time. `different` identifies a conflicting account reference, text or destination. `unresolved` includes stale or incomplete evidence, multiple records, an uncertain time or media type, and multiple or absent structured links. `--counts-only` omits local IDs. One ID can have multiple notes. Output never contains the supplied URLs or copy.

Matching an author's stated creation time is not a delivery timestamp. A match cannot prove reach, correct rendering, correct media bytes, persistence, lack of duplicates, a successful click or conversion. Cards alone cannot satisfy this text-link check. Only a known, unique account and post reference are eligible. Keep checking platform-specific records directly for all other networks.

## Reading the result

- `hold` is a proposed pause on the supplied evidence. Do not automatically modify a queue.
- `verify` requires better evidence, such as current capability, saved content or a confirmed uncommitted balance.
- `no_known_link_conflict` only clears the modeled link constraint. It says nothing about other publishing limits.
- `stored_text_match` confirms the exact URL token in the supplied copy only.
- `invalid` exits 2. The input limit is 2 MiB and up to 5,000 job rows. Use only the documented fields. Lower-level helpers exit 0 for valid reports even when there are holds. The command table above describes strict mode.

See [dated evidence](rules.json) for source URLs and version-specific records. Review changes in pricing, connection methods and hosted policy before any current decision.
