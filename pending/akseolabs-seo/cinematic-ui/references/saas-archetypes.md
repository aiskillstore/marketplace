# The 5-Axis Non-Template SaaS Workspace Engine

Read with [App Mode](app-mode.md) before laying out any app screen. Start with The Shift & Jobs.

## Phase 0: First-Principles Workspace Thinking Protocol

Run this before looking at the axes, benchmark layouts, or component kit. Record it in the existing brief.

1. **Physical Desk Artifact.** What sat on the operator's desk before software, or what's its closest
   analogue? A bank ledger, flight strip board, cutting sheet, or editing bin? Borrow the operation, not the look.
2. **True Geometry of the Core Object.** Is the work time-bound, spatial/geographic, relational/graph,
   reconciling/ledger, a high-velocity stream, or visual/creative? Name the relationship that must
   stay visible while the operator acts. Let that geometry invent the layout.
3. **Worst-Minute Cognitive Bottleneck.** What breaks at peak load: triage, tracing a hidden cause,
   comparing candidates, or avoiding an irreversible error? Name the decision, evidence, and cost of a wrong call.
4. **3-Hypothesis Invention & Kill-the-Obvious.** Write six lines before coding. B and C must differ
   in how records and evidence are arranged or revealed, not in palette, radius, or card order.
   - **Hypothesis A** — Name the obvious SaaS template for this brief.
   - **Reject A** — Name the bottleneck it leaves unsolved.
   - **Hypothesis B** — Derive one spatial structure from the object's geometry.
   - **Hypothesis C** — Derive a second, genuinely different structure from the same work.
   - **Pick B or C** — Explain why it handles the worst minute better than the other.
   - **Proof** — Name an operator action and its visible result under the worst-minute conditions.
5. **The Custom Instrument Rule (Invention Over Assembly).** Name one domain-native visual instrument
   on the primary screen. A runway-burn slider in a ledger header, blast-radius strip, diff-before-approve
   preview, or drag-to-rebalance bar encodes a real relationship or action. Stock shadcn or Ant Design cards
   alone cannot do that job. Reuse accessible primitives where useful, but own the geometry and behavior.

**Ban Industry-to-Style Auto-Mapping.** Never assume Fintech means warm alabaster or DevOps means a
dark sidebar. Object geometry and the operator's bottleneck decide structure and priority. Derive
the surfaces from reading conditions, density, status, and brand constraints after that.

The five shells, five temperaments, and five information paradigms are **illustrative thinking outcomes
and design-space coordinates, never a dropdown menu**. Use the axes to critique and extend your invention.
Benchmarks illustrate mechanisms, not exact layouts or tokens. Keep one primary paradigm per view.

## Axis 1 — Spatial Shell & Navigation Topology

### 1. Editorial Top-Nav Sheet

