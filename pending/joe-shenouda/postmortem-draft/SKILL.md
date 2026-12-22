---
name: postmortem-draft
description: Blameless postmortem draft covering impact, timeline, what went well, gaps, and tracked corrective actions.
category: incident-response
---

# Postmortem Draft

## Scope & Safety Boundaries
Draft a blameless review from incident facts; do not publish or assign performance judgments. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Summarize impact, duration, affected services, and customer or compliance effects.
2. Construct a concise timeline with `build_timeline` and highlight key decision points.
3. Document what went well, what was difficult, and where detection or response fell short.
4. Draft corrective actions with priority, owner placeholder, and due-date placeholder for review.

## Output Contract
- Blameless postmortem draft.
- Timeline and decision-point summary.
- Action register for owner review.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
