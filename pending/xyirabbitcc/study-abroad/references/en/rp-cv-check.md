# Cross-check a research proposal and CV

Read in both directions. Which demonstrated experience supports each proposed aim? Which claim, if any, can each experience support? With only one document, use the [proposal](rp-polish.md) or [CV](academic-cv.md) guide and proceed.

## Give the same evidence two jobs

| Evidence | What the CV can say | What the proposal can ask | Interview probe |
|---|---|---|---|
| Team comparison | Personal design or implementation, measure, baseline and sample | Which explanation the comparison left unresolved | What did you decide and what would another baseline change? |
| A theorem and limited simulations | Conditions of the result and the tested range separately | Which assumption to relax and how to test it | Is the condition sufficient? What does a finite run establish? |
| A system used across sites | Verified settings, owned interface and disclosable outcomes | What labels, alignment, holdouts or access a new site requires | Without the target data, what is the smallest viable study? |

An interest can follow from a limitation in the earlier study. Avoid retrofitting a lifelong motivation. Keep proposed work out of completed experience and distinguish individual work from team success.

## Verify before matching

1. For a PI or post-meeting review, use the [supervisor guide](supervisor-review.md) first. A CV may hold a measured result while the proposal explains its outstanding question. Repetition is unnecessary.
2. For consequential claims make a private row recording source version, table or note, precise sample, comparison direction, units, values, individual role and inference limit. Check the original text and appendices. Remove or narrow unsupported claims.
3. Map each aim to evidence or a training and validation plan. Check dates, titles, submission status, author order, abbreviations, figures and tense. In bilingual work use a shared fact ID, preserve co-authorship and avoid promoting “submitted” to “accepted” in translation.
4. Update slides or a talk only within the requested scope. Otherwise identify affected locations. Check page and word limits, anonymity, comments, revisions, links, file names and portal versions.

## Optional local checks

Run from the skill directory on authorized materials. The numeric examples are fictional. Derive the expected terms from a trusted source, independently of the draft being checked.

```bash
python3 scripts/check_pair.py --lang en --rp proposal.docx --cv academic.docx --numeric-refs --same-sentence "cohort A|0.63|0.75" --same-sentence "cohort B|0.84"
python3 scripts/review_materials.py --lang en academic.docx --base original.docx --keep "Publications"
```

- Each repeated `--same-sentence` group must appear together in a sentence in every supplied file. Use this only for facts actually shared in both texts. Translations, different wording and sensible omissions need human judgment.
- `--numeric-refs` compares bracketed numeric citations and a numbered bibliography under a recognizable heading. Author–date styles, footnotes and automatic fields require other checks. The tool cannot determine whether a source supports a claim.
- DOCX locations refer to nonempty body paragraphs. TXT and Markdown use nonempty lines. Exit 0 means no requested flag was raised, 1 means review, 2 means invalid input or read failure. A clean check cannot establish truth, authorship, layout or readiness.

Deliver a clean copy, annotations or targeted changes as requested. Explain the two or three changes that most affect the review. Locate each unresolved conflict and identify the record that would resolve it. Avoid unsupported scores.

[中文指南](../rp-cv-check.md) · [Skill index](../../SKILL.md#english)
