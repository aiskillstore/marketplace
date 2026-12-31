# Application workspace and local checks

Use this for multi-program work or tasks that span sessions. Reuse an existing tracker where possible. One draft revision needs no new workspace. The assistant can handle the commands while the applicant works in natural language.

## Start or resume

Store records in the applicant’s chosen private location, separated by alias and intake. Keep private records and originals outside the skill, its repository and any public archive. On resumption, use the authorized workspace or the last handoff. Ask for a path only if the location is still unclear.

The four tools use Python 3.9+ and the standard library. The tracker requires IANA time zone data. Run from the skill directory or use absolute script paths. Replace the example directory and time zone with the applicant's own.

```bash
CASE="/path/to/private-applications/2028-fall"
python3 scripts/casebook.py init "$CASE" --tz America/New_York --lang en
python3 scripts/casebook.py add "$CASE" uni-a-phd --name "Example University · PhD · 2028 Fall" --track research
python3 scripts/casebook.py board "$CASE"
```

- Use `--lang en` for an English workspace, `--lang zh` for Chinese. New workspaces default to Chinese for backward compatibility. Later commands automatically follow the existing workspace’s settings file. To discuss a Chinese workspace in English, translate the summary while preserving its paths, headings, states and IDs. Keep one authoritative record. Conflicting explicit language flags are rejected before changing files.
- `init` creates the profile, shared tasks, settings and board. It refuses to overwrite a nonempty directory. Use UTC as a clearly marked temporary choice if needed. Review internal dates before changing zones.
- `add` creates an independent program card and task table. Use a short unique ID beginning with a letter or digit, followed by letters, digits, hyphens or underscores. Separate campuses, rounds and intakes. English track names are `research`, `position`, `taught`, `undergraduate`, `exchange`, `summer`, `short`, `fellowship` and `other`. Keep early leads on the shortlist.
- Populate the [applicant profile](../../assets/applicant-profile.md) and [program card](../../assets/program-card.md). Replace starter tasks with actual verified requirements, owners and actions. Without Python, use these templates and the fields below directly in Markdown.
- `board` rebuilds `board.md` from the source files. Edit source tables and cards, since the board is regenerated. The scripts run locally. They cannot check a portal, send mail, schedule reminders or confirm receipt.

## Maintain the records

1. Start at `applicant-profile.md` and `programs/ID/program-card.md`. Read the latest correspondence, original documents, versions and proof of actions. Refresh the board. Earlier intentions alone cannot establish an action or authorization.
2. Edit `shared-tasks.csv` or `programs/ID/tasks.csv` with Python’s CSV reader and writer, `encoding="utf-8-sig"` and `newline=""`. Preserve headers and unrelated rows. Keep external text as plain data. Log nominations, funding, references, score receipt, applications, documents, deposits and registration separately.
3. Preserve originals. Version each file, for example `programs/uni-a-phd/SOP_v03_en.txt`. Use stable fact IDs across languages. Record the prompt, rule source, language, counts, checked version, actual upload and redacted receipt. A translation needs its own length and terminology check.
4. Update decisions, dependencies, the earliest outstanding milestone and the next owner. Regenerate and read the board. Return the current result, location and any step the applicant must handle personally.

| Header | What to enter |
|---|---|
| Task, Owner, Next action | One verifiable action, person responsible and follow-up. For a wait, specify how to recheck. |
| Status | Unverified, To do, In progress, Waiting, Blocked, Done, Not applicable or Cancelled. The last three require evidence or a closure reason to leave the active list. |
| Official deadline, Time zone | YYYY-MM-DD HH:MM with an IANA zone such as America/New_York or UTC. Keep date-only deadlines as YYYY-MM-DD. Leave unknown zones blank. Never invent a last-minute cutoff. |
| Action date | Internal local date in YYYY-MM-DD. Schedule a verification when a deadline is rolling, unknown or ambiguous. |
| Source, Checked | Official location or redacted evidence and the date checked in YYYY-MM-DD. Label provisional dates. |
| Completion evidence | Minimal receipt, confirmation, file version, status or closure reason. Exclude credentials, private links and codes. |

The board shows up to five upcoming convertible deadlines and flags missing zones, daylight saving ambiguities and passed deadlines. Tasks follow the earlier of the action date and local deadline. Submission and reference receipt remain separate.

## Multiple forms

```bash
python3 scripts/casebook.py steps "$CASE" uni-a-phd
```

Run once for an existing program. Keep one row per submission route in `programs/uni-a-phd/steps.csv`. Enter Step, Local version, Portal draft, Submitted version, Status, Evidence, Checked and Next action. Use the same version ID only for the same content. Leave unseen fields empty. Record the actual state, such as Not open, Not started, Unlocked, Draft, Draft saved, Submitted, Received or Withdrawn. Dates for deadlines and follow-ups stay in the task table.

For example, a receipt may cover v1 while the portal has a v2 draft and local work has reached v3. An unlocked mentor form needs its own entry. Check all versions on the board. The script can flag discrepancies and missing proof but cannot authenticate a receipt.

## Check text and related files

Use the exact text intended for submission, without editing notes or excluded headings. Specify whether the final newline counts. Supply only materials that may be processed.

```bash
python3 scripts/check_text.py --lang en "$CASE/programs/uni-a-phd/SOP_v03_en.txt" --words 500 --avoid "Other University"
python3 scripts/check_text.py --lang en highlights.txt --max-items 3 --item-words 10 --words 30
python3 scripts/check_text.py --lang en essay.txt --min-words 200 --words 400
python3 scripts/review_materials.py --lang en current.docx --base original.docx --keep "Publications" --avoid "Old Program"
python3 scripts/review_materials.py --lang en interview.pptx --base original.pptx --allow-slides 14,15 --script talk.docx
python3 scripts/review_materials.py --lang en cv.docx statement.txt interview.pptx
python3 scripts/check_pair.py --lang en --rp proposal.md --cv cv.md --numeric-refs
```

- For standalone checks, `--lang en` selects English messages regardless of the input language. Use `--lang zh` for Chinese. Both detect common placeholders in either language.
- Count whitespace-delimited words, characters with spaces (`--chars`), characters without spaces (`--compact`), UTF-16 code units (`--utf16`) or UTF-8 bytes (`--bytes`). For unspaced Chinese use the required character convention. Repeat `--avoid` for specific old names. Check legitimate prior affiliations manually. In item mode one nonempty line is one item and common list markers are stripped. Enforce each portal box separately.
- Material checks read body text from DOCX, PPTX, TXT and Markdown. The first file and its base must use the same format. Check retained terms, GPA scales, omitted CN patent numbers, slide counts, permitted pages and script order. `--keep` and `--avoid` apply to all current documents including scripts, excluding the base. Review figures, notes, headers and layout visually.
- For the [paired check](rp-cv-check.md), use only fragments intended to appear verbatim in both files. Compare meaning across languages by fact ID rather than forcing the same wording.
- For the three checking commands, exit 0 means none of the specified checks raised a flag, 1 means review and 2 means invalid input or read error. Verify final counts, claims, rules and receipt in authoritative sources.

[中文指南](../workspace.md) · [Skill index](../../SKILL.md#english)
