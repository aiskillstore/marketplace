![Journal123 — Find journals for your research](journal123.jpg)

# Journal123 · Journal Finder

[简体中文](README.zh-CN.md) · [Journal123](https://journal123.com/en/ai) · [Skill instructions](SKILL.md)

Which journals publish work on your topic, and what do they charge? Ask your agent to build a shortlist, compare journals by ISSN, or check a publisher link against the Journal123 directory. You can also add journal details to a copy of an Excel workbook.

## Install

With the [skills CLI](https://skills.sh/):

```sh
npx skills add momo2029/journal123-skill
```

Select your agent when prompted. For a manual install, [download the Skill ZIP](https://github.com/momo2029/journal123-skill/releases/download/v1.0.1/journal123-skill-v1.0.1.zip), unzip it and copy the `journal123-skill` folder into your agent’s skills directory. The scripts require Python 3.9+ and network access to `journal123.com`.

## A worked example: where would a study of MOOC videos fit?

[Guo, Kim and Rubin (2014)](https://doi.org/10.1145/2556325.2566239) analyzed 6.9 million viewing sessions across four edX courses. They measured how long students watched and whether they attempted the exercises that followed. Suppose you have a **new** study on the same topic and a **US$500** publishing budget.

> Search for open access journals using “online learning”. Compare Online Learning and OLER by ISSN, check the submission links and flag any differences between listed fees and publisher prices.

Both journals appeared in the [directory comparison](https://journal123.com/en/compare?issn=1092-8235,2798-2351). Here’s what the publishers said on December 29, 2026:

| Journal and submission page | Research fit | Journal123 APC | Publisher APC |
| --- | --- | ---: | ---: |
| [Online Learning](https://olj.onlinelearningconsortium.org/index.php/olj/about/submissions) · 1092-8235 | Online and blended learning, mainly in higher education | $0 | [No publication fee](https://olj.onlinelearningconsortium.org/index.php/olj/about) |
| [Online Learning in Educational Research (OLER)](https://journal.foundae.com/index.php/oler/about/submissions) · 2798-2351 | [Instructional media and learner engagement](https://journal.foundae.com/index.php/oler/focusandscope) | $750 | [$700 on acceptance](https://journal.foundae.com/index.php/oler/apc) |

**Start with Online Learning** if the study concerns higher education. OLER fits the video design question, but even the lower figure exceeds the budget by $200. Its fee page lists proofreading separately. Both submission pages are on the domains recorded for those ISSNs. This example used public keywords, not member-only abstract matching.

## Try it

> Find five open access education journals that explicitly charge no article processing fee. Exclude journals with unknown fees. Link to each journal and explain what you checked.

> Compare Nature and Science by publisher, annual output and citation metrics. Include the source and year for each metric.

To try a lookup without an agent, run this from the repository root. No account or extra Python packages are needed:

```sh
printf '%s' '{"queries":["0028-0836"],"lang":"en"}' | python3 scripts/journal123.py get_journals
```

For Excel only, install `openpyxl` in your Python environment. Confirm that the selected column contains only journal names or ISSNs. Row 1 is the header.

```sh
python3 -m pip install 'openpyxl>=3.1,<4'
python3 scripts/spreadsheet.py input.xlsx enriched.xlsx --column B --lang en
```

The script sends lookup values from column B, not the workbook. It writes a new file, marks ambiguous or missing results, and fills in details only for exact matches.

## Privacy and limits

- Lookups send the query to the [Journal123 API](https://journal123.com/en/ai). Use public keywords to explore a topic without sharing a manuscript.
- Manuscript matching requires a read-only member token in `JOURNAL123_TOKEN` and explicit consent for each request. Only send a de-identified title and optional abstract. Never put credentials or unpublished text in shell arguments or chat logs.
- A directory match is not proof of authenticity. Check the publisher’s current author guidelines before submitting. An unknown fee is not a zero fee.

[API parameters and quotas](references/api.md) · [Examples](examples/requests.md) (in Chinese)

## License

[MIT](LICENSE) covers this client and its documentation, not the hosted service or journal database.
