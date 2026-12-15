---
name: yuzhang-style-notion
description: Write, revise, or translate research notes, paper walkthroughs, literature reviews, and technical explainers in Yuzhang's Notion style. One concrete question carries the page, real paper figures and screenshots sit right after the paragraph they explain, and every number keeps its source, version, and limits. Use when asked for Yuzhang's style or the Harness study-note style, a readable or skimmable Notion research note, a figure-led paper walkthrough, a survey page that compares several papers, deepening an existing note with more papers, a recurring series update, or 论文笔记、论文精读、文献综述、研究笔记、把原文做深入. Preserve original structure, voice, and image anchors when revising, deepening, or translating.
license: MIT
metadata:
  author: Yuzhang Zhong
  version: "1.2.0"
---

# Yuzhang Style for Notion

A reader should be able to skim the headings, highlighted judgments, figures and captions and still follow the argument. On a second pass, the prose should explain how each conclusion was reached.

## 1. Start with the source and the reader

Read the existing page and its images before editing. If a style reference is available, identify its opening question, section order, color usage, and figure–paragraph pairings. Use that structure before inventing a new one. Separate the user's original prose from drafts written by someone else. Ask only for information that materially changes the work.

Record the source version, reader, language, and delivery surface. If you can read only an abstract or excerpt, say so and do not fill in missing methods. Choose the mode:
- **New research note:** Build a story around the reader's question. Use the conventions below, not a rigid template.
- **Revise:** Preserve the existing argument, images, and placement unless they demonstrably confuse the reader or the user wants them changed. Fix gaps and wording in place.
- **Deepen:** Add papers, routes, or sections to an existing page in place. Do not create a parallel "deep version" page. Insert at the logical position, keep the numbering, caption form, and voice, and then update everything that refers to the old structure: the signpost sentence, summary tables, evaluation table, open problems, comparison table, references, and cross-references such as "see 2.5".
- **Translate:** Translate paragraph by paragraph, including headings, captions, callouts, and notes. Preserve the image order, relative placement, links, numeric scope, and tone. Do not silently summarize or replace the original language version.

## 2. Outline the problem before listing work

Open with a concrete tension a reader can picture. Give a short map of how the page answers it: a pipeline, a set of choices, or a before/after comparison. Use numbered H2s for major steps, H3s only when they earn another layer. Name sections for the question each answers, not just the paper or tool.

Title the page with the topic and the path it covers (`Topic: from A to B`). A new page opens in this order: the concrete scene → one orange-highlighted judgment → a figure of the scene → how this page differs from neighboring pages → one bold arrow line that maps the whole page. Keep the opening example alive: after a method, a table, or a set of numbers, return to it in a sentence or two. When a section has several subsections, start it with one signpost sentence saying how they divide the work.

For a core paper or case, cover what breaks, what the authors changed, what the reader can see, what the evidence supports, what it means for the system the page is about, and what remains unresolved. When two papers share an idea, name the earlier one in the later paragraph and say how they differ. Put a source anchor with version and section right after the claim it supports (`[paper v2 §3]`). Keep the denominator, comparison group, and conditions next to each number, and add one sentence on what the result cannot be read as. Budget (steps, tokens), single run vs average vs best-of-N, partial vs binary scoring, public benchmark vs the authors' own dev set, and abstract vs body-table mismatches change what a number means; check them with [the number-scope list](references/number-scope.md). Use natural paragraphs rather than stamping identical labels on every entry. Connect sections: explain why the previous approach leaves a question for the next one. Distinguish reporting from your own inference.

Use a table only when three or more items share the same dimensions. After an evaluation table, say which conditions differ so it is not read as a leaderboard. Save adjacent work and version notes for a short list or a toggle; keep essential caveats in the main reading path.

For a survey page, research in two rounds before writing: build the routes from full-text reading, then search specifically for what the skeleton is missing, such as test-time scaling, memory, longer tasks, diagnostic and safety benchmarks, and counter-evidence. [Survey research](references/survey-research.md) gives the procedure and an evidence log format. End a survey with open problems that each cite evidence and a comparison with neighboring topics.

