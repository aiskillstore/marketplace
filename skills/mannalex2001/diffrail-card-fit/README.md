# DiffRail Card Fit

Inspect one translated product card for a clipped title or a price collision.

## Try a case

> A Traditional Chinese product title needs 280 CSS pixels in a 190-pixel box. What evidence would show whether the label is clipped or overlaps the price?

Expect a request to check the clipping ancestor, visible text and price rectangles. A 90-pixel width difference alone cannot tell you which words remain visible.

Provide a screenshot or a trusted local preview. A screenshot alone supports visual observations. Accurate measurements require a rendered page.

## Install in Claude Code

Use a current version of Claude Code. Add the marketplace once, then install this free plugin.

```sh
claude plugin marketplace add Mannalex2001/diffrail-checks
claude plugin install diffrail-card-fit@diffrail-checks
```

Start a fresh session and ask Claude to review the example above. See the [skill instructions](SKILL.md) and [interactive browser demo](https://mannalex2001.github.io/diffrail-checks/multilingual-layout-check/).

This plugin contains text instructions. No hooks or external services are bundled. Your selected AI provider handles any content you give it. [Usage terms](LICENSE).
