# Replay and expiry

Scope the event position to the country and source. Apply events in sequence after a complete backfill. Save each checkpoint with its corresponding updates. If a range is missing, pause expiry until the gap is repaired.

## Worked decision

A removal at sequence 42 follows a create at 41. A late replay of 41 must not resurrect the removed card. Retain the last applied sequence for the removed ID.

## Follow-up

Which event confirms that the card should be withdrawn?
