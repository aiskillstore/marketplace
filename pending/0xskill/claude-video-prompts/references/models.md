# Which Claude model

Facts below are quoted from Anthropic's own announcement pages (dates from
https://www.anthropic.com/news), checked 2026-11-14. Prices and plans change; the linked pages
are the authority.

| | Claude Opus 5.5 | Claude Fable 5.2 |
| --- | --- | --- |
| Announced | September 22, 2026 | November 9, 2026 |
| API model id | `claude-opus-5-5` | `claude-fable-5-2` |
| API price per million tokens (input / output) | $4 / $20 | $8 / $40 |
| Anthropic's positioning | first model of the Claude 5.5 family; "performs at the level of Claude Fable 5.1 on most work" | "best for the most ambitious, open-ended technical work"; for most coding and knowledge tasks Anthropic recommends starting with Opus 5.5 |
| Source | https://www.anthropic.com/claude-opus-5-5 | https://www.anthropic.com/claude-fable-and-mythos-5-2 |

On a subscription, both models are used inside your plan's limits. At launch, the Fable 5.2
announcement said Fable is included for up to 50% of weekly usage limits on Pro plans and
standard seats on the Team plan; check your plan's page for what applies now.

## How to choose for video work

This is our guidance from making the library, not an Anthropic claim:

- **Start with Opus 5.5.** Every prompt in the library was tested with it, and most short motion
  pieces (titles, stats, charts, lists, product cards) are well within its range at half the
  price of Fable 5.2.
- **Reach for Fable 5.2** when the composition has many interacting parts that must stay
  consistent: a camera travelling across a large diagram, dense UI mock-ups, generative canvas
  work where every frame is computed from time, or a 20-30 s piece with many shots. Those are
  the prompts marked "Fable 5.2 recommended".
- **Whatever the model**, quality comes from the prompt: exact copy in quotes, timestamps per
  beat, hex colours, a named font, motion words (snappy, smooth, dramatic) and the
  determinism rules. A vague prompt on the strongest model still gives a vague video.
- **Long pieces cost more than they look**: tokens grow with the number of shots and fix-up
  rounds, not with seconds of video. Keep motion graphics under 30 s and iterate on draft renders.
