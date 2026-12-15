# Visual execution and figure choices

| Reader question | First choice | What to annotate |
| --- | --- | --- |
| How does it work? | Original workflow or a clearly labeled redraw | Where inputs enter; what is held fixed; where output changes |
| What does the person actually do? | Real interface or a 2–4 frame task sequence | The moment of choice, what feedback appears, and the next action |
| What changed between conditions? | Side-by-side snippets or matched screenshots | One manipulated variable; equal zoom and comparable crops |
| Did it work? | Original plot or transparent reconstruction | Axis, groups, units, baseline, uncertainty, and the relevant panel |
| How could I repeat it? | Appendix prompt, settings excerpt, code, or run log | Version, inputs, boundary conditions, and what is missing |

## Capture and place

1. Log the figure's intended paragraph and reader question, exact URL/DOI, version, figure or PDF page, rights, and planned changes. Use primary sources first. When a paper names a demo or repository, check whether it shows the same version and behavior.
2. Open the source and inspect the actual figure. Capture the whole relevant panel including axes, labels and legend. If the original is dense, show a useful crop plus a link to the full source. Annotate outside the evidence or on a clearly labeled copy. Avoid an image of an entire PDF page when the reader needs one panel.
3. Keep the naming descriptive (`study-year-fig2-ablation.png`), use PNG for UI/text and compressed images where sensible, and avoid expiring asset URLs. For side-by-side comparisons, align scale; stack on narrow screens if cells become illegible. Prefer persistent attachments or appropriate hosted assets. If an embed fails, include a text fallback and direct link.
4. Put an adjacent caption naming author/year, panel/page, source and any crop/redraw/annotation. Add meaningful alt text where supported; if a connector cannot set it, keep a visible equivalent. Explain the figure's takeaway in the article, not only in the image.
5. Public access is not permission to republish. Check the particular figure/license and credit requirements, including third-party art in open papers. If reuse is not clear, link to the original or produce an original schematic without copying the artwork. Label synthetic data or diagrams as illustrative. Check every screenshot for names, IDs, credentials, participant traces, internal UI, or other private information before upload.

## Figures from paper PDFs

1. **Check the license first.** On arXiv, the license is shown on the paper's abstract page. CC BY, CC BY-SA and CC0 allow reuse with credit. arXiv's default non-exclusive license and "all rights reserved" do not grant you reuse; neither does a figure built from third-party art inside an open paper. Record the license in your evidence log, not from memory.
2. **When reuse is not allowed, redraw.** Draw your own schematic of the method, for example a Mermaid `flowchart LR`, from the paper's text rather than tracing its artwork. Caption it as self-drawn: `Schematic based on the method description in [Author, year](link); not the paper's figure (the original is not under a CC license).` Or skip the figure and say why in one parenthesis.
3. **Crop by caption.** [`scripts/crop_figure.py`](../scripts/crop_figure.py) finds the caption (`Figure 2`, `Fig. 3`, `Table 1`), takes the artwork above it, joins captions split across text blocks, avoids running headers, and detects one- or two-column figures. It needs PyMuPDF (`pip install pymupdf`). Run it with `python3 -I`, keep downloaded PDFs in their own folder, and render at 200 dpi.
   ```bash
   python3 -I scripts/crop_figure.py papers/2404.07972v2.pdf "Figure 2" figs/osworld-fig2.png
   python3 -I scripts/crop_figure.py papers/x.pdf "Table 1" figs/x-table1.png --caption-above
   python3 -I scripts/crop_figure.py papers/x.pdf - figs/x-fig4.png --page 12 --clip 300,325,582,533
   ```
4. **Open every crop.** The script prints the clip it used. Look at each PNG: is the whole figure there, with axes, legend and the full caption? Is there no header line or body paragraph? If not, rerun with `--clip`, adjusting the printed numbers. Never upload a crop you have not looked at.
5. **Caption with a page anchor.** Link the figure to the exact PDF page of the version you used (`…/pdf/2404.07972v2#page=4`), say what to look at, and state `Unmodified, CC BY 4.0` or what was cropped.

## Final check

- Does each figure remove a specific ambiguity? Can the reader locate the relevant detail without guessing?
- Are screenshots current and genuine? Are reconstructions labeled as such? Is an apparent change actually supported by the reported metric?
- Can the intended viewer open the source and asset? Does the figure still work in narrow or light/dark contexts? If you only reviewed source, mark rendered layout as unverified.
