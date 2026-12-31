---
name: dashmason
description: Finished React designs for dashboards and admin pages, with typed props and one colour that sets all others. Use when building, extending or restyling a dashboard, an admin page, a back office, or a stat card, chart, table, menu, form or other part of one.
---

# Dashboards from finished parts

Do not draw a part yourself that is on the list below. You choose the parts and bring the data, the helper places the files.

`helper` stands for `node <folder of this file>/helper/helper.mjs`, which needs no internet. With an MCP server the tools have the same names.

**Is there an address with `?mix=` in it?** Somebody has put this dashboard together on the website. Give the whole address to `helper build "<address>"`: it writes every page as it stands there. Do not swap a design, leave a page out or lay one out anew. If the helper does not have some of its designs, it writes nothing and names them: tell the person which, and ask before you put others in their place. Go on with "After an address" below.

**Is there a `dashboard.json` in the project?** Go on with "Extending a dashboard" below.

## How to work without an address

1. **Know the business.** Who opens this page in the morning, and what do they decide with it? Write that down in one sentence. Use the data of the project if there is any.
2. **Find the lead.** What shape does the work of this business have? The table under "How the page is laid out" names the part that leads, and an order. Then pick 4 to 7 parts in all. `helper list calendar board` shows the designs of a part.
   Is there something only this business has, and no part shows it? See "A part of your own".
3. **Have a project.** In an empty folder:
   `npm create vite@9.4.2 start -- --template react-ts && mv start/* start/.[!.]* . && rmdir start && npm install lucide-react@1.96.0 && npm pkg set name=dashboard && rm -r README.md public/icons.svg src/assets src/App.* src/index.css`
   In `src/main.tsx` render `Dashboard` from `./dashboard` in place of `App`, and take out the line with `index.css`. Set title and language in `index.html`, and a sign of this business in `public/favicon.svg`.
4. **Read the props:** `helper guide stat table line-chart`. All designs of a part take the same props.
5. **Build the page** with your own mix and colour, and the props of every part under its name, a second table under `table-2`:
   `echo '{ "stat": { "items": [...] }, "table": { "columns": [...], "rows": [...] } }' | helper build "header/sheet, own/plan | list/sheet, bar-chart/sheet | status/sheet, stat/sheet" --data - --brand "#rrggbb"`
   Give only one entry for each part, but all columns of a table: they decide how much room it gets.
   A comma begins a new row, `|` puts parts beside each other, `+` one below the other in the same column. With commas alone the helper arranges the page. The largest part of a row gets the most room. `own/plan` keeps a place for a part of your own in `plan.tsx`.
   It writes `parts/`, `dashboard.tsx`, `dashboard.css` and `dashboard-data.tsx`, now normal files of the project, and says when a part gets less room than it needs. For one part in an existing page: `helper add table/soft`.
6. **Make it work.** Write `dashboard-data.tsx` anew: the records of the day once, and for every part a function that makes its props from them. Keep the records in one `useState` in `dashboard.tsx`: `<StatSoft {...data.stat(orders)} />`, `<ListSoft {...data.list(orders)} onChange={confirm} />`. A press on "Confirm" in the list then changes the figure and the row in the table too.
7. **Check it.** Run the type check that `build` names. Then look at pictures of the page at 1440, 1180, 1024 and 390 px, light and dark, press the buttons and open the menus. This line in the browser names what is too wide, not what is too high:
   `[...document.querySelectorAll('.dashboard *')].filter(e => { const s = getComputedStyle(e), open = s.overflowX == 'visible'; return s.clipPath == 'none' && e.clientWidth > 1 && e.scrollWidth - e.clientWidth > (open ? 20 : 1) && (!open || e.matches('.dashboard-row > *')) })`
   Correct what is cut, empty or wrong before you say it is done.

## After an address

- `pages/<name>.tsx` is what stands on a page, `pages/<name>-data.tsx` its example data, `pages/index.tsx` the menu, `designs.ts` the design of every part.
- Put the data of the project in place of the made-up data, and keep the names of the props.
- Open every page once and compare it with the address.

## Extending a dashboard

