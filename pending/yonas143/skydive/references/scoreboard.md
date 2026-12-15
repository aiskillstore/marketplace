# Produce a UI scoreboard

Use the [32 checks](../assets/checks.json) as the common rubric. Each has an ID, design guidance and a test. Consult the [design guide](design.md) for patterns and thresholds, then [exercise the UI](testing.md). The interactive report includes the guidance even for untested checks.

## Decide what the evidence supports

Define the project, screens, tasks, roles, input methods, devices and build under review. Use one row per check ID across the stated scope. Record the worst verified result for that check and identify affected routes or devices. Use separate reports for distinct products or substantially different platforms. Do not count the same control once per screen or equate scanner flags with failures. A visual mockup can support a visual check. Leave behavior that requires interaction untested.

| Status | Points | When to use |
| --- | --- | --- |
| `pass` | 1 | The criterion was verified in the declared sample. Record how. |
| `friction` | 0.5 | The goal was reached with a detour, ambiguity or other observed difficulty. |
| `fail` | 0 | The criterion failed. Add `blocker: true` if a required route breaks, work is lost or the wrong action could be committed. |
| `untested` | — | Evidence is missing or inconclusive. This counts toward the remaining coverage. Omitting a check has the same effect. |
| `na` | — | The check does not apply to the stated task. Give the reason. Missing access, time or tools belong under untested. |

Score each area and the whole review directly from its reviewed checks. Add the points, divide by the number reviewed, multiply by 100 and round once to the nearest integer. All checks have equal weight. For instance, three passes, one friction and one failure yield 70/100 from five reviewed checks. Show the number reviewed over the number applicable alongside the score. A dash means no score. A blocker always outranks the numeric result.

## Build the report

Create a sanitized JSON file outside the project's source tree unless the user requests a tracked report. Keep evidence specific enough to reproduce. Use relative source locations. Leave out customer data, credentials and private query strings. For each failure or point of friction, include the observed effect and a specific fix. Supply a task-specific retest when the default test is too broad.

```json
{
  "project": "Invoice editor",
  "scope": "Rename a draft and return to the list as an editor",
  "method": "Local Chromium, 1440 and 390 px, keyboard and pointer, sample data",
  "date": "2026-12-15",
  "checks": {
    "A1": {"status": "pass", "evidence": "Invoices and the workspace name stayed visible above the list."},
    "E1": {"status": "friction", "evidence": "Three buttons say Edit. The invoice number is visible only after expanding the row.", "fix": "Show the number beside Edit and include it in the accessible name."},
    "F3": {"status": "fail", "blocker": true, "evidence": "Tab moved behind the rename dialog.", "source": "src/RenameDialog.tsx", "fix": "Move initial focus to the title and contain keyboard focus.", "retest": "Open Rename. Tab and Shift+Tab through the controls, dismiss and verify focus returns to Rename."},
    "G4": {"status": "untested", "evidence": "An offline response was unavailable in this preview."},
    "H4": {"status": "na", "evidence": "Renaming the disposable draft has no external effect."}
  }
}
```

Run the [renderer](../scripts/score.cjs) with Node 18.3 or later. It has no third-party dependencies. Run from the output folder, replacing the example filenames with the actual review paths. Resolve the script relative to this skill if installed elsewhere.

Set `SKYDIVE_DIR` to the absolute folder containing this skill’s `SKILL.md`. The example uses the user-level shared installation. For Claude Code use `$HOME/.claude/skills/skydive`, for Cursor use `$HOME/.cursor/skills/skydive`, and for a project install replace `$HOME` with the project root.

```sh
SKYDIVE_DIR="$HOME/.agents/skills/skydive"
node "$SKYDIVE_DIR/scripts/score.cjs" review.json --html scoreboard.html
```

The command prints totals and area scores. Choose a fresh filename because it preserves existing reports. Use `--blank` instead of `review.json` for an empty checklist. Never use the scanner's raw JSON as a scored review. If HTML is unavailable, present a compact table with the same rubric, area scores, coverage and blocker count.

## Deliver and retest

- Verify that the interactive report opens, including a finding and a retest where available. Link the HTML and keep its JSON alongside it for future reviews. Open the report in a browser, filter by area or status, expand an entry and choose **Record result** or **Edit result**. Use **Export** to save a new offline HTML copy, JSON or a printout. Changes stay in memory until exported.
- Summarize the main blocker, score, coverage, limits and the first fix. Say which checks used direct Skydive, browser automation, visual inspection or a native device. This rubric is independent and does not certify accessibility or measure agent success rates.
- For a retest, keep the original report and write a separate dated result. Replay each previously checked task, using the same data and inputs. Report newly passed checks, unresolved blockers and regressions. Compare score changes only for the same scope and set of reviewed IDs. Report newly tested checks separately.
