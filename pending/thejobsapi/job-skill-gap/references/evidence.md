# Alias and requirement boundaries

Define aliases before counting. Use exact tokens for short language names and avoid substring matching. Merge repeated mentions within each ID. When an ad calls a skill both required and preferred, inspect context before recording it as required.

## Worked decision

A posting requires PostgreSQL and lists SQL as optional. Unless the agreed taxonomy groups those terms, SQL remains preferred. Keep a separate count for missing descriptions.

## Follow-up

Which technology names should count as equivalent?