- **Read `dashboard.json` first.** It holds the designs, the colours and the pages.
- **A page more:** `helper page "Suppliers" "table, bar-chart"`. Parts without a design take those of this dashboard. A page that is there gets the parts added. `--data` brings your data.
- **Another look:** `helper change table/soft chart=bar-chart/soft`, `helper change --colours berry --theme dark --amount quiet`. Calm to bold: `white`, `quiet`, `soft`, `full`. Ready pairs: red `ake` `china`, orange `blaze` `tangerine`, pink `berry`, yellow `cheddar`, green `summer`, teal `youth`, blue `phthalo` `magnolia` `papaya`, plum `frills` `twilight`, purple `cabbage`. Orange or yellow alone turns brown, so take a pair.
- **What the project has changed stays.** Where the helper leaves a file alone, it prints the lines that belong in it: put them in. `--force` throws the changes of the project away, so ask first.
- **Stay in the set.** No second table design, no other library. If no part fits, draw one: `own/claims` keeps a place for it, see "A part of your own".

## How the page is laid out

Two businesses get two pages, not one page in two colours. Take the row that fits, then change it.

| The work | Leads | Such as |
| --- | --- | --- |
| Several rooms, people or machines share one day: a hotel, a hair salon, a workshop | a part of your own, a lane for each | `header/sheet, own/plan \| list/sheet, bar-chart/sheet \| status/sheet, stat/sheet` |
| One team has dates over the week: a law office, a hall for hire, a language school | `calendar` | `header/soft, calendar/soft \| list/soft + progress/soft, stat/soft` |
| Things pass through stages: a repair shop, an agency, a laundry | `board` | `header/two-tone, board/two-tone, status/two-tone \| progress/two-tone` |
| The place decides who does it next: a housing office, a field service, a chain of shops | `map` | `header/sheet, map/sheet, list/sheet \| bar-chart/sheet` |
| People wait for an answer or a decision: support, lettings, an insurer | `list` | `header/soft, status/soft \| list/soft + pie/soft, stat/soft` |
| Records are looked up all day: a wholesaler, a library, accounting | `table` | `side-menu/sheet, header/sheet, table/sheet, stat/sheet, bar-chart/sheet \| list/sheet` |
| Numbers are steered over weeks: an online shop, subscriptions, a restaurant group | `line-chart` | `header/two-tone, line-chart/two-tone \| pie/two-tone, stat/two-tone, table/two-tone` |

- **The lead stands first and largest.** Where people work through a day, a board or a map, the figures stand below it or only in the `header`. `stat` needs a row of its own.
- **No holes.** Parts beside each other end at about the same height. Under a short one goes another with `+`.
- **Choose the set for the people, not because it comes first.** Soft: round blocks with much air, for places that look after guests or members. Sheet: one calm surface with lines, for many records and long hours at the screen. Two-tone: blocks of strong colour, for a glance across a workshop or a wall. Stay in one set for the whole page.
- **Let one part stand out,** best the lead. Take a design with a look of its own: `helper list <part>` tells the idea of each and where to see it. Free ones of that kind are Nest of 26 parts and Drums of `stat` and `bar-chart`. One to three such parts on a page.
- `side-menu` only when there are more pages, and then build the second one too.

### A part of your own

A plan of the rooms, a stock that runs out: often the best part of the page. `own/...` writes an empty card with a heading. Give it the shapes of your set, the colours of `parts/theme.css`, real buttons, and a drawing that says it at a glance, not one more table.

## What belongs on the page

- Every part answers a question of this business, or it is not there.
- A figure alone says little. Give it a change, a target or a history, and say which way is good: `goodWhen: 'down'` for costs, waiting times, cancellations.
- Work comes before statistics: what is late, open or missing stands higher than what went well.
- Where something waits, the next step stands beside it: call back, confirm, order more.
- A table needs about 150 px for each column, a button counts as one: four fit into the wide place, three into the narrow one, six into a row of its own.
- The page has one heading that says what it is and for which day. `header` brings it, else write an `<h1>`.

Leave out: a greeting, "Quick actions" that only repeat the menu, a card with advice, a second chart of the same numbers.

## Which part for which job

