# Local planner

Use Python 3.11 or later with local time zones. No Python packages or account needed.
From the kit folder, run this line once per terminal session:

```sh
meetup() { python3 skills/founder-meetup/scripts/meetup.py "$@"; }
```

If you installed just the skill, use the full path to [meetup.py](../scripts/meetup.py) instead.
Keep your event folder outside the kit. The names and dates below are for practice.

## Start a meetup

```sh
meetup new ../night --city Oslo --tz Europe/Oslo --date 2027-01-10 --venue Mill
meetup today ../night
meetup done ../night "Event brief" --note "Founders can try a customer question. Free room."
meetup wait ../night Venue --note "Mill: can we use the side door?"
meetup today ../night
```

Leave out the date or venue if it is open. Use `--format dinner` for a private meal.
To include talks or pitches, add `--modules talks,pitches` to new. Other options are partners and recording.
For an existing folder without event.json, use `adopt` instead of new. Review the files it lists.

Use `today` each morning, `next` to start early and `status` for all tasks.
Copy a task name in quotes. Edit owners in event.json.

- `wait` records a question. Add `--approval` for a decision. Use `unwait` when the reply comes.
- `later ../night "Guest list" --until 2027-01-03 --note "Check new totals"` sets a due date.
- `skip` needs a reason. You cannot skip launch requirements for this route. Use `undo` to reopen a task and its dependent decisions.

## Check registrations

`new` with `--capacity 40` starts with 40 guest chairs and zero bookings unless counts are supplied. Existing version 2 plans default to seated entry and use the chairs as the guest limit. For an existing guest list, supply all four counts together, even zeros. Only a complete check sets seats.checked_at.

```sh
meetup change ../night --capacity 40 --venue-limit 55 --seating standing --confirmed 80 --held 0 --offers 0
meetup check ../night --launch
```

- `--capacity` is chairs. `--venue-limit` is total guests allowed at once after crew, including standing. Use `--seating standing` only with venue approval and no seat promise. Choose `--seating seated` for fixed places. Dinner and workshop always require seats.
- Use `--ticket free` (default 50%, high 65%) or `--ticket paid` (prepaid, 80%, high 100%). Override with `--show-rate 55 --cautious-rate 70`. A saved override stays in effect until changed. For a one-off calculation, use [registrations](../templates/registration-calculator.md). Its optional `--rates 40,50,60` compares scenarios without changing the booking rule.
- For a seated event, `--capacity 40 --confirmed 34 --held 2 --offers 2` leaves two seats. To reduce confirmations, holds or offers, include evidence such as `--note "Two guests cancelled by email"`. The history keeps both counts and the reason.
- A room or time change clears chairs, venue limit, standing permission and check time. Keep existing promises and re-enter the counts for the new room. Use the waitlist at zero availability. Check launch again and resolve warnings before sending more.

## Change the venue

Mill cancels. Loft confirms in writing. Preview the move, then save it:

```sh
meetup unwait ../night Venue
meetup change ../night --venue Loft --map https://example.org/loft --dry-run
meetup change ../night --venue Loft --map https://example.org/loft
meetup done ../night Venue --note "Loft confirmed date, seats, entrance and backup in writing"
meetup change ../night --capacity 40 --venue-limit 55 --seating standing --confirmed 80 --held 0 --offers 0
meetup check ../night
```

Only event.json changes. Edit each draft yourself. The search covers visible local text files
(Markdown, TXT, CSV, TSV and HTML) including subfolders. For ICS check DTSTART, DTEND, time zone and LOCATION by hand. For EML verify decoded parts and every embedded attachment. Record the exact file version under manual_checks. A move clears those checks. Use today for the urgent queue even before normal due dates.
Check images, attachments and live pages by hand. Ask before sending the guest draft.

## Plan the evening

```sh
meetup run-show ../night --start 18:00 --end 20:00 --clear 10
meetup run-show ../night
meetup pack ../night --role host
meetup after ../night
```

The first command saves a draft for a small group. Use `--pitch-mode showcase --pitch-count 6` for 48 minutes without judging. Use `--pitch-mode contest --pitch-count 6 --judges 3` for 54 minutes of slots plus 5 for rules, 5 for counting and 5 spare. Judges imply contest if no mode is given. The alternate scores all six teams separately. With no count, replace the placeholder block before rehearsal. The room must be empty by 20:00.
Edit the blocks in event.json, then run the second command to see your changes.
Use `--role tech` or `--role lead` for the rest of the team.
To save a copy, add `> ../night/host.txt` to the host command.

After the event, record any optional count and [team notes](../templates/handover.md).
Use `done` as each task is finished. Run `close ../night` to find missing proof.

## For agents

