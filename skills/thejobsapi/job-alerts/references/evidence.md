# Restarts and delivery records

Key each checkpoint by source, market and the normalized filters. Keep the old checkpoint until all pages arrive. If delivery is requested, record success separately per channel and ID. A snapshot difference alone cannot confirm successful delivery.

## Worked decision

A delivery fails after the first of three messages. On restart, consult the delivery record and retry only the remaining two after checking the original request.

## Follow-up

Should the first complete run create a baseline or a draft digest?
