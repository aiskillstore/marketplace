# Implementation decisions

Use this branch for requests such as “Can we add local invoice export without building the whole thing?” A normal request to find an invoice exporter stays on the shortlist path.

## Find out what actually needs building

1. Check the existing project, installed tools and versions using authorized read-only evidence. Include configuration, interfaces, tests and the capabilities already paid for. If inaccessible, say what is unknown. Never send private information, paths or code to a search engine.
2. State the end-to-end acceptance test, the hard constraints and any ordered preferences. Respect a fixed stack or a user-selected path. Look for complete products **and** building blocks using separate capability terms. Follow the search and evidence rules in SKILL.md. Check the license of the actual code and edition in use.
3. For each component record exactly what it supplies, where it runs, its interfaces, gaps and sources. Preserve useful pieces even when the standalone review fails. Check the boundaries between components, including versions, formats, authentication, privacy and failure handling. Two feature lists alone cannot establish interoperability.
4. Compare the best supported option for each path below. For each viable path check functional fit, platform, data flows, permissions, licensing and the user's other hard limits first. Then compare maturity, usage fees, initial effort, operating cost, upgrade burden and who could maintain it. Treat an unassigned owner as a proposal. Apply explicit preferences in order. State assumptions and ranges when useful. Stars only help discovery. Do not invent a budget, score or delivery estimate.

| Path | What must be established |
| --- | --- |
| Direct reuse · 直接复用 | One existing product or local capability works end to end with permitted configuration. Name the setup and any edition limits. |
| Integration · 组合集成 | Existing components provide the capabilities together. Cite both ends of the handoff and name any wiring or tests still needed. |
| Adaptation · 二次开发 | Identify the upstream base, supported extension point or files to change, exact missing behavior, modification rights, tests and cost of keeping up with upstream. |
| Custom build · 自主开发 | Describe the smallest owned implementation, reusable primitives, feasibility evidence, tests, ongoing owner and a positive reason it wins, such as lower total complexity. |

Lead with **one** preferred path and the decisive trade-off. Give a short comparison of the other three, naming concrete projects or local capabilities, remaining work, key risks and source links. A small decision can fit in a paragraph. Prefer proven reuse on a tie. Distinguish observed behavior, documentation, and proposed work. Be explicit about which statements are estimates.

Scope rejection to the options checked. A rate limit, empty results or missing evidence cannot justify custom development. Keep confirmed alternatives, label uncertain paths, and name the smallest check that could change the decision. If no recommendation can be defended, defer the choice. Respect the original task's authorization for any implementation or external action.

## Optional offline check for one GitHub packet

For a structured comparison with one shared `--must` packet, use the sibling script `scripts/decide.py`. It checks the reviewer's reasoning for coverage and evidence structure. It does not choose by score, read external URLs, interpret license terms, or test compatibility. For local-only options, multiple snapshots or mixed plans outside this format, apply the same reasoning in prose with independent sources. Never invent a repository, mix line IDs across snapshots, or drop a viable local option to fit the script.

Set `C` to the absolute path of `scripts/decide.py` and use the private directory from SKILL.md.

```sh
python3 "$C" "$D/packet.json" --template > "$D/plan.json"
# Complete plan.json after reviewing the evidence.
python3 "$C" "$D/packet.json" "$D/plan.json"
```

- Fill `inventory`, `rationale`, and all four `routes`. Set `choice` to one viable key or JSON null. Add `next_check` for uncertain or incomplete decisions. Each route needs `why` and a `status` of `blocked` (include `basis` with evidence of the conflict), `unknown` (put partial leads and gaps in `why`), or `viable` (assess as below).
- Each viable path needs short assessments of `platform`, `privacy`, `license`, `maturity`, `cost`, `effort`, `maintenance` and `risk`. Only call a path viable after checking its hard limits. For ordered preferences supply `preference_proof` in order, one verified HTTPS URL or null each.
- `parts` lists components. Each has a packet `repo`, a `role`, and a `proof` array with one entry per hard requirement. Use the same reference and license rules as the ordinary review. Put null for capabilities the component does not supply. For example, `{"repo":"demo/export","role":"writes CSV","proof":["L2",null],"interface":"L3"}`.
- `reuse` needs one complete part. `integrate` needs at least two distinct parts covering everything, an `interface` reference per part and a `handoff` explanation. `adapt` needs one partial base and an `extension` reference to an extension point or modifiable source in that repository. `build` has no product parts. For the last two, describe the remaining `work` and map each uncovered requirement label in `design` to a verified HTTPS feasibility source. Such work stays in `planned`.
- `partial` narrows the recommendation to verified options. `pending` returns no choice. Failed searches and incomplete comparisons cannot select a custom build. Fix invalid inputs on `failed`. Exit code 2 signals pending or invalid input.
