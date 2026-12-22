# UI design for people and computer-use agents

Start with an ordinary request. “Find the Atlas invoice due Friday, change its due date to Monday and leave it as a draft.” Sketch the entry point, the target, the action and the visible proof of completion. At each step, ask what a person could point to or say aloud. Give the next screen enough context to resume the task after an interruption.

The letters below match the [scoreboard checks](../assets/checks.json). Use these patterns when designing a screen or choosing a fix. Preserve a product's established components where they work.

## A · Establish a clear visual hierarchy

Give each view a recognizable title, a visible scope and a clear next action. In a list view, put “Invoices” and the active workspace together. Place “New invoice” near the title, search and filters above the results, and row actions beside the item they affect.

- Reserve the strongest visual treatment in each action group for the most likely next step. In an editor, give “Save draft” emphasis, keep “Cancel” visible and move “Delete invoice” away from the save target.
- Use a heading and whitespace to separate sections. Add a border or surface when it clarifies ownership, such as a preview beside an editable form. Too many nested panels can make siblings look unrelated.
- In a dashboard, lead with the data needed for the next decision. Keep each number beside its unit, time period and comparison. Give chart labels a readable alternative in text or a table.

## B–C · Set type, color and spacing together

If the product has no system yet, try these **starting values** for a web interface. Adapt them to the font, language, density and input method. They are design suggestions, separate from the accessibility thresholds below.

| Element | Starting point |
| --- | --- |
| Page title / section heading | 28–36 / 20–24 px, semibold |
| Body / supporting text | 16 / 14 px, about 1.5 line height for prose |
| Label to field / between fields | 4–8 / 16 px |
| Between sections / page gutters | 24–32 / 16–32 px |
| Frequent touch controls | 44–48 px of usable height and generous separation |

Use scalable type and flexible heights. On the web, express these type sizes in rem relative to the user’s default. Align labels and field edges. Right-align comparable amounts in a left-to-right table and use tabular digits when available. Let long names wrap or expose their full text visibly. Test real content, a long translation and right-to-left text when supported.

Define colors by use, such as body text, muted text, surface, selection, danger and focus. Pair status color with words, a checkmark or a shape. Distinguish the item selected from the item that will receive the next keystroke.

### Web accessibility spot checks

These are selected WCAG 2.2 AA checks. A full conformance review has a wider scope.

- [Text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) generally requires 4.5:1, or 3:1 for large text (at least 18 pt regular or 14 pt bold, or equivalent). Measure the rendered color pair, including opacity, without rounding up.
- [Non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) generally requires 3:1 for visual information needed to identify active controls or their states against adjacent colors. A faint decorative divider alone is insufficient evidence of failure.
- [Pointer targets](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) generally need 24 × 24 CSS px. Check the full hit area and exceptions for spacing, equivalent controls, inline text, browser sizing and essential presentation. A small glyph can sit inside a large button.
- Test [text resize](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html) to 200% and [reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) at 320 CSS px wide for vertically scrolling content. Preserve information and functionality. For essential two-dimensional content such as a data grid, contain horizontal scrolling within that region.

### Adapt the layout to the task

Collapse secondary columns when content starts to collide. Let search take a full row. Move low-frequency tools into a labeled menu. Keep the current filter and main action apparent. On narrow screens, turn a row into a labeled stack when people need to read one item at a time. Retain a table when comparison across rows matters.

Reserve image and banner space during loading. Keep targets still while results arrive. Check the last input and submit button with sticky bars, a software keyboard or a floating assistant present. Respect reduced motion.

## D · Make search and return predictable

Let people find records by the names or references they know. Show the active query, filters and result count together. Distinguish “Clear search” from “Reset all filters.” Keep the controls, results and shareable URL synchronized. Preserve selection and scroll on return from detail.

For repeated work, compare the actions needed for the first and second item. Add a shortcut, a recent-items list or batch selection where it removes a measured detour. Keep the visible route available. Distinguish “12 selected” from “All 830 results” before applying a batch action.

## E–F · Make control behavior match its appearance

**Forms.** Keep a persistent label above the field and examples or format hints nearby. Let people paste and autofill. Show errors beside the affected field, preserve valid entries and guide focus to the first issue. Prefer “Enter a date after 15 May” over “Invalid input.”

**Controls.** Use native links for destinations and buttons for actions. Include [visible wording in accessible names](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html). A row button marked “Edit” could expose “Edit Atlas invoice 108.” Pair unfamiliar icons with visible text. Provide an alternative to dragging or hovering.

**Dialogs.** Use the heading as the dialog name. Move focus to a meaningful element, keep keyboard navigation inside an active modal and return focus to the opener on dismissal. Check forward and reverse traversal, Escape and visible focus. Follow [established interaction patterns](https://www.w3.org/WAI/ARIA/apg/patterns/) for custom widgets.

## G · Design the states around the happy path

| State | What the person should see |
| --- | --- |
| Loading or saving | Stable layout, progress near the action and protection against duplicate submissions |
| First use | What belongs here and a way to create or import the first item |
| No matches | Which filter or query is limiting results and a way to broaden it |
| Failure | What changed, what was retained and how to recover safely |
| Success | The updated item and a durable result that remains after a notice disappears |

Announce important updates to assistive technology without stealing focus. If a save result is uncertain, provide a way to check the current state before retrying.

## H · Design for spoken intent and human takeover

Show a second identifier when names repeat. For two Atlas drafts, display the invoice number and due date through selection, editing and review. Keep unsaved changes apparent. After saving, show “Draft” and the new date on the matching invoice. A person returning mid-task should know what remains.

Before a consequential action, show its exact scope, amount or audience. Give the final control a specific label such as “Send 3 invoices” and offer “Back to drafts.” Preserve authorization and consent.

**Native apps.** Start with platform controls and [platform accessibility guidance](https://developer.apple.com/design/human-interface-guidelines/accessibility). Expose roles, names, values, states and supported actions for custom views. On desktop, test menus, shortcuts and window changes. On mobile, test text scaling, touch, Back and assistive navigation. Give canvas tools a selectable list or inspector with equivalent actions.

Finish by replaying the request through the visible UI using the [testing guide](testing.md). Record the input method, outcome and any point where a person or agent had to guess.
