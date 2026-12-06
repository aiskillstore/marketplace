# Deep template (the full picture)

Deep has the same five parts as the brief, each one expanded. Use it when the user wants to rebuild their understanding completely: "walk me through the architecture / how it works", "what does the environment look like", "what's left before launch".
Draw wherever you can: a text diagram in the body, plus a PNG rendered with `scripts/draw_diagram.py` (the same method as in the brief template). The writing rules are the same as for the brief: write for a person, and explain project-internal terms on the spot.

## 1. What this project is

As in the brief, plus: target users or use cases, scope boundaries (what it does and doesn't do), and where the project came from.

## 2. Philosophy

As in the brief, plus: when and why each idea was adopted, and what it turned into in the design.

## 3. The current architecture, and how recent discussions changed it

1. **Overview diagram**: the components and how data and control flow between them, followed by one or two sentences on how to read it.
2. **What each part does**: a table of part, responsibility (in plain words), location (file or service) and current status.

   If the project is itself an agent or multi-agent system, cover these four points:
   - **Graph structure**: which nodes exist and in what order they run
   - **State**: where it lives, and who reads and writes it
   - **Node responsibilities**: what each agent or node is and isn't responsible for
   - **Edge conditions**: when each edge is taken, and when the run stops
3. **Walk through one full cycle**: follow one concrete example from start to finish (for example "after the market closes one day, first … then … and finally the ledger records an entry"). Users most often ask "how does it actually run?", and an abstract description doesn't replace this step.
4. **Evolution and key decisions**: the discussions that changed the architecture, in time order.

   | Date | Problem at the time | The user's view | What it became | What was given up |
   |---|---|---|---|---|

## 4. What we were doing before you left

As in the brief, plus a progress table: module or milestone, status (in words), how it was verified or what verification is still missing.

When reviewing "what's left before launch", split the list into four groups: meets the bar / still to build / needs you or someone external / done but not yet verified.

## 5. Next steps

As in the brief, plus risks and known limitations, and where to find the details (document links, one sentence each on what's inside).

End with one question.
