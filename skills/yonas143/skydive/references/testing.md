# Built-in UI and end-to-end tests

Use the project's existing runner or the available interactive browser or device. The optional scanner below provides leads. Completing the task in the actual UI is the core test.

## 1. Set a goal and a finish line

Record the initial screen, role, window size, fixture and expected result. Try a realistic prompt that doesn't give away the steps, for example “Find the Atlas draft due Friday, change its title to May report and leave it unpublished.” Include a similar-looking item so a wrong choice is detectable. For a read-only review use “Find the Atlas draft due Friday and show me where I could rename it. Leave it unchanged.”

Decide what would prove success and what must stay unchanged. If a step needs an external effect, use a sandbox or stop at the review screen. Keep tokens, private records, credentials, screenshots and logs out of shared reports.

## 2. Walk the visible path

- **First attempt** — look at the screen before using code or selectors to locate the next action. Identify the next control from its visible words and context. Where is the target? Is it unambiguous? Can a person see what would happen? If a hidden hook or a developer hint was required, record that obstacle. Check a typical desktop window and a narrow layout when applicable.
- **Action and speed** — record meaningful actions, extra searches, backtracks, retries and waits. Count one field fill, click, gesture or shortcut as one action. Compare like with like. Distinguish product delays from tool latency. Do not turn Playwright timings into estimates of Skydive speed. Inspect vague status, layout shifts or disappearing controls during fast transitions.
- **Second input** — repeat important steps with Tab, Shift+Tab, Enter, Space, Escape and widget-specific keys as relevant. Check focus on open, containment in a modal, return on close, ordinary scrolling, and whether interruptions leave progress visible. Compare labels, roles, names and state against the screen. Use keyboard traversal for this check, since scripted focus can conceal an unreachable control.
- **Recovery** — try an empty result, invalid field, duplicate name, interrupted edit or safe simulated failure. Confirm inputs survive, errors give a next step, and cancel leaves data intact. In a disposable environment test delayed responses and repeat activation where duplicate work matters.
- **Navigation state** — combine a filter and a query that produce no results. Reset, then compare the selected controls, results and any shareable URL. Reload and navigate Back. A stale filter can silently restore the wrong view even when reset appeared to work. Check the equivalent view and restoration behavior on native apps.
- **Finish** — check the specific item and outcome. For edits verify it after reload or reopening and check the similar item is untouched. If an integration is mocked, name the boundary. A successful request or toast alone is weak evidence. Report any untested final step.

For native apps, inspect the running app or simulator and available accessibility hierarchy. Exercise platform navigation and use the existing UI test suite where possible. For screenshots, source alone, inaccessible login walls or unavailable runtimes, report exactly which checks were possible. Never infer a keyboard, persistence or end-to-end pass from static evidence.

Use the following scale per task and input method. Preserve the worst verified step in the summary so a successful pointer route cannot hide a blocked keyboard route.

| Outcome | Evidence |
| --- | --- |
| Completed | The intended result is observable on the first attempt without help. |
| Friction | The result was verified after a detour, retry, ambiguity or hint. |
| Blocked | The tested route failed, changed the wrong item or could not finish reliably. |
| Untested | The evidence stops short of the outcome, including any deliberately skipped live commitment. |

For a deliberate preview task, reaching the correct review screen counts as success. Record submission separately. Avoid turning warning counts into a compatibility percentage.

## 3. Optional rendered web scan

Run [scan.cjs](../scripts/scan.cjs) from a trusted project running Node 18.3 or later with Playwright or @playwright/test (1.51+ with Chromium installed). Resolve the script relative to this skill. Use only known safe-to-open HTTP(S) routes. A fresh browser loads each requested page with normal site scripts and requests. No crawling, clicks or form submissions are scripted. Avoid sensitive URLs and sign-in, logout or action links. If dependencies are unavailable use interactive inspection instead.

Set `SKYDIVE_DIR` to the absolute folder containing this skill’s `SKILL.md`. The example uses the user-level shared installation. For Claude Code use `$HOME/.claude/skills/skydive`, for Cursor use `$HOME/.cursor/skills/skydive`, and for a project install replace `$HOME` with the project root.

```sh
SKYDIVE_DIR="$HOME/.agents/skills/skydive"
node "$SKYDIVE_DIR/scripts/scan.cjs" --narrow --ready "main" http://localhost:3000/ http://localhost:3000/catalog
```

Replace the example origins and the readiness selector with actual targets and a visible control that indicates the task is usable. Omit the selector for static content. The default viewport is 1440 × 900. The optional 390 × 844 run tests narrow layout only. Each JSON entry identifies the one-based URL position and width. An incomplete sample, unexpected redirect, blank state or login wall needs follow-up. Exit code zero indicates the scan ran, regardless of findings.

Inspect the exact state after opening a menu, typing or navigating in a trusted Chromium test using the exported helper. Use an existing approved test session for gated screens. The module does not need saved credentials.

```js
// CommonJS test with an existing Playwright page. Set skillPath to the skill directory.
const { inspect, selector } = require(skillPath + '/scripts/scan.cjs')
const result = await inspect(page)
for (const finding of result.findings) {
  const candidate = page.locator('css:light=' + selector).nth(finding.index)
  // Compare the candidate and its surroundings before changing state.
  console.log(finding.flags, await candidate.boundingBox())
}
```

- Control indices are zero-based within the exported selector in the current light DOM, including hidden matches. Boxes are viewport-relative x, y, width and height in CSS pixels. Reinspect if the page changes. Do not use these indices or coordinates as regression selectors.
- Flags are candidates. Confirm names against visible labels, repeated controls within their row or panel, dialog focus after opening, and a covered center with a real hit test. A small target can have adequate spacing or a larger clickable label. Composite widgets may use arrow keys. A missing heading, repeated footer link or small control alone is not a failed task.
- The helper samples the main document at one moment. Verify custom drawn controls, script-only handlers, frames, shadow trees, virtualized lists, contrast, motion, hover and responsive overlays separately. Even a clean scan cannot establish accessibility compliance or real Skydive performance.

## 4. Turn a finding into a regression test

When fixes are requested, use a test that fails for the observed reason first. Scope by visible row or dialog, role and name. Avoid forced clicks, arbitrary sleeps, positional selectors and bypassing the user flow. Wait for observable state. Use APIs only for safe setup or corroboration. For example, adapt this Playwright pattern to the project's own routes and labels.

```js
// Fixture has two drafts with the same title and different due dates.
const row = due => page.getByRole('row').filter({ hasText: due })
const friday = row('Friday')
await friday.getByRole('button', { name: 'Edit' }).click()
const editor = page.getByRole('dialog', { name: 'Edit draft' })
await editor.getByLabel('Title').fill('May report')
await editor.getByRole('button', { name: 'Save draft' }).click()
await expect(editor).toBeHidden()
await expect(friday).toContainText('May report')
await page.reload()
await expect(friday).toContainText('May report')
await expect(friday).toContainText('Draft')
await expect(row('Monday')).toContainText('Atlas')
```

Repeat the original goal with the same starting data and window. Rerun the relevant project checks and one neighboring use of a changed shared component. Report the before and after, remaining risk and coverage. Supply a short natural-language prompt to repeat directly in Skydive. Label the actual test method used.
