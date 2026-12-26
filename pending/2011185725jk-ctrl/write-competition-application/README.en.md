<a href="https://2011185725jk-ctrl.github.io/write-competition-application/"><img src="assets/masthead-en.svg" width="100%" alt="Competition Assistant · Award research and submission writing"></a>

<p align="center">
  <strong><a href="https://2011185725jk-ctrl.github.io/write-competition-application/">Search online ↗</a></strong> &ensp; <a href="#installation">Install</a> &ensp; <a href="https://github.com/2011185725jk-ctrl/write-competition-application/releases/latest">Download</a> &ensp; <a href="references/commands.en.md">Docs</a> &ensp; <a href="README.md">中文</a>
</p>

**Competition Assistant** is an open-source skill for agents such as Codex and Antigravity. Find comparable award winners, check the evidence behind each award and prepare an editable submission using this year's template.

The [public search page](https://2011185725jk-ctrl.github.io/write-competition-application/) covers **85 projects and 96 records**. Search in your browser without installing anything. Install the skill to download available originals, compare documents and prepare a draft.

```bash
npx skills add 2011185725jk-ctrl/write-competition-application
```

[Set up Python](#installation) · [Download an editable Word example](https://github.com/2011185725jk-ctrl/write-competition-application/releases/latest/download/engineering-example.docx) · [Cite the software](#citation)

## Featured projects

| Project | Primary material | What to compare |
| --- | --- | --- |
| [BUPT · Challenge Cup](https://2011185725jk-ctrl.github.io/write-competition-application/#defense) | 27-slide presentation and technical document | Slide 5 and page 11 of the original compilation show how the same architecture works in two formats. |
| [University of Waterloo · CFA Research Challenge](https://2011185725jk-ctrl.github.io/write-competition-application/#finance) | Equity research report and presentation | Trace the growth assumptions from the written analysis to the valuation. |
| [Urban heat · M3 Challenge](https://2011185725jk-ctrl.github.io/write-competition-application/#heat) | Modelling paper | Check how the team tested the model against observations. |

## Installation

Paste this into a file-capable agent such as Codex or Antigravity.

```text
Install this skill and its Python dependencies, then build a local case library.
https://github.com/2011185725jk-ctrl/write-competition-application

I'm modelling urban heat waves. Find comparable winners, save the available full papers
and show me where each team tested its predictions. Separate other competitions from mine.
```

After running the [Skills CLI](https://github.com/vercel-labs/skills) command above, open the installed skill directory with Python 3.10 or later and run the following commands.

```bash
python -m pip install -r requirements.txt
python scripts/quickstart.py
```

Open the generated `index.html` to inspect the example diagram, source data and editable Word document. This offline exercise uses synthetic data and needs no Office installation or case library.

## Citation

Use GitHub’s **Cite this repository** action or download [BibTeX](citation.bib) or [CITATION.cff](CITATION.cff) to credit the software. To cite an award entry, credit the original authors and publisher. Public project links carry only a record ID. [Download a poster](https://2011185725jk-ctrl.github.io/write-competition-application/poster.png) or [report how the tool worked for you](https://github.com/2011185725jk-ctrl/write-competition-application/issues/new?template=feedback.yml).

## Sources and coverage

Our urban heat example matched a [Challenge Cup project](https://www.hznu.edu.cn/c/2023-10-31/2891267.shtml) in China and retrieved [three complete M3 Challenge solutions](https://m3challenge.siam.org/resources/archives/2025-year-at-a-glance/2025-winning-solutions/). We could study the topic from the university's account and compare writing, charts and page layout in the full solutions.

For a Chinese national first-prize entry, open [the BUPT team’s Challenge Cup presentation](https://2011185725jk-ctrl.github.io/write-competition-application/#defense). Compare slide 5 with page 11 of the original technical document, then see how slides 16–19 handle speed and accuracy. Only pages 7–42 of the compiled PDF go into the local library.

The **96 records** include 21 complete works, 11 presentations (one Challenge Cup PPTX and ten CFA global champion slide decks), one team script, one technical excerpt and 62 showcases or reports. The local library also indexes **9,183 award-list entries** from two Chinese competitions. One project can have several records. We are still looking for verified complete application forms and business plans from those two competitions. [Recommend a public source](https://github.com/2011185725jk-ctrl/write-competition-application/issues/new?template=share-case.yml).

## Try it on your own work

| Have this ready | Ask the agent |
| --- | --- |
| A competition announcement | Find this year's forms and scoring criteria. Check eligibility and deadlines on the organizer's site. |
| A rough draft | Flag the three claims most in need of evidence. Point to the relevant paragraph and propose a revision. |
| Photos and data | Pick images that explain the mechanism. Keep our measurements separate from outside illustrations. |
| A final submission | Check the required fields, word limits, anonymity and file format. Show me the pages that need attention. |

New public works can be checked and saved in a private library for later projects. The tool analyses local files. It does not train a model. Respect the rules on collaboration and AI assistance. Verify reuse rights and keep private entries out of public issues.

[Commands and advanced examples](references/commands.en.md) · [Global playbook](references/global-playbook.md) · [Original downloads](references/auto-production.md) · [Changelog](CHANGELOG.md) · [MIT](LICENSE)
