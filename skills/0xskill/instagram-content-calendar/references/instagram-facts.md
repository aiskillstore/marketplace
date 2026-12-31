# Instagram facts and import notes (with sources)

Checked 2026-11-11. Instagram changes these numbers; if the user's app differs, trust the app.

## Instagram

| Fact | Detail | Source |
| --- | --- | --- |
| Hashtags | "You can use up to 5 tags on a post" (caption and comments together) | https://help.instagram.com/351460621611097 |
| Carousels | "up to 20 photos and videos as a single post" | https://help.instagram.com/269314186824048 |
| Photo size | kept at up to 1080 px wide when the aspect ratio is between 1.91:1 and 3:4 | https://help.instagram.com/1631821640426723 |
| Reel length | record and edit up to 20 minutes; "Reels over 3 minutes won't be recommended to new audiences" | https://about.instagram.com/features/reels |
| Caption | up to 2,200 characters, 20 @mentions | https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media |
| Search | "For a post to be found in Search, put keywords and hashtags in the caption, not the comments." | https://about.instagram.com/blog/announcements/break-down-how-instagram-search-works/ |
| Music for brands | licensed library is "intended for personal, non-commercial use"; certain business accounts lack access; Meta's Sound Collection (over 14,000 royalty-free tracks) can be used commercially | https://help.instagram.com/402084904469945 |

## Importing the exports

| Tool | How | Source |
| --- | --- | --- |
| Google Calendar | On a computer: Settings → Import & export → choose the `.ics` file → pick a calendar → Import. "You can import with ICS and CSV files on a computer." | https://support.google.com/calendar/answer/37118 |
| Notion | Settings → Import → CSV (or `/csv` on a page); map columns to properties. Notion's help says "Dates import in MM/DD/YYYY format", so export with `--dates us` for Notion. "CSV merges add rows. They don't update existing rows." | https://www.notion.com/help/import-data-into-notion |
| Google Sheets | File → Import → Upload the `.csv`; ISO dates (YYYY-MM-DD) are read as dates | (standard Sheets import) |
| Apple Calendar / Outlook | Open or import the `.ics` file; each post becomes an event | (standard iCalendar) |

Reminders: every event in the `.ics` has one. Google's import help does not say whether it keeps
them, and users report both. After importing, open one event; if it shows no notification, set one
for that calendar under Settings → Event notifications.

Tip for testing: import the `.ics` into a new, separate calendar (for example "Instagram
plan") so it can be hidden or deleted in one step if the plan changes.

## File formats

- **ICS** follows RFC 5545 (iCalendar): https://www.rfc-editor.org/rfc/rfc5545 (checked
  2026-11-11). Times are converted from the plan's time zone to UTC (`...Z`), so every calendar app
  shows the right local time.
- **CSV** follows RFC 4180: https://www.rfc-editor.org/rfc/rfc4180 (checked 2026-11-11). Captions
  keep their line breaks inside quoted fields.
