# Investigate and act on a finding

**Evidence.** Use the selected repository's `list_security_findings` details,
or `get_security_finding` when advertised. Compare the described path and
recommendation with source and controls the host can inspect. Do not send
secret values or raw customer logs to responses, tickets or learnings.

**Disposition.** When `update_security_finding` is advertised, use its current
schema for the selected finding and change only the requested fields. It can
update severity and/or state atomically; omitted fields stay unchanged.
Dismissal requires `dismiss_reason`; marking fixed requires `fixed_context`
and records manual resolution, not verification. Open findings may be
dismissed or fixed; only dismissed findings may be reopened. Use the exact
state/severity enums from the schema. On a conflict, re-read the finding and
explain the current state rather than forcing a transition. Lower triage
priority alone never authorizes dismissal.

If the connection instead exposes `set_security_finding_severity`,
`dismiss_security_finding`, `reopen_security_finding` or
`resolve_security_finding`, follow those individual contracts. Check support
for the requested reason or supporting context before writing. If a required
field or transition is unavailable, offer the dashboard action. Never copy
`finding_kind` values between operations: use the target tool's schema and
the retrieved identity, including for secrets.

**Verification after a fix.** Marking fixed does not run a recheck. Use
`recheck_security_finding` only when advertised and requested. For existing
runtime evidence, use `get_security_runtime_validation_capability` if present;
pass its returned identity in the schema's expected field to
`list_security_runtime_validations`, then read the relevant attempt with
`get_security_runtime_validation`. Missing tools, attempts or evidence leave
verification unknown. These reads do not start validation, and a repository
scan answers a different question.

**Tickets.** Read existing ticket links first. Draft from retrieved findings;
use `preview_security_finding_ticket` only if advertised. Show the title,
destination, suggested priority and actionable description, distinguishing
composed text from returned fields. A draft or preview creates no ticket.
For requested filing, inspect `create_ticket` or the connected tracker's
schema and permissions. Use a Security-finding variant only when it supports
the selected kind and preserves the intended linkage. Resolve the destination
before dispatch. Check for an existing ticket when possible and report the
returned ID/link. A tracker receipt alone does not prove CodeRabbit linkage.
Without the required permissions, leave the draft; do not silently request
broader consent or substitute a different destination.

**Fixes.** For a request to explain a fix, give the recommendation. For an
authorized AI fix, use `fix_security_finding` only when advertised. Read
current fix status first and reuse an existing task or PR. Request once;
pending/running means accepted, not completed. Follow the advertised finding
read to its task/PR. After an uncertain response, read status before retrying.
If no fix tool exists, explain the dashboard option.

**Security learnings.** Changing a finding and teaching future scans are
independent actions. Use `create_security_finding_learning` only when
advertised and explicitly requested; explain finding/repository scope.
Severity calibration requires different previous and new severities. Use
advertised Security learning list/update/delete tools and returned IDs;
respect their pagination or recent-result limit. General knowledge learning
tools are not equivalent unless their schemas explicitly support this
Security feedback. Do not turn a dismissal into broad suppression feedback.

**Export.** If advertised, use `export_security_findings_csv` with identical
filters and limit on continuation pages. Follow its returned format; for the
header-on-first-page contract, append subsequent content without duplicating
headers. Otherwise offer the dashboard or, if requested, a local CSV built
from retrieved fields and clearly labeled as such. Preserve target/filter
scope, mark interrupted exports partial and give a path only after writing.