- `side-menu`: Moving between the pages of the product. It wraps the page.
- `header`: Name of the page, search, notices and the person who is signed in.
- `tabs`: Two to seven views of the same thing, one open at a time.
- `steps`: How far one thing is in a fixed order, with a button for the next step.
- `search`: A search line with the filters that are on, above a list.
- `filter-bar`: Several filters at once above a table, a board or a map.
- `button`: One action, with its busy and switched-off state.
- `menu`: Further actions on one row or card.
- `board`: Work that moves through stages. Cards are pulled on.
- `stat`: Three or four figures that answer: how are we doing?
- `bar-chart`: Comparing up to about twelve days, products or places.
- `line-chart`: One figure over time, on its own or against an earlier time.
- `pie`: How a whole is shared out among two to five parts, never over time.
- `progress`: How much of a goal or a batch is done.
- `status`: The state of several records, with a button for the one that is picked.
- `avatar`: Who works on something, and who is there.
- `table`: Records that people look up, sort and pick: orders, bookings, invoices.
- `list`: What needs doing next, a few entries, each with the button for it.
- `calendar`: Events of a month and a week, to add, change and move.
- `map`: Places and routes, where the place matters for the decision.
- `alert`: A message after something happened: done, needs a look, failed.
- `chat`: Talking with customers and in the team about one record.

For one question each: `stat-one` today against yesterday, `stat-versus` this week against last, `stat-goal` on the way to a goal, `stat-live` this minute, `stat-made-of` one figure and its parts, `stat-well` whether everything runs, `stat-many` up to thirty figures, `bar-goal` days and a goal, `bar-versus` two weeks by day, `bar-many` up to ninety days, `bar-up-down` won and lost, `bar-ranking` who leads, `bar-build` how a total comes about, `bar-spread` which size is usual, `bar-average` days and their average, `line-several` two to seven at once, `line-year` this year and the last, `line-next` what is expected, `area-one` one amount growing, `area-layers` a whole and its parts over time, `area-share` shares that shift, `area-goal` over or under a line, `gauge` good, fair or bad, `funnel` where people leave, `network` what hangs on what, `busy-hours` the busiest hours, `year-days` every day of a year, `rank-race` who passed whom, `time-plan` tasks on their days, `uptime` days without a fault, `row-charts` small charts in rows.

For forms, windows and pages of their own: `breadcrumbs`, `page-numbers`, `accordion`, `form-fields`, `dropdown`, `date`, `choice`, `switch`, `slider`, `tags`, `upload`, `access`, `tree`, `bill`, `viewer`, `popup`, `tooltip`, `empty`, `loading`. `helper list <part>` says what each is for.

## Colours

- Set one colour, `--ui-brand`, and nothing else. The parts work out their other colours from it. Take the company's, or one that fits the business, not blue or purple out of habit. A brown that turns pink when it is pale needs more yellow.
- Dark is `data-theme="dark"` on `<html>`.
- Do not restyle parts from outside. Take another design of the same part.
- For something of your own on the page use the names in `parts/theme.css`: `--ui-page` behind everything, `--ui-card` for surfaces, `--ui-text` and `--ui-muted` for words, `--ui-c1` for what is chosen or done, `--ui-c4` only for what needs a look.
- Colour never speaks alone, a word or sign says it too. Words need 4.5 to 1 against what is behind them.

## Mistakes AI makes with dashboards

- **Numbers that contradict each other.** Work out the figure at the top, the end of the chart and the sum of the table from one list.
- **Data from nowhere.** Example data looks like this business: real kinds of names, prices, times and units from its country, no "John Doe", no round numbers everywhere. Say in a comment that it is made up.
- **Dates that do not fit.** All parts speak about the same day, and nothing finished lies in the future.
- **Dead ends.** Every link and button leads somewhere or is not there. Set `selectable: false` on a table unless something happens with the picked rows.
- **Decoration:** gradients, glowing edges, emoji as icons, capitals for small headings, cards inside cards, an animation when the page opens. What opens or moves glides already (`parts/glide.ts`).
- **Words for programmers.** People say "Not paid yet", not "Status: pending".
- **One language.** Set `locale` and `currency` on every part that takes them, and `labels` when the page is not in English.