Close with what to try first: a controlled contrast, one metric for the benefit, one for the cost, a result that would rule the idea out, and whether it has been run. [Page patterns](references/page-patterns.md) shows each of these with examples, along with the hub page for a series of notes.

Write in the requested language only; do not add a second-language version unless asked. In Chinese, keep ordinary rhythm and familiar technical terms where useful. Use brief sentences around important turns, longer ones when a mechanism needs them. Replace stock transitions and vague praise with the concrete action, result, or trade-off.

## 3. Give every figure a job

For each core section, plan visuals for the moments where a reader needs to see the mechanism, the interface, the comparison, or the result. Use more than one when each answers a different question (e.g., workflow plus result); do not enforce a figure quota. Prefer paper figures, real interfaces, task sequences, appendix prompts, and source-backed charts over stock art or generated fillers.

Before drafting core sections, make a private map: `claim → source version + exact location → scope → figure and rights (if any)`. Mark each as reported, interpretation, proposed, or unverified. Use [the evidence pass](references/evidence-pass.md) for the worked map and stop conditions.

Use this order: **set up a question → place the figure → caption it → explain what to infer**. Keep the figure immediately after the paragraph that introduces it. Captions identify the figure and direct attention to the relevant panel/axis/UI action; the following prose interprets it and states the limit. An original figure's caption reads `[Author, year, Fig. N](link to the section): what to look at. Unmodified or cropped; license.` Your own schematic says how it was made and that it is not the paper's figure. Generated art can illustrate a concept, but cannot stand in for a real interface, a reported result, or an experiment. Do not dump panels into a gallery or shrink them into unreadable grids. Reuse a paper's figure only when its license allows it (on arXiv, check the abstract page: CC BY, CC BY-SA or CC0); otherwise redraw the method as a labeled schematic or skip the figure and say why. Open and inspect every crop before uploading. Use [Visual execution](references/visual-execution.md) for capture, rights, accessibility, mobile checks, and the PDF crop helper.

## 4. Keep the layout quiet

Use a readable single column and stable heading hierarchy. Keep each paragraph to one idea, but let related ideas sit together. Bold defining terms or a one-line process; use **orange highlight** sparingly for a distinction that prevents misreading and **yellow highlight** for a practical takeaway worth finding later. These are roles, not decorations or the only way meaning is conveyed. Use native Notion blocks when possible, avoid walls of callouts, and collapse references or long appendices, not core evidence.

End with a collapsed H2 for references and version notes. Each entry gives authors, the bold title, venue and year, a link to the version actually used, and one line on whatever changes the reading: preprint or published, which version the numbers come from, or why a denominator differs from the main text.

## 5. Check the page as a reader

Read headings + figures + captions only; then read the full narrative. Verify any result against the primary source and check the version, condition, denominator, units, and absolute vs relative change. Check that images and links actually render for the intended audience and that captions and important labels remain legible on mobile. Never report a visual QA pass if only text/source was inspected. After writing to Notion, fetch the page again and check that images are uploaded file blocks placed after their paragraphs, diagrams and tables render, and no warnings remain. Before sharing, verify the authorized destination and remove unreleased, restricted, or identifying material. Without a named destination, create a private draft; do not move, share, or delete pages the user did not name. [Notion execution](references/notion-execution.md) covers block syntax, image uploads, in-place edits, and recurring series updates.

Before delivery, ask three questions: Can the reader find the main point from headings and captions alone? Can they trace each consequential claim back to a pinned source? Would anything in the screenshot be surprising to show this audience? For a repeatable run, follow [the runbook and acceptance checks](references/runbook.md). The [Auto-Research example](examples/auto-research/README.md) and [OSWorld example](examples/osworld-note/README.md) include their inputs and worked, figure-led notes.

Start a new draft from [the single-question template](templates/research-note.md), or from [the topic survey template](templates/topic-survey.md) when one page compares several papers or approaches. [The worked example](examples/figure-led-section.md) shows one section end to end; [examples/](examples/README.md) has a full paper walkthrough, a before-and-after revision, and an in-place deepening, all built on CC BY papers. None of these replaces an existing user outline.
