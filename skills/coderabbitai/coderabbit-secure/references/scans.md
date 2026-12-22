# Estimate, run and follow a Deep Scan

**Status.** Use `list_security_scans` with the selected repository IDs and
follow its pagination with unchanged filters. Read status and coverage from
the returned activity; use `get_security_scan` only when advertised. Include
mode, partial coverage, findings and billed amount only when returned.
Unknown cost is distinct from zero. Do not substitute a completed run for a
running latest run without saying so.

**Estimate.** Use `get_security_scan_quote` only when available. Report its
status, estimate, freshness and credits when supplied; convert cents to
currency. A full-scan estimate is not a delta price or a final bill. If no
quote tool is present, direct pricing questions to the dashboard. Never
start a scan to discover its price.

**Start.** Resolve the intended installed repository and full/delta mode from
the request and inspect `start_security_scans` before dispatch. Some hosted
connections accept only one repository and existing credits, block insufficient
credits, and return a single result with `scan_id`. Follow that result with
`list_security_scans`; do not expect a batch or `codeScanId`. Other advertised
surfaces may return per-repository results with `codeScanId`. Use the actual
schema and response, report blocked results as blocked, and never fabricate
an ID or claim a run started without acceptance.

Delta requires an eligible baseline; never silently upgrade to full. For a
surface supporting paid overage, show the quote and credit balance and obtain
the required spending authorization. An unknown balance leaves out-of-pocket
cost unknown. Preserve the user's cap in the request and leave overage
disabled unless explicitly authorized. If a requested spending condition
cannot be represented or verified, explain why before dispatch. Do not send
unsupported billing options to a credit-only tool.

**Recovery.** After a timeout or uncertain start, inspect history before any
retry. Use `recover_security_scan` only when advertised and applicable to
the failed/partial run, respecting its retry/resume contract and the user's
spending constraints. Track the returned run ID. Otherwise offer the dashboard;
do not substitute a new scan for recovery without authorization.

**Schedules.** Manage schedules only when the corresponding get/save/delete
tools are advertised. Read first; summarize cadence, timezone and paid-use
setting, and resolve ambiguous timezones. With revision-based schemas, use
the observed revision for edits, `previous: null` for creation, and the
selected ID plus `expected_revision` for deletion. Re-read conflicts rather
than overwriting. A scheduled delta may fall back to full when baseline or
coverage is insufficient; its delta limit does not cap a full run. Resolve
an every-run spending limit before saving. Recurring paid use requires
explicit approval and billing access. Use the dashboard for unsupported or
dashboard-managed schedules.