- **Benchmarks:** Mercury, Stripe, Dub. Borrow reading order, clear grouping, and a focused
  overview that can lead into records. [Mercury balances](https://support.mercury.com/hc/en-us/articles/28767842120852-Understanding-your-Mercury-balances),
  [Stripe Dashboard search](https://docs.stripe.com/dashboard/search), [Dub workspace analytics](https://dub.co/blog/introducing-new-analytics).
- **Build:** A top bar with a few durable destinations above a generous canvas. Give the main
  paper-like sheet priority over the surrounding controls. Align headings, summaries, and ledger
  rules on the same measure. Let the active task determine bar height.
- **What earns it:** People enter with one clear job and occasionally move to a peer section.
  On phones, keep the key decision in flow and move secondary destinations into a labeled menu.

### 2. Resizable Spatial Split-Pane / Master-Detail

- **Benchmarks:** Superhuman, Linear Inbox, Attio. Borrow rapid triage and access to related
  evidence. [Superhuman Split Inbox](https://help.superhuman.com/hc/en-us/articles/46005619081101-Default-Split-Inbox),
  [Linear Inbox](https://linear.app/docs/inbox), [Attio records](https://attio.com/help/reference/attio-101/attios-data-model/understanding-records).
- **Build:** Start at 35/65 or 40/60 with a resizable divider. Selecting a record replaces the live
  right workspace in place. Keep the left queue, selection, and scroll stable. Give the divider
  keyboard sizing or named width presets. Restore the queue and focus on back navigation.
- **What earns it:** People open many records in succession and need the same queue in view.
  On narrow screens, open the record as a route with a reliable return to the queue.

### 3. Collapsible Precision Rail

- **Benchmarks:** Linear, Supabase, Axiom. Borrow compact navigation and useful density.
  [Linear display options](https://linear.app/docs/display-options), [Axiom Stream](https://axiom.co/docs/query-data/stream).
- **Build:** A slim collapsible rail next to a dense working canvas. Keep current destination
  and workspace legible with text labels or keyboard-accessible names in the collapsed state.
  Store the user's open or collapsed preference.
- **Constraint:** Six or more distinct top-level modules must justify persistent navigation.
  Filters, time presets, and settings subsections do not count as modules.

### 4. Spatial Canvas / Timeline / Board

- **Benchmarks:** Amie, Notion Calendar (formerly Cron), dispatch tools. Borrow time as layout,
  with real work attached to it. [Amie calendar tasks](https://amie.so/documentation/features/tasks),
  [Notion Calendar time zones](https://www.notion.com/help/time-zones).
- **Build:** Make a calendar grid, Gantt or pickup timeline, swimlane board, or spatial map the
  primary surface. Keep scale, lane ownership, and conflicts in view. Offer an equivalent agenda,
  list, or explicit move action for keyboard and touch.
- **What earns it:** Position changes the meaning or action. If the user would make the same decision
  from any arrangement of the items, use a simpler object view.

### 5. Command-First Focus Workspace

- **Benchmarks:** Raycast and AI agent studios. Borrow fast object lookup and actions in context.
  [Raycast search bar](https://manual.raycast.com/search-bar).
- **Build:** Minimal chrome, one central working canvas, a floating command dock, and a contextual
  right rail. The rail shows evidence, tool state, or next actions for the active object.
  Keep frequent actions discoverable outside shortcuts and keep the dock off content and focus.
- **What earns it:** The job starts with a known object or intent and browsing modules slows it down.
  On touch, make invocation visible and bring contextual detail into the active route.

## Axis 2 — Material & Aesthetic Temperament

Build neutral surface ramps in OKLCH. Use lightness steps to separate canvas, work surface, and
elevation, with stable hue and low chroma. Give each theme its own text, focus, accent, and status
tokens. Use these values as sRGB anchors for the named temperaments, never as global defaults.

### 1. Editorial Warm Alabaster

- **Benchmarks:** Mercury, Ramp, Notion. Warm `#FAF9F7` canvas, pure white sheets, charcoal
  `#171615` ink, subtle warm stone rules, and refined typographic contrast. Use a deliberate
  difference between the key figure and the working text.
- **Fit:** Long reading sessions with a clear focal value. In dark, keep the warmth in quiet
  neutrals and maintain the distinction between page and sheet.

### 2. Precision Obsidian Slate

- **Benchmarks:** Linear, Vercel, Resend. Cool-neutral OKLCH ramp anchored by `#0A0B0D` to
  `#181B20` in sRGB. Use `rgba(255,255,255,0.07)` specular hairlines as decorative seams, not
  the sole boundary of a control. Use subtle cool-gray elevation in light mode.
- **Fit:** Keyboard-heavy workflows where dense chrome should recede. Save brighter contrast for
  the selected object, keyboard focus, and actionable status.

### 3. Tactile Consumer-Grade Utility

- **Benchmarks:** Amie, Loom, Cal. Use 10–14px radii, subtle physical depth, crisp semantic pastel
  pills, and restrained spring micro-physics for direct manipulation. Reduced motion settles
  directly into the same useful result.
- **Fit:** Repeated moves or edits where placement matters. Rebuild tinted pills for dark rather
  than inverting pastel fills. Keep pill labels and glyphs legible.

### 4. Swiss Tabular Broadsheet

- **Benchmarks:** Stripe and modern financial ledgers. Use high-contrast ink on white, tabular
  numbers, whitespace, and horizontal hairline rules. No decorative card boxes.
- **Fit:** Compare values and verify rows, including invoices, payouts, and order exceptions.
  In dark, keep the same spacing and rule hierarchy with a high-contrast reading plane.

### 5. High-Density Telemetry Instrument

- **Benchmarks:** Axiom, Cloudflare. Use compact 28–32px rows, monospace IDs, micro-sparklines,
  and live event tailing. Reserve tabular digits for comparable values and leave live updates
  in place. Let users pause the tail to investigate without losing their position.
- **Fit:** Frequent scanning of real-time events on a working viewport. Expand targets on touch.
  Keep code, selections, and severity distinguishable in light and dark.

**Contrast in every temperament.** Require at least 7:1 for working body text and 4.5:1 for
secondary text against the actual composited surface. 7:1 is this skill's stricter body rule,
not the WCAG AA text minimum. Verify WCAG AA, including meaningful non-text controls and visible
focus. Support light and dark with a user override unless the brief records a domain-specific
reason for one theme. That theme still has to pass. [WCAG contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html),
[enhanced contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-enhanced.html).

## Axis 3 — Primary Information Paradigm

### 1. Single North-Star Anchor + Inline Narrative

- **Benchmarks:** Mercury and Ramp. Put one trust figure first, with its unit, scope, and as-of time.
  Use one sentence explaining why it moved, grounded in recorded changes. If the cause is unknown,
  say what changed and link the evidence. Put a borderless ledger underneath for reconciliation.
  [Mercury balance definitions](https://support.mercury.com/hc/en-us/articles/28767842120852-Understanding-your-Mercury-balances),
  [Ramp real-time reporting](https://support.ramp.com/real-time-reporting/).

### 2. Tables / Object Grids as Primary Workspace

- **Benchmarks:** Stripe and Attio. Open on a filterable object table or grid, with a useful default
  sort. Add inline sparklines, entity avatars, relationship pills, or expandable rows only when
  they improve comparison or action. There is no hero chart to justify.
  [Attio views and relationships](https://attio.com/help/reference/attio-101/attios-data-model/define-your-data-model-objects-lists-and-views).

### 3. Spatial Time / Flow / Pipeline View

- **Benchmarks:** Amie, dispatch, and cycle planning. Start with time blocks, pickup windows,
  funnel stages, or live topology. Put timezone, lane owner, or scale next to the marks it
  qualifies. Show conflicts in place with a route to resolve them.

### 4. AI-Native Inline Briefing & Triage

- **Benchmark:** Attio. Render a synthesized briefing, root-cause callout, or next-action suggestion
  inside the relevant queue, record, or comparison. No floating chatbot bubble. Separate observation
  from inference, link authorized source records, and mark stale or missing evidence. Preview what
  a suggested action would change before the operator applies it. Keep the manual workflow usable.
  [Attio AI Attributes](https://attio.com/blog/introducing-ai-attributes).

### 5. Interactive Telemetry + Direct Drill-Down

- **Benchmarks:** Vercel and Axiom. Use only for real-time ops or infrastructure where an operator
  must connect a changed signal to a live incident. Link crosshair samples and anomaly marks to the
  matching logs or incident with time range and scope intact. Expose the same drill-down by keyboard
  and touch. [Vercel Observability](https://vercel.com/docs/observability),
  [Vercel Runtime Logs](https://vercel.com/docs/logs/runtime), [Axiom Stream](https://axiom.co/docs/query-data/stream).

## Axis 4 — Visual Craft & Custom Micro-Visualizations

**Ditch the card mosaic.** Group by breathing room, aligned type, and hairline rules before reaching
for borders. Use a box for independent interaction, real elevation, or a distinct state boundary.
Vary density around the decision. Do not allocate equal weight to unrelated metrics.

| Micro-visual | Job it should do |
|---|---|
| Inline segmented progress | Partition a balance or order by meaningful states. Show quantities and use a shared denominator when comparing. |
| Cohort heatmap or activity grid | Reveal retention or repeated activity. Label time and values, distinguish zero from missing, and expose exact counts without hover. [PostHog retention](https://posthog.com/docs/product-analytics/retention) |
| Micro-sparkline or live pulse | Show a material trend or stream freshness. Give scale, last update, and text for live, paused, or stale. Do not blink to decorate. |
| Inline entity favicon or avatar | Speed recognition across related records. Pair it with the entity name and a fallback when absent. |
| Sliding-pill segmented control | Make the active view easy to track. Use semantic buttons or tabs, visible focus, and a direct reduced-motion state change. |

Keep labels and exact values clear enough for a presentation still. Test the densest realistic case,
not a three-row demo. A micro-visual that can't be read or acted on at its rendered size should go.

## Axis 5 — App Anti-Template Lock

- **Domain Swap Test:** Strip the logo, rename the objects and ask whether the same structure could
  pass as a different trade. If relabeling a Fintech Treasury app makes a DevOps Console with no
  structural change, return to Phase 0 and rederive **Axis 1 and Axis 3** from the real work.
  Replacing colors, icons, or numbers doesn't count.
- **Anti-Clone Rule:** Never default to `Left Sidebar + 48px Topbar + Alert Banner + Line Chart + Table`
  unless the product is genuinely real-time infra/ops. Even there, justify each element by the job.
  A persistent rail still needs six or more top-level modules. On a calm screen, omit the alert.
- **Reference collision:** If shell, opening hierarchy, and interaction match one benchmark, keep
  the useful mechanism and change the geometry or task flow. Verify the changed operation in the slice.

## Worked first-principles derivations

Read the reasoning, not the result as a preset. The first two cases are both treasury, yet their
objects and failure modes produce different structures. The proof lines describe what to test.

### Treasury · Release payments before cutoff

**Desk artifact** — a check register beside a cutoff sheet. **Geometry** — time × funding account.
**Bottleneck** — two payments compete for cash in one account while an incoming transfer is unsettled.

1. **A:** A balance overview with a trend chart and recent payments.
2. **Reject A:** The total hides which cash is usable before each cutoff.
3. **B:** Account lanes on a shared cutoff ruler, with staged debits and unsettled inflows.
4. **C:** Payment-first approval stack that lists eligible accounts inside each payment.
5. **Pick B:** It shows competing debits together. Add a **settlement rehearsal ruler** that previews account headroom after moving a draft, without releasing it.
6. **Proof:** Move one draft by keyboard and see which account can cover both payments without counting the pending transfer.

### Treasury · Match bank entries to the ledger

**Desk artifact** — two statements with pencil marks across matching entries. **Geometry** — one-to-many reconciliation.
**Bottleneck** — equal-value candidates look interchangeable when several ledger entries make up one bank deposit.

1. **A:** A discrepancy KPI strip above an unmatched-entry list.
2. **Reject A:** A count does not show which candidates explain a deposit or which are already matched.
3. **B:** A relationship graph connecting bank entries to candidate groups by reference and date.
4. **C:** A paired register pinned to one deposit, with candidate fields aligned to its evidence and amount.
5. **Pick C:** Keep arithmetic and provenance aligned. Add a **match bridge** that updates the running remainder and exposes any already-matched entry.
6. **Proof:** Given equal-value distractors, assemble the documented match and verify a zero remainder before confirming.

### Incident response · Bound the impact of a change

**Desk artifact** — a service dependency diagram marked during an incident. **Geometry** — directed dependencies.
**Bottleneck** — several recent changes coincide, and the operator cannot tell observed impact from possible exposure.

1. **A:** A latency chart and a time-sorted log table.
2. **Reject A:** Shared timestamps do not show which services depend on the changed one.
3. **B:** An impact surface arranged in upstream and downstream dependency bands around the selected service.
4. **C:** A change-first timeline with affected-service evidence expandable beneath each change.
5. **Pick B:** Keep shared paths visible across changes. Add a **blast-radius strip** that distinguishes observed impact, possible exposure, and unknowns with source links.
6. **Proof:** Select a service and trace one confirmed downstream impact to supporting evidence without treating an unobserved branch as healthy.

## Proof on the first rendered slice

- Show the real primary decision at 1280×800 and the viable phone workflow. Give calm and
  interruption cases different hierarchy without replacing the workspace.
- Operate the primary action and observe its result. Verify return position, focus, and scope.
- Run the chosen hypothesis's proof under the named bottleneck. Check the custom instrument with
  touch and keyboard, long labels, and realistic values. Measure contrast on actual surfaces.
  Record what passed the swap test and why.
