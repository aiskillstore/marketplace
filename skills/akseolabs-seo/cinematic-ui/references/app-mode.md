# App Mode — Precision Instrument Craft

Use this reference for dashboards, back offices, consoles, internal tools and the signed-in side of SaaS.
It supersedes Site Mode's casting, grade, storyboard and award-pass defaults for these products.
The playhead is **the task**: routes, records, filters and decisions. The same crew needs to see what
changed, act on it and get back to work hundreds of times per shift.

**Before laying out any App Mode screen, read the [5-Axis SaaS Workspace Engine](saas-archetypes.md).**
Start with Phase 0. No shell, palette, or component kit comes first.

## First-Principles Active Thinking Protocol

Use The Shift & Jobs for evidence. Run [Phase 0](saas-archetypes.md#phase-0-first-principles-workspace-thinking-protocol)
in the brief before drawing the shell or choosing surfaces and components.

1. **Desk artifact.** Name what the operator used before software and what they did with it.
2. **Object geometry.** Identify the relationship that must stay visible during the decision.
3. **Worst-minute bottleneck.** Say what becomes hard to see or compare and what a wrong call costs.
4. **Kill the obvious.** In six lines, name and reject template A, derive two genuinely different
   spatial hypotheses B and C, pick one, and state how an operator can prove it works.
5. **Custom instrument.** Invent one domain-native visual tool on the primary screen that a stock
   card arrangement cannot replace. State what it lets the operator see or do.

Use the five axes afterward to critique the invention. The named patterns are coordinates, not a
menu. Never infer a style from the industry label. Run the App Anti-Template Lock on the sketch.

**Precision Instrument Craft is the default.** Benchmark Linear for dense lists and continuity, Stripe
Dashboard for operational clarity, Vercel for compact telemetry, Raycast for object search, and Attio
for fast inline record work. Use these as standards of execution, not as layouts or brand skins to copy.

**Film director casting is opt-in only.** Cast a director or grade from film if the user explicitly asks
for a themed or film-styled app. Then borrow a mechanism that improves the work, such as a spatial
overview or a timed handoff. Do not trade away legibility, density, focus, state coverage or accessible
status. A marketing site and its signed-in app may make different choices.

## The Shift & Jobs

Name who works the shift, on which screens, for how long, what interrupts them and what the worst
minute looks like. Write the three most frequent jobs and one rare high-stakes job. A view earns its
place by answering one of those jobs. A useful test is: *during [shift], [crew] can [job] without [failure]*.

Use the product's core record and real lifecycle, not a set of generic cards. Keep the same record ID,
name and readable state mark across lists, inspectors, timelines and palette results. Ask for the real
fields, volumes, long and missing values, screenshots of the current tool, and the brand mark once.
Labels, units, empty-state copy, error recovery and undo name the work in product language.

Plan coverage per view: job, scope (overview/list/record/field), first thing to notice, rows visible at
1440 × 900 and 1280 × 800, entry and return point, reachable states, keys and phone job. Put the
custom instrument where the bottleneck occurs. Use that space for the decision, not four equal KPI boxes.

## Lighting Plan — attention hierarchy

- **Exceptions first.** Put the most urgent actionable anomaly in the first scan path, with its scope
  and next action. No alert calls for attention on a calm screen. Chrome and routine data remain readable.
- **One lit region.** Spend the strongest contrast, space and accent on the decision. Use alignment and
  spacing before adding a divider. Avoid boxing and decorating everything to the same degree.
- **Answer before trend.** Put the current value or operational conclusion before supporting evidence.
  When a chart earns its place, pair it with that answer and a usable next action.

### Accent and Status are separate systems

- **Accent** means a human must act here. Mark the exception within a view, not every row of an actionable
  queue. A primary button can use neutral high contrast. The accent is not general-purpose decoration.
- **Status** means what the data is doing (normal, warning, failed, informational, inactive). Use
  independent tokens with theme-specific contrast. Pair every hue with a shape or glyph **and** readable
  text. Preserve domain conventions and don't recolor semantic data to match a theme.
- Require at least 7:1 for working body text and 4.5:1 for secondary text. Make focus visible on
  every surface and check actual composited colors in both themes.

## Modern SaaS Visual Craft & Component Standards

### Multi-Temperament Surface Principle

Derive the temperament from reading conditions, density, brand, and priority. The examples in
[Axis 2](saas-archetypes.md#axis-2--material--aesthetic-temperament) illustrate the range, not fixed choices.
Define a low-chroma **OKLCH neutral ramp** for each theme. Use stable hue and lightness steps to
separate canvas, working surface, hover, and elevation. Preserve contrast after compositing.

**No muddy olive, putty or sage defaults.** Avoid dead pure black grounds, heavy opaque outlines,
muddy secondary text and decorative glare on working surfaces. Follow system light/dark preferences and
provide an override unless the brief justifies a single-theme domain. Use DOM for text and controls,
and SVG or Canvas for data marks. Photography or 3D belongs only where the data itself needs it, such as
a product image or floor plan.

Fit chrome to the shell. A compact top bar can be **48–52 px** when needed. Use breadcrumbs for real
depth, segmented controls for peer views or time ranges, and one primary action when the job calls for it.
Use **18–20 px semibold page titles** in dense views, never oversized marketing H1s. Start with 13–14 px
working text, 11–12 px labels and 24 px minimum targets (larger for touch). Right-align numerical columns
with tabular figures, shared units and consistent decimals.

**Ditch the card mosaic.** Group with whitespace, typographic hierarchy and hairline rules before
adding bordered boxes. Reserve boxes for independent interaction, elevation or a meaningful boundary.

**AI-native inline, no floating chatbot.** Put briefs, root-cause evidence and suggested next actions
inside the queue, record or working canvas they concern. Link source records, distinguish inference from
observed evidence, and leave the operator a clear manual path.

**Anti-Void Rule.** Dense telemetry pages pair charts with a compact actionable breakdown and a queue,
event table or endpoint list. At 1440 × 900 the page must never leave half the viewport empty under a
few charts. Keep the next operator action in the working viewport. Measure it in a real render rather
than filling space with chart copies, KPI strips or bento tiles.

### Working components

Choose only the components the job needs. The table specifies behavior when a component is used.

| Component | Required behavior |
|---|---|
| Collapsible precision rail | Use only for six or more distinct top-level modules. Collapsible groups, workspace switcher, compact 28–32 px items, quiet active state, shortcut/help access. Don't repeat high-contrast badges on every item. |
| Composable filter bar | Text search and independently removable filter chips. Clear removes only filters; saved views replace the relevant filters. Keep sort, filters, density and page in the URL. |
| Data table | Real headers, visible active sort, 32 px compact / 40 px comfortable rows, sticky headings when scrolling. Truncate with the full value available to hover/focus. Reveal inline Inspect, Acknowledge or Copy ID on hover and keyboard focus. Multiple selections summon a floating bulk bar with an offscreen count. |
| Record inspector or persistent detail pane | Open the record beside its list for frequent inspection. Match sections to the domain, such as **Overview / Timeline / Details**. Put inline property updates in Overview and event history in Timeline. Where operators need Raw JSON, make it readable and copyable. Keep primary actions reachable (use a fixed action footer in a scrolling drawer). Preserve list DOM, scroll and selection. |
| Telemetry chart | Clear units and y-axis ticks, hover crosshair, dynamic timestamp/value tooltip, visible anomaly markers, compact time control (e.g. 1h / 6h / 24h). A marker drills into its actual record. Give keyboard and touch users a path to the same samples and records. |
| Object-searching command palette | Cmd+K / Ctrl+K finds real records by ID, name or region alongside commands. Arrows move, Enter opens the record, and a keyboard-discoverable menu runs contextual actions. Async providers ignore superseded queries and respect current access. |

## App Anti-Template Lock

- **Domain Swap Test.** Relabel the workspace for a different trade. If Treasury becomes DevOps
  without a structural change, return to Phase 0 and rederive the shell and the opening information.
- **Anti-Clone Rule.** Never default to `Left Sidebar + 48px Topbar + Alert Banner + Line Chart + Table`
  unless the app is genuinely real-time infra/ops. Even there, each component needs a job. Omit an
  alert when there is no actionable exception.

## Continuity, keyboard, and recovery

- The cut preserves place. Filters, sort, selection and the open record live in the URL. Navigating to
  another view focuses its heading. Opening a peek focuses the inspector; Escape closes it and returns
  focus to the opener without jumping the list. Use a full page only for work that needs the space.
- Show shortcut hints on their actions (`data-key` + `kbdHints()`). `?` opens a shortcut sheet.
  On a list, `j/k` or arrows move, `x` selects and Enter opens. Shortcuts don't interfere with typing.
- Prefer an **Undo Toast** for reversible changes. Confirm only irreversible work and name the consequence.
  Bulk actions report partial success and keep skipped items selected. Selection survives paging/filtering
  and the bulk bar distinguishes visible and offscreen items.
- Use real table semantics with headers for desktop. On phones, use task-oriented record cards with the
  key facts and actions, not a miniature horizontally scrolling desktop table. If a workflow is not
  usable on a phone, declare that in coverage and provide the viable reduced workflow.
- The more often a control is used, the less it moves. Use immediate feedback or a short transition,
  respect reduced motion, and update live values in place without flashing the entire view. No site loader,
  scroll-scrubbing, grain, halation, or vignettes on working surfaces.

## The eight states

| State | Rule |
|---|---|
| `default` | Realistic volume and varied values. |
| `loading` | Leave chrome in place. Replace content with skeletons *in the same geometry*. Mark fixed regions with `data-region`. Mark variable sections with `data-region data-region-grow` so they may grow downward without moving their start. |
| `empty` | Say what will appear and the action that creates or connects it. |
| `filtered` | Name the active filters and offer to clear them. No create CTA. |
| `done` | The queue is clear. Say so briefly and calmly. |
| `error` | Explain what failed, what to retry and provide a copyable request ID. Keep the failure in the affected region. |
| `denied` | Say who grants access. Block only the section, or the whole route if authorized work cannot continue. |
| `huge` | Screen 10,000 records, very long names and seven-figure values without losing accurate counts or clipping core controls. |

A record-only route also needs *not found*. Declare only reachable screening states on a view with
`data-states="default,loading,error,denied,huge"` when others don't apply. For real-time data, distinguish
live from stale and show when data was last true.

## Starter and screening

Reuse `kit/app.js` for interaction behavior. Treat `kit/app-shell.html` as an ops example, not the
layout baseline. Use `kit/fixtures.js` to seed skewed distributions and edge records. Label fixtures
as demo data. Counts, summaries and their drill-downs reconcile. Keep
synthetic extremes in `huge`; normal states should reflect realistic work. Use `?now=` and `?seed=`
to make captures comparable and `?state=` to select a screening state.

Run `node scripts/app-screening.mjs kit/app-shell.html --routes "#/,#/items,#/items/3" --viewports 1440x900,1280x800,390x844 --theme light,dark`.
The command screens the ops example. For your app, substitute its routes and applicable states.
Inspect the first working viewport, worst-minute error and phone cut, including dense lists and
inspectors where present. Run the worst-minute proof with the custom instrument. Verify applicable chart drill-down,
command search, filter persistence, keyboard, undo and loading geometry. Check the skill contrast
targets on real surfaces alongside the script's AA checks. Report what actually ran and remaining blind spots.