Append `--json` for plain lines, exit code and command data such as tasks, changes, blocks or scenarios.
Exit 0 means no blocking issue was found. Read manual checks too. Exit 1 means blocked. Exit 2 means fix the input or file.
Use `--dry-run` to preview edits. Set `NO_COLOR` for a terminal without colour. Redirected output has no colour or icons.

## Manual install

Extract the [skill ZIP](https://github.com/unicorn-embassy/founder-meetup-kit/releases/download/v2.2.0/founder-meetup-skill-v2.2.0.zip) into `.agents/skills/` or `.claude/skills/`. Under founder-meetup keep SKILL.md, LICENSE, CREDITS.md and all subfolders. If copying from the kit, also copy the root LICENSE and CREDITS.md beside SKILL.md, the downloads folder for Excel and the root event-places.csv from data into the skill's data folder. From founder-meetup run `python3 ./scripts/meetup.py selftest`. Expect `OK: The venue change and host template both work.` Start a new session.
Other agents can follow [SKILL.md](../SKILL.md) directly.

## What check can see

Keep one private event.json (schema_version 2, created by new). Change core facts through `change`: date (YYYY-MM-DD), start and end (local HH:MM from doors to empty room), venue, map, speakers, partners, teams and deck. Separate multiple names with semicolons. A venue change clears the old map unless supplied. Keep confirmation, date, source and permission to use each fact in your [source log](../templates/fact-sheet.csv). Update both records after a decision.

Edit these sections of event.json as needed. Example entries:

```json
{
  "materials": {
    "invitation": {"file":"invite.md","uses":["date","venue","map"],"recipient":"team-a","channel":"email","sender":"lead","time":"2027-03-10 10:00 Lisbon","context":"Read reply, no prior invitation","promises_seat":true,"decision":"yes","attachments":[]},
    "tickets": {"external":true,"uses":["date","venue"]},
    "full": {"file":"show.mp4","uses":["teams"],"includes":["team-a"]}
  },
  "permissions": {"team-a":{"full":"no"}},
  "registration_open": true
}
```

Run `check ../night`. Register each item, including automatic emails and external pages. Local paths stay under the event folder. Use one line per field in plain text, CSV or Markdown: `Date: 2027-03-19`, `Weekday: Friday`, `Venue: Loft`, `Map: https://example.org/map`. Declare uses even when empty. Labelled fields missing from uses are flagged. Every fact change invalidates all material approvals, including undeclared dependencies. Use `Deadline:` or `Previous date:` for another valid date. Add count_source for Registrations or Attendance and counted: true only for a real count. Label estimates. Check prose, roles, attachments, actual URLs, ticket settings and QR codes yourself. A script cannot verify agreements or read a video.

After checking a changed item, set stale to false. For a live page record verified as described below. List everyone in a cut under includes. Register each attachment by its relative file name in exactly one local material. Under that material set includes to the people in the file, or [] if empty. For example, to attach show.mp4 put "show.mp4" in attachments and use the full record above. For each local release store `{"decision":"yes","version":"file digest from check"}` instead of "no", only after permission for that cut and use. A new edit needs new permission. The file digest differs from the message approval. Copies with the same content must agree on participants and permissions. Review calendar and email files by hand even if renamed. Record the file version in manual_checks.

For a seat confirmation, count the seat first. Standing registration cannot promise a chair. Make the entry terms clear and set `promises_seat` to false for that message. The review checks the current totals and a change needs fresh approval. For a move notice or other message that promises no seat, set `promises_seat` to false. Without that field, the review assumes a seat is promised.

Run `review-message ../night invitation --recipient team-a`. A decision means the organizer selected that person for this offer. First show the exact action and obtain explicit send approval. Only then copy the printed version into approved and log who approved it. Run again. Clear expired approval before a new review. Record delivery as sent or unknown to stop retries. Never infer consent from a matching version.

## Day plan

To write a custom plan, replace the show section of event.json with a plan like this one. Times are local within one day. Use unique crew IDs per person, even when one person holds two jobs. Example:

```json
{"version":"v1","start":"18:00","end":"20:00","clear":10,"blocks":[
  {"name":"Welcome","minutes":10,"pages":2,"crew":{"host":"A","door":"B"}},
  {"name":"Pitches","minutes":0,"pitch":4,"talk":3,"questions":4,"switch":1,"judges":3,"spares":2,"pages":20,"crew":{"host":"A","timer":"B"}},
  {"name":"Meet","minutes":40,"pages":1,"crew":{"host":"A"}}
]}
```

Run `run-show night`, then `delay night --minutes 15`. Set at to HH:MM on a fixed start. A pitch block calculates minutes from team count, talk, questions per team, optional writing minutes, switches and final handover. By default handover equals switch. Set handover to 0 only when the next block owns the transition. Six teams at 3 + 4 + 1 take 48 minutes including handover. Add writing: 1 for another minute per team. Include real page counts. On a change, update version, blocks and counts, verify the PDF, then clear show.stale. Use `pack night --role host` (or tech, lead) for the schedule and role notes. Add a "cue" string to each block for your own instructions. For longer checklists, use the [host card](../templates/host-script.md), [tech check](../templates/tech-check.md) and [team roles](../templates/roles.md).

Run `after night` for outstanding work. Record delivery proof, set registration_open to false after checking every route, then run `close night`. This audits the record only. Resolve open tasks and manual checks before calling the event closed.

## Final handover

A normal pack is a draft. For a remote night, have the lead rehearse offline and confirm the handoff with a note. Set facts.deck with change before signing off. Assign crew in every block. Record page counts and the checked show and deck versions. Example handover field in event.json:

```json
{"handover":{"version":"v1","deck":"slides-v1","pages":23,"entrance":"East door",
 "lead":"A","backup":"E","backups":{"host":"E","door":"F","timer":"G"},
 "late":"A may cut the welcome by 5 minutes. Keep promised starts and pack-up.",
 "offline":"B has a second laptop and paper notes. Use paper cards.",
 "rehearsal":"A tested all pages on both laptops and accepted the plan."}}
```

After the rehearsal, record `done night show --note "Checked slides and roles offline"`. For a remote event, fill in handover first and record `done night handoff --note "Lead accepted the plan"`. If the schedule, crew or deck changes, use `undo night show`, restore the updated handover and repeat both checks. Changing a version label is not enough.

Run `pack night --role lead --final` and save the output only if it passes. Repeat for host and tech. Give the lead local copies of the slides, [rules](../templates/scorecard.md), [desk](../templates/pitch-desk.html), printed cards and [return sheet](../templates/handover.md). A change clears handover. Rehearse again.

## Delivery log

Copy [promises.csv](../templates/promises.csv) to the event folder. Replace example rows. Use one partner_id and promise_id pair per commitment. Record owner, due_date and promise. For delivery set status to delivered, live_link_or_file to the proof and delivered_to_partner_on to YYYY-MM-DD. The first `after` or `close` remembers promises.csv in event.json as `promise_log`. If you rename it, set that field to the new CSV filename in the same folder. A missing log blocks closure. If partners made no commitments and there is no log, explain why in `no_promises`. Run after and close --strict against the same file. Move old JSON promises to this log only after matching every ID and receipt. Until then, unresolved legacy entries still block closure.

## Choose a path and tools

[Choose a route](event-formats.md) before creating a folder. Use --kickoff YYYY-MM-DD to replay a plan. Default is today in the event city. Short plans compress early deadlines. Conference deadlines are trial defaults. Use later with --until for fixed supplier dates.

| Command after meetup | Input and result |
|---|---|
| registrations | [Confirmations and capacity](../templates/registration-calculator.md) |
| floor FILE | [Price and cash dates](../templates/partner-proposal.md) |
| places --city Oslo | Search the bundled directory. See local, national and global groups. Add --country for an unknown city. Filter by --kind, --audience or --free. Site timing is separate from our suggested days. The site does not list language, so only --language unknown matches. Override with --file FILE. |
| distribution FILE | [Channel states](../stages/12-distribution.md) and next check |
| tracks FILE --capacity 600 --transfer 10 | [Parallel rooms](conference.md), peak bookings and conflicts |

## Manual checks and closure

Use change --start 18:00 --end 20:00 on the folder (put the folder after change). Use run-show without times when facts are set. After changes align show times, review the blocks, increment the version and clear stale. A draft plan is for one room. Use delay to see overruns and fixed starts. Check promised slots before cutting.

For each live material, open the final destination as a guest. Record verified on that item. Check also the actual ticket settings, automatic alerts, calendar and scheduled reminders after a move. Save that evidence in manual_checks.platform, including a reason if there are no live systems. For a PDF or poster, inspect the file, scan any codes and paste the exact version from check into manual_checks keyed by its relative filename. Example fields in event.json:

```json
{
  "materials":{"tickets":{"external":true,"uses":["venue","date","start","end"],"verified":{"by":"Lead","date":"2027-03-18","url":"https://example.org/tickets","proof":"Test reached the right event and map"}}},
  "manual_checks":{"platform":{"by":"Lead","date":"2027-03-18","proof":"Reminders and entry rules checked"},
                   "cover.png":{"by":"Editor","date":"2027-03-18","proof":"Time and crop checked","version":"paste digest here"}}
}
```

These are human records. No service is queried. Review unregistered copies too. Remove unreadable links from the folder. Run `close ../night --strict --json` for a gate: can_close is false for any blocker, manual check or open task. Without --strict an audit may exit 0 with issues. Use done with evidence or skip with a reason. If no materials were needed, register the private handover as a local file.
