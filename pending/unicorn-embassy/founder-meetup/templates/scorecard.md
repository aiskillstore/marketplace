# Pitch producer | One round, one promise

Choose a mode before opening entries.

| Mode | Accept | Output | Order |
| --- | --- | --- | --- |
| Practice | A decision the team can change | Private notes, no rank | Put a volunteer first |
| Showcase | A working example relevant to guests | Demonstration and a place to meet | Alternate familiar and technical tasks |
| Early product contest | Target user has tried the core task; comparable stage | Published prize rule and private notes | Witnessed random draw |
| Investment review | Stage and sector fit the investor mandate | Only confirmed meetings or reviews | Separate process: verify market, economics, team and terms privately |

The [card](judge-card.pdf) and [desk](pitch-desk.html) are for the early product contest. Rebuild the criteria for other goals. A good presentation does not verify the business.

## Build a shortlist

- Pick one gap: for example, products tested by small retailers. Ask accelerator demo leads for recent tests, operators for pilots they hosted, and local product communities for public demos. Offer a relevant audience, a specific review and time to meet. State what is actually confirmed. Track eligible entries by source, including the open call. No reserved slots for referrals.
- Publish stage, deadline and time zone, what may be public, language and access options, prize and tie terms, review criteria, conflict rule, recording choices and correction window. Never require permission to publish a clip for a score.
- Intake: ID ___ / stage ___ / user and last real task ___ / evidence with dates and base ___ / way to reach buyers ___ / next test ___ / request for this room ___ / public-safe slides or accessible equivalent ___ / availability ___ / private access needs channel ___.
- Gate: correct stage, relevant task, no private customer material, available for the full round. Request redaction or clarification once on the same deadline for all. A team with only a plan can join practice. A sales presentation for an unrelated service is out of scope.
- Two independent readers use the same five rows below. Hide logos and referral source where practical. Both log evidence before seeing the other score. A split eligibility decision or a row gap of 3+ gets a third independent read. Resolve eligibility by majority and use the median per row for three readers, otherwise the mean. Sort eligible entries by mean of rows. Draw tied places at the cut with a witness. Keep the next eligible team on standby by agreement with a release time. Start the live score from zero.
- Example gates: seven days out shortlist; three days out timed run; one day out freeze files. For a shorter launch keep the gates in order. If a team misses a published gate after agreed accommodations, call the reserve before the draw. If the reserve has not rehearsed, leave the slot open. No surprise substitutions after the round starts.

## Common brief for founders and judges

Example clock: 0:00 user and workaround / 0:30 show the task / 1:05 actions and dates / 1:45 route to a buyer / 2:25 next test and request / 3:00 stop. Try it with a fresh listener. Can they explain what the user did and what was only planned? Rehearse with still images if the demo fails. Clear names and screenshots for stage use.

Circle the highest level fully shown. Read each row from left to right. Ignore accent, applause, design and outside knowledge. A missing claim gets 1 if you heard the full pitch and Q&A. A missed part goes to the chair. Do not infer that an unshown claim is false.

| Row | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- |
| Problem | No user named | User named, task unclear | User and task named | A real case shows the workaround | The case shows its cost in time, money or risk |
| Product | No solution shown | A list of features | A specific step in the task | Example from input to result | Same task compared with the old way; limits clear |
| Evidence | No outside signal | Interest or sign-ups only | A target user tried the core task | A user returned or made a real commitment | Repeat use or commitments shown with base and dates |
| Reach | No buyer or route | Buyer or channel only | Buyer and a way to reach them | Route tried with target buyers | Tried route with counts at each step and cost or effort |
| Next test | No test | A goal only | A test with a target group | A measure and a deadline too | A cutoff and what changes if it is missed |

Keep ___ / Question about a claim ___ / Next test and result that would change your mind ___.

## Chair's checks

Recruit for direct experience: a buyer who ran a trial, a builder who shipped to this audience and a person who sold to it. Ask each for one sample note and full availability. Choose judges who can distinguish a claim from evidence. Brief an alternate to watch and score the entire round independently. Use that complete set only under the replacement rule.

Review every judge-team pair privately. Investment, current advice, close personal tie, paid work or a direct competitive stake: reassign before the draw. A passing acquaintance goes to the chair for a recorded decision. For a late conflict withdraw from questions, scoring and discussion of that team. Use an independent deputy if the chair is involved. No sponsor veto.

Before doors have everyone score the same non-entry. Example: one target user completed the task once, 50 others signed up. Evidence = 3. Ask what would justify 4. Set the standard before seeing the first live team. Draw slots, record the order, rotate who asks first. Keep introductions equal.

