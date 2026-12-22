# What can I do with CodeRabbit Secure over MCP?

Check the connected server's advertised catalog, schemas and permissions for
the requested action. The alternatives below describe different supported
surfaces, not tools guaranteed to coexist. For a capability question, inspect
schemas only; do not select repositories, fetch findings or probe write tools.

| Request | Use when advertised | If unavailable |
| --- | --- | --- |
| Find a repository | `list_repositories` by owner/name or `get_repository` by provider ID. | Ask for the verified target; respect repository access limits. |
| Rank findings or secrets | `list_security_findings` supplies paginated details. Use `get_security_finding` for additional details only when present. | Explain the missing read capability; never rank example findings as real data. |
| Read posture | `get_security_posture` reads one repository's attack-surface coverage. A null map is unavailable; an existing map may be PR-derived rather than a full baseline. | Use the dashboard for posture maps and coverage trends. |
| Change severity or state | `update_security_finding`, or advertised separate severity/dismiss/reopen/resolve tools. Manual resolution does not verify a fix. | Offer the corresponding dashboard action. |
| Start and track a scan | `start_security_scans`, then `list_security_scans`; use `get_security_scan` only when available. Follow the returned ID using its actual response schema. | Use the dashboard; never invent a run ID or start another scan to read status. |
| Estimate or recover a scan | `get_security_scan_quote` or `recover_security_scan`, only when present. | Check the dashboard. A credit-only start does not imply quotes or paid overage are supported. |
| Manage schedules | Advertised `get_security_scan_schedule`, `save_security_scan_schedule`, `delete_security_scan_schedule`. | Manage schedules in the dashboard. |
| Request an AI fix | `fix_security_finding`, when present; follow accepted work to its task or PR. | Explain the recommendation or use the dashboard. |
| Draft or file a ticket | Draft from retrieved findings. Use `preview_security_finding_ticket` if present. Filing requires an authorized tracker or an advertised `create_ticket` variant with the required permissions and destination. | Leave a ready-to-copy draft. |
| Read stored runtime evidence | Advertised `get_security_runtime_validation_capability`, `list_security_runtime_validations`, `get_security_runtime_validation`. | Use the dashboard; missing evidence is unknown, not a failed validation. |
| Export findings | `export_security_findings_csv` when present. | Offer the dashboard, or a clearly labeled local export of the retrieved fields if the user requests it and the host supports files. |
| Maintain Security learnings | Security-specific learning tools when present. General `list_learnings`, `create_learnings`, `update_learning`, `delete_learning` are not automatic substitutes for scan suppression or severity feedback. | Use the dashboard unless the advertised schema explicitly supports the intended Security scope. |

See [finding follow-up](findings.md) and [scan operations](scans.md) for
authorization, spending, pagination and result handling.

For a known PR, use advertised `get_pull_request` and `get_pull_request_review`
for feedback and review state. Advanced inventory views, remediation analytics,
Security checks, runtime-verification settings, reachability zones, fix
automation and notification preferences remain dashboard workflows unless
the connected catalog explicitly provides the requested operation.
