---
name: diffrail-cite-swap
description: Compare short before-and-after LaTeX excerpts for citation keys that disappeared or were swapped despite an unchanged total. Use for a focused review of literal cite commands.
---

# Compare citation keys in two excerpts

Keep the original and revision separate. Use supplied excerpts or scoped local text. Do not compile the document, execute TeX, upload text or edit references as part of this check.

1. Locate literal backslash-cite commands with ordinary brace groups, such as `\cite{north2024,south2025}`. Track line numbers and source order. Exclude obvious unescaped percent comments and verbatim examples. Respect escaped percent signs in ordinary prose.
2. Split simple key lists on commas and trim outer whitespace. Preserve case and punctuation. Record repetitions even though the primary comparison uses distinct sets.
3. Flag optional arguments, custom citation commands, nested macros, included files and ambiguous comment or verbatim boundaries as outside this small check. Never expand a guessed citation key. If a disappearing key appears in an unsupported form, report an unresolved change in syntax.
4. Compare original-only and revision-only keys. Give both line locations for an apparent exchange. Ask the author to verify whether neighboring differences represent a deliberate replacement. If only frequency changed, identify the key and both counts.

Report removed, added, changed counts and unresolved syntax separately. Preserve commands as evidence. Limit conclusions to the excerpts. Citation coverage and the accuracy of the source still require independent review.