- Use `--pitch-mode contest --pitch-count 6 --judges 3` for six teams. Print 18 cards plus 6 for an independent alternate. With three judges, a single recusal stops the award. For an unranked demo use `--pitch-mode showcase --pitch-count 6`.
- For a custom contest use writing=1, switch=1 and handover=1. A 60-minute contest: 5 rules + 5 x (3 pitch + 4 Q&A + 1 private writing + 1 change) + 5 vote + 5 spare. A 60-minute showcase can fit 6 x 8 + 12 if writing and change can overlap and the rehearsal proves it. Ten contest teams need 90 minutes for slots alone; add a break, rules, voting and reserve.
- Start on the first word. Show 60 seconds, 10 seconds, stop. Reset for questions. One question on growth, one on risk, then a gap in evidence. Rotate leads across teams. Cue the next speaker during Q&A. Blind the panel to others' scores and live votes. Collect cards as each slot ends. Freeze the timer for house failures; restore the lost time. Use the same fallback rule for all team demo failures.
- Card log: team ___ / slot ___ / actual times ___ / first judge ___ / clear IDs ___ / conflicts ___ / missed ___ / check by ___ / notes delivered ___.
- Count expected cards as judges x teams, including marked withdrawals. For a missed presentation replace that judge across the whole round with the alternate who saw it all. Keep the mapping. If no eligible full set is possible, hold the award for a common re-review under the published rules. Never convert a missing card to X.

## Score desk | publish this method before entries open

Download [the desk](pitch-desk.html) and open it offline. Try the example before entering real cards. Set counts, click New round and assign fixed IDs. One cell = five digits in row order. X only for a documented recusal. Save JSON after every team and verify downloads. Keep cards, ID key and data private. Record corrections with time, reason and both readers. The page does not keep an audit history or automatically save changes.

1. Each card is the mean of five integers from 1 to 5. Raw is the mean of eligible cards. Require three independent cards per team.
2. With withdrawals require at least three actual teams scored by everyone. These minima are house rules, not evidence of statistical precision. Otherwise hold. For each judge, compute their mean on those common teams. The offset is the mean of those judge means minus that judge's mean.
3. Add the offset to each eligible card. Average those adjusted cards by team. Highest unrounded index wins. Share first for an exact tie; agree how to split a prize in advance. This model assumes a constant difference in severity. It cannot correct different tastes or scale ranges. Never clip adjusted values, normalise isolated heats or change methods after seeing who wins. With a full panel offsets sum to zero.
4. A three-point gap on any row triggers a paper check, not forced agreement. Also check whether removing one judge would reverse the raw leaders on their common cards. Record sensitivity; do not drop a vote for disagreeing. A second reader checks IDs, digits, conflicts and sums before release. If isolated heats feed one prize, send a fixed number from each to a new common final.
5. Give every team a private note on the deciding row, one open question and a low-cost test. Example: "The award went to a team that showed repeat use. We saw sign-ups in your pitch. Of the people who signed up last month, how many finished the task twice?" Use only if true. Keep dissent visible. Remove personal remarks and private details. Offer a fixed window for factual or transcription errors, a review by an uninvolved chair and a time for corrections. Never forward the whole score file.

Try example: common judge means 2, 3, 3, 4. The fourth team lacks the strict judge. Its raw 4.333 becomes 4.000, tied with team 2.

## Audience award | separate count

Choose eligible guests before ticketing. Example: checked-in audience only, exclude staff, judges and all team members. One choice, one ballot, equal top counts share the award. No live results. Open only after the final Q&A. Announce close time and time zone. Provide paper and an accessible way to mark a choice privately.

Issue one marked paper ballot or single-use code against a checked-in badge. Mark issue in one shared register. For digital voting require a single central redemption record that accepts each code once, including simultaneous attempts. Test reuse, an unissued code, close time and an inaccessible phone. Display the form link only. Codes can be passed on, so use supervised paper for a valuable award. To replace a code, void the unused original first. Do not store a voter-to-choice list.

Eligible ___ / issued once ___ / voided ___ / replacement ___ / returned ___ / rejected with reason ___ / valid ___ / totals by team ___ / verified by two counters ___.

Valid plus rejected must reconcile to returned. Count one accepted choice per live credential at most. Investigate repeats, missing batches and totals above issue. Never subtract a suspicious burst based on timing alone. Hold if unresolved. If the system fails halfway and prior redemptions cannot be checked, void the entire round and run one controlled paper revote with the same electorate if still possible. Otherwise withhold the award. A later community survey answers another question.
