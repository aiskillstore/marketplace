---
name: diffrail-card-fit
description: Inspect a translated product card for title clipping at one viewport. Use when a user shows a long label, a cut-off translation or an apparent collision with a price.
---

# Inspect one translated card

Use the supplied screenshot or a permitted local preview. Keep actual wording, writing direction, currency and price formatting intact. Choose one representative failing card and report the viewport if known.

1. For a screenshot alone, describe visible truncation or overlap and note what evidence is missing. Do not invent DOM measurements or claim that hidden text is known.
2. For a rendered preview, wait for its fonts and actual label. Identify the title box, containing flex or grid item and price. Record the title's clientWidth, scrollWidth, clientHeight and scrollHeight in CSS pixels. Check overflow, line clamp, white-space, text-overflow, direction and the size of the containing track.
3. Treat a difference greater than one CSS pixel as a candidate. Confirm an actual clipping ancestor, ellipsis or line clamp. Visible overflow can still overlap a sibling. Compare rendered text rectangles to the price in both axes when available. Distinguish intended truncation from a defect.
4. Choose the smallest appropriate change. A flex item with an automatic minimum may need min-inline-size set to zero. A flexible grid track may need minmax(0, 1fr). An unbreakable identifier may need overflow-wrap set to anywhere. Preserve the meaning of the title and the full price.

Report the exact label, width, evidence and proposed change. Only apply edits when requested. After a change, retest the same label and width with the same fonts. Flag an untested fix explicitly.
