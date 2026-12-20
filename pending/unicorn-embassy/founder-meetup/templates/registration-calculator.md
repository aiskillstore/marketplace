# How many registrations can we accept?

Get two numbers from the venue in writing: guest chairs and the most guests allowed at once, after crew. Check which areas you can actually use. A bar, terrace or second room counts only if guests can go there and still take part. Never exceed the venue limit.

## Free meetup with standing room

```sh
meetup registrations --target 40 --capacity 40 --venue-limit 55 --seating standing --current 80 --confirmed 80
```

For 40 guests at 50% turnout, aim for 80 accepted registrations. Check a busy night at 65%: 52 guests. With 40 chairs, show the door lead where 12 people can stand. Agree on spare chairs. If the terrace closes and the limit falls to 45, the same list no longer fits.

- With no holds, round 55 / 0.65 down to 84 registrations. At 84 the high forecast rounds up to 55. Close sign-ups and start the waitlist. At 85 it rounds up to 56. Stop taking bookings and arrange more space or another session.
- Try `--cautious-rate 70`: 80 registrations now mean 56 in the high case. If that turnout looks likely, close at 78. Use `--show-rate` for the usual rate. Both take whole percentages.
- In Excel, enter chairs, accepted registrations, unused holds and live offers on Today in C2, D2, J2 and K2. Use 0 for none. Put the guest limit in I5. Choose **Standing** and **Free** in J5 and K5. Change the rates in I7:J7 if needed. Read E2. Enter the guest target in Registrations A2.

In Bangkok, 274 people registered and we estimate about 160 came (roughly 58%). Start at 50% for a free meetup and replace it with the rate from similar events when you can.

## Paid in advance

Use about **78% to 85%** as an outside guide. [Eventtia](https://www.eventtia.com/event-attendance-benchmarks-2026/) found 77.6% of paid registrations checked in. [BigMarker](https://5419875.fs1.hubspotusercontent-na1.net/hubfs/5419875/Resources%202026/2025-26-B2B-Events-Benchmark-Report.pdf#page=6) gives 85% for paid tickets. The groups differ. Neither study isolates advance payment timing. These are not our measurements.

Choose **Paid** or add `--ticket paid`. Plan supplies at 80% and leave room for every ticket holder by default. Keep the high rate at 100% if tickets guarantee entry.

## Dinner or workshop

```sh
meetup registrations --format dinner --target 40 --capacity 40 --current 80 --confirmed 40
```

40 people have seats and 40 wait. Even if only 20 are expected, every accepted guest needs a chair. Use the smaller of chairs and guest limit. Subtract confirmations, holds and live offers in full. Two days before, ask guests to reconfirm. Offer each released seat to one person with a reply deadline. Silence releases a seat only under terms agreed in advance.

## Run one list across all pages

- Keep a [snapshot](registrations.csv) at each check. Replace earlier totals from the same page. Remove duplicates and include companions. Compare the pace with the target before another post.
- `--current` includes accepted, offered, pending and waiting. `--confirmed` counts accepted registrations only. For instant sign-up, set both to the same number. Omit confirmed if unknown. Zero means none. All other applications default to waiting after offers. Set `--waitlisted` if some are pending.
- For standing, subtract unused holds from the venue limit first. Divide by the high rate and round down. Count every live offer as accepted. Do not include a hold again after it becomes an offer. Use `--replacements 3` to test three cancellations followed by three acceptances.
- State the [entry rule](event-page.md) before sign-up. Remind guests a week before, the day before and on the day. Include a cancellation link each time. Close all pages at the cutoff. If demand stays high, offer a stream with permission or repeat the event.
- The forecast can be wrong. The door lead stops entry at the agreed limit even if registered guests are still arriving. For a measured turnout rate, compare arrivals with the same accepted group at the same cutoff. Keep walk-ins separate.
