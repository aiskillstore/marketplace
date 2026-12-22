# Sample screens

Read before building any sample product screen. A sample must look like a real app a buyer would want to use, not a list of the brief's facts.

## What a good sample has
- **Frame:** a slice of the app's chrome: a sidebar with a few items and a count badge, a tab bar, or a title bar. Enough to say "this is software", not a whole browser window.
- **Parts:** avatars (photo or initials), status pills (Done, Due, Overdue), a progress bar or ring, a button ("Send reminder", "Edit"), a field with a value, small icons.
- **One moment:** a person card, a checklist with ticks, a reminder about to be sent, a request being approved. At most six rows or fields.
- **Life:** one detail that moves or points: a labelled pointer, a tick that appears on scroll, a toast sliding in.
- **Layout on the page:** the sample sits directly on a photograph or on the open page with a soft shadow, never inside a grey or tinted box, large enough to read, next to a short heading and one or two lines.

## What a bad sample looks like
- A dark box with a title and twelve identical rows: a spreadsheet.
- Every supplied fact in one screen.
- No faces, no buttons, no pills: text only.
- A sample or photograph boxed inside a grey or tinted panel, repeated section after section: it reads as a wireframe, not a finished page.

## Worked examples
`references/sample-screens.html` holds five patterns: a person card, a short checklist with owners, a reminder with a toast, a calendar slice, and a template editor with a sidebar. Copy the structure, then restyle it with the page's own fonts, colours and radius, and replace every name, role and date with the brief's own. Pick two or three patterns per page, not all five, and give each its own moment from the brief.

The checker enforces the basics on every element marked `data-sample`: at least two of avatar, button or field, status pill; no more than about ten lines of text.
