---
name: production-error
description: "A calm checklist for an error users are seeing now: impact, cause, mitigation, then the real fix. Use Something is broken in production right now."
---

# Debug a production error

Ask for any of these that are missing before you start: symptom, started, signals.

Users report {{symptom}} since {{started}}. Help me debug it in this order: estimate impact from {{signals}}, list the likely causes ranked by evidence, suggest a safe mitigation we can ship now, then the proper fix. Do not suggest changes we cannot roll back.

Keep "mitigation first". Under pressure, agents tend to jump straight to rewrites.
