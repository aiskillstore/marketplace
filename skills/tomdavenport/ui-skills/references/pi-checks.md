# Pi checks by interaction

Inventory checked against Pi Roam **1.12.0** and Elanor React **0.3.3**. Verify exports, signatures, host context and nearest built-in example on the installed version: an exported token may have no registered renderer in a particular host. Use `useComponent` where applicable and provide a useful fallback. Compose before replacing; replacements can affect every use of a token.

If a control isn't listed, search [the public export index](exports.md) for the job or name. It covers 27 Pi web entry points plus Elanor React. Only load the relevant section.

| Task | Public control and import path | Failure test |
|---|---|---|
| Register a destination and Home tile | `appView` from `@earendil-works/pi-roam/v1/web`; `homePart` from `@earendil-works/pi-roam/v1/web/home` | Registration alone adds no tile. Test tile and direct route separately, including absent and revoked access; hiding a listing is not access control. |
| Choose or change settings | `PickerShell`, `RowList`, `PickRow`, `SwitchRow` from `@earendil-works/pi-roam/v1/web` | Open and select with keyboard and touch on desktop and phone. Check labels, focus and the actual selected value. |
| Show real work | `WorkingMark` from `@earendil-works/pi-roam/v1/web/transcript`; `Ticker`, `TextReveal`, `Meter` from `@earendil-works/elanor-react` | Add words to the decorative mark; never invent progress or replay history as live. Select an earlier step while new ones arrive: it must stay selected. |
| Inspect temporary detail | `useSheet`, `SheetFrame` from `@earendil-works/pi-roam/v1/web` | Back closes the sheet stack; test selection, focus, scroll and unsent draft on return. Test desktop modal and phone drawer. |
| Open evidence | `TranscriptEntryLink` from `@earendil-works/pi-roam/v1/web/transcript`; `FileLinks`, `useFileLink` from `@earendil-works/pi-roam/v1/web/files` | Check provider and source access; match stable identity and revision. Revoke access or deliver a late response: no protected text or title remains. |
| Open beside chat | `SessionParts`, `sidePart`, `useSessionSide`, `StepsPane` from `@earendil-works/pi-roam/v1/web/transcript` | Offer only when the host supports it. Open the selected step, not the newest; check phone presentation and return. |
| Place an action | `TitleBarItem` from `@earendil-works/pi-roam/v1/web/chrome`; `TitleRow`, `Menu`, `Popover`, `ConfirmPopover`, `ConfirmSheet` from `@earendil-works/pi-roam/v1/web` | A title-bar item does not render in a hosted pane; use the pane's own row. Test keyboard dismissal, focus when an anchor disappears and confirmation before destructive action. |
| Compare or progress | `Table`, `KeyValue`, `EmptyState`, `Notice` from `@earendil-works/elanor-react` | On phone keep compared values and labels together; tabs alone are not comparison. Distinguish empty, loading and recoverable error. |
| Manage panes | `PaneLayout`, `splitPane`, `zoomPane` from `@earendil-works/pi-roam/v1/web/layout` | Own the pane model and focus. Phone may show one pane at a time; zoom maximises a group, not a record-detail transition. |

For any save, hold its response, navigate back and start a newer edit, then release it. A stale response must not close the newer form, steal focus or mark unsaved text saved. Reopen to verify the stored value. Separately revoke access before a pending write and verify what was stored; stopping a pending write is not undoing a completed one.

Use host semantics, type, colours and accessible controls. Test real routes with fictional fixtures in an isolated installation, both viewport sizes, larger text, keyboard and reduced motion. A successful import or isolated mock does not establish that the host renders the control or that the journey works.
