---
name: instagram-content-calendar
description: Plan Instagram content for a set period and hand it over finished - every post with its date, time, format, what to film or design, and the complete caption written out (hook, body, call to action, at most 5 hashtags) - as a calendar file for Google Calendar, Apple Calendar or Outlook, a table for Notion or Google Sheets, and a readable plan. Handles launches, sales and deadlines, and a bundled script checks dates, time zone, posts per week and captions. Use this whenever someone asks for an Instagram or IG content plan, posting schedule, content calendar, what to post this month, a launch plan for Instagram, captions for the coming weeks, or wants their IG ideas organised into dates, even if they do not say "calendar".
license: MIT. The full text is in LICENSE.txt
compatibility: Needs Node.js 18 or later for the calendar files. No npm packages, no account, no network.
metadata:
  version: "2.0.1"
  updated: "2026-12-25"
---

# Instagram content calendar

The user opens the event on the day, copies the caption and posts. So everything needed has to be
in the event: the finished caption, and before that what to film or design. A plan that leaves the
captions for later leaves most of the work.

You write one file, `plan.json`; the script checks it and makes `calendar.ics` (Google, Apple,
Outlook), `calendar.csv` (Notion, Sheets) and `calendar.md` (to read). Write everything in the
user's language and in the way their account would talk.

## 1. Settle the frame

Take from the request: account, offer, audience, first and last day, posts per week and formats,
time zone, key dates, the apps they use. Use their numbers exactly: someone who can make four
posts will not make five. The script prints the weekday of every date; it has to match what the user
said.

Do not interview them. Choose what is missing and name the choices that matter in your reply. If
they give no posting time, take one that suits the audience's day; no hour is best for every
account, so do not claim one.

**Only true things.** Do not invent prices, contents of the offer, results, reviews, customers or
personal stories; they would be posted under the user's name.

**No homework in the captions.** Each bracket is a caption the user cannot post on a busy day, so
write captions that are complete without the missing fact ("the details are behind the link"). A
short [BRACKET] such as [PRICE] stays only in the post that is about that fact. Facts that would
merely make a post better go into `needs`. The script lists both once at the top of the plan.
Never build a post on something others have to deliver, such as a client's quote, without a version
that works without it.

## 2. Shape the period

Every plan needs a line the follower can feel, not a list of topics:

- **With a launch or deadline**: before it, useful posts on the problem the offer solves; just
  before, what is coming and when; on the day, a clear "it is open" with what, for whom, until
  when; then the questions that stop people from buying, one per post; a last call on the final day
  or the day before. After the deadline, stop selling what can no longer be bought and give people
  a reason to stay. If posts fall between the end of the sale and the end of the plan, use them.
- **Without one**: two or three recurring themes the account can own, in turns.

People buy from accounts worth following, so the body of most posts has to help or entertain also
those who never buy. But whoever is convinced by Tuesday's tip will not go looking for Monday's
announcement: while people can sign up, order or book, most captions end by saying how, in the
words of that post ("Sign-ups close Friday, link in bio"). Put the words and the days into `goal`
and the script counts. Before that, name the day it opens. Without anything to sell, vary the ask:
save, share, a question that is easy to answer, a DM.

## 3. Write every post

- **title**: what the post is, specific enough to picture ("What that clicking noise is").
- **make**: enough to produce it without thinking again. Reel: length, the words on screen in the
  first second, then shot by shot with what is said or shown, filmable alone with a phone.
  Carousel: the text of each slide. Photo: what is in the picture and the light. Story: what to
  show, the words on it, and the sticker (poll, question, countdown, link).
- **caption**: complete and ready to paste.
  - First line: the hook, under 125 characters because the rest is folded away. Take it from the
    user's own trade: a thing on their bench, a mistake their customers make, a sentence they hear
    all the time. "Your chain isn't dirty, it's finished" stops a cyclist; "3 maintenance tips you
    need" fits any account and stops nobody. The words people search for can follow in line two.
  - Body: two to six short lines that give something on their own, such as the steps, the reason or
    the honest answer. This is where a thin plan shows.
  - One call to action, because a reader who is asked for two things does neither. Last, a line with
    two to five specific hashtags. Instagram allows five.

A reel needs the same care as its first line: something starts in the first second and the viewer
wants to see how it ends. A list of tips read to the camera is the idea to replace.

Read only the first lines, in a row, before exporting. Rewrite each one that could belong to
another account in the niche.

Stories are extras: plan them as their own entries, short and quick to make, in the number the
user can keep up.

## 4. Check and export

```sh
node <this skill's folder>/scripts/calendar-export.mjs plan.json
```

`--help` shows the fields of `plan.json`. Add `--dates us` for Notion, whose import documents
MM/DD/YYYY. The script writes nothing until the dates, weekly counts, time zone and every caption
are right, so fix what it lists. Keep `plan.json` out of the way of the user's files, for example
in a `source` folder with `--out` pointing at theirs.

Then read `calendar.md` once as the user would: is each fact about the business from the user, is
each deadline worded right for the day it is posted, does the plan build up? For every bracket left,
try once more to write the caption without it.

If Node.js is missing, write `calendar.csv` and `calendar.md` by hand and say that the calendar file
needs Node.js.

## 5. Hand over

Reply for someone who wants to get going: a table with date, time, format and post; how to import
the file into the app they named (`references/instagram-facts.md` has the steps); the facts you need
from them, as one list; what to film or prepare before the first date; and what you assumed. Say
what the file does, as the script printed it: each event has one reminder and none of them publishes
the post. Leave out how you worked.
