# One-off conference | Control desk

Example numbers below are for rehearsal only. Replace them with a venue-approved plan, timed walks and a staffed load test.

## Check one day at a time

Copy the [room grid](../templates/tracks.csv). List every speaker, host and technician by stable ID in crew, separated by semicolons. Use local HH:MM. Enter guest seats after crew, plus actual bookings or a clearly labelled demand scenario. Run `meetup tracks FILE --capacity 600 --transfer 10`. Use the slowest tested walk in minutes. The checker flags shared crew, room overlap, impossible moves and peak simultaneous bookings. Keep a separate site limit for people outside sessions. Recheck every change and give each room its own [run sheet](../templates/run-sheet.csv).

## Build the grid from conflicts

Ask for first and second session choices. For each pair of talks count guests who chose both. Separate high-overlap pairs. Place the highest demand in the largest suitable room. Write the overflow or repeat decision before printing. Confirm rights, captions and staff for a relay. Keep a single current schedule with revision time on screens, at doors and with leads.

| Time | Room / usable places | First choices / second destination | Owner + relief | Speaker / AV / captions ready | Route time incl. seating | Full-room alternative |
| --- | --- | --- | --- | --- | --- | --- |
| | | | | | | |

Example: 420 people choose a 300-place room first. Move the talk, repeat it or confirm 120 equivalent places before advertising availability. A building with spare seats can still have a full room. Put redirection signs before the last turn. Stagger adjacent releases only if people can still make linked sessions. If a room runs late, cut local extras and keep the shared restart.

## Test five-minute waves

Time complete transactions including badge handoff. Run exceptions separately. For each step, capacity per interval = round down(stations x seconds available / seconds per person). Use the slowest step for a simple continuous line. For separate queues model each one with its own inputs. Next backlog = max(0, previous backlog + arrivals - completions possible). Backlog is in people, not minutes.

| Example | Arrivals | Start queue | 6 desks at 15 s | 3 printers at 10 s | End queue |
| --- | ---: | ---: | ---: | ---: | ---: |
| 08:30 | 180 | 0 | 120 | 90 | 90 |
| 08:35 | 120 | 90 | 120 | 90 | 120 |
| 08:40 | 60 | 120 | 120 | 90 | 90 |

This is an optimistic steady-flow example with no start-up delay or faults. It does not approve a queue of 120 people. A seventh desk cannot fix printing. Try preprinted badges, more printing capacity or earlier pickup and rerun. At 20% slower service the same printers handle 75 in five minutes. Rehearse a dead printer and a lost network too.

Route before check-in: ready passes / accessible assistance / corrections and missing tickets / speakers and crew. Check exits and re-entry independently. Use trained staff for safety duties. Mark a venue-approved intervention point well before the line would touch stairs, traffic or exits. Give a person authority to redirect arrivals there. Watch the next bottleneck at coffee, toilets, lifts and cloakroom.

Sync devices before doors. Test a duplicate across two devices without network. If they cannot share status, assign each ticket range to one desk with one protected list or use a tested local shared service. Keep a single exception register. Reconcile before re-enabling all desks. Do not use scan totals alone as live occupancy.

## Staff the moments that overlap

At every transition list simultaneous posts: control, door lead, entry lanes, printers, exceptions, access, route junctions, room chairs, speaker runners, backstage, AV, caption support, conduct and qualified site staff. Add relief and absent-person coverage by shift. Count posts, not a ratio of volunteers to guests. The session chair stays with the audience. A runner finds the next speaker. A floor lead owns the path between rooms.

Post ___ / start-end ___ / named backup ___ / radio and fallback ___ / normal state ___ / call when ___ / never do ___ / handover confirmed ___.
Brief with one live case: "Room C full, 40 heading here." Expect location, fact, action requested and read-back. Keep sensitive incident details off the open channel. At shift end require a verbal handoff before leaving the post.

## Lock spending in stages

For each line: item ___ / fixed, per person or step cost ___ / quantity ___ / quote including mandatory charges ___ / due date ___ / refundable until ___ / loss if cancelled today ___ / next increase ___ / owner ___.

Count guest passes, crew meals, captioning, security, radios, cleaning, power, internet, extra hours, registration devices and refunds. Keep in-kind support against the exact expense it replaces. Do not count it again as cash. Model low, expected and high attendance; rerun when an extra room or crew shift triggers a price step.

Example in arbitrary units: fixed 18,000 + 100 free places at 12 each - 6,000 committed cash support = 13,200. Net ticket 45 less 12 variable = 33. Break-even is 400 paid tickets before any extra cost step. At 350 the gap is 1,650. If net per ticket is zero or negative, more paid seats cannot cover a positive fixed gap.

Next non-refundable date ___ / unrestricted cash before then ___ / payments due ___ / cash needed for refunds ___ / maximum approved loss ___ / smaller safe format ___ / decision owner and date ___.
A late sponsor payment can leave a cash gap even at break-even. If the downside exceeds the approved loss or payments cannot be met, reduce scope or move the date before the next commitment. Protect safe staffing, access and promised outcomes. Afterward record actual peak queues, turnaways, fulfilled meetings, materials delivered and money still due.
