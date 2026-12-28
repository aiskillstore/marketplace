# Installation and command reference

[Home](../README.en.md) · [Case library](case-library.md)

## Install

Clone the full directory into a skill path supported by your agent. For an agent that reads project-local skills, run the following commands. The tools use Python 3.10 or later. A virtual environment is recommended.

```bash
git clone https://github.com/2011185725jk-ctrl/write-competition-application.git .agents/skills/write-competition-application
cd .agents/skills/write-competition-application
python -m pip install -r requirements.txt
```

## Download originals and prepare an illustrated draft

Ask the agent to locate the organizer, download permitted past entries and official templates, retrieve high-resolution images and match them to your text. The agent creates the job file and checks the originals. Try this independent practice example.

```bash
python scripts/prepare_submission.py examples/heat-island.json --out ../heat-practice
```

Open `index.html` in the output folder. The job retrieves a public past paper and looks for two diagrams. Results vary with site availability and licensing. Images are screened by topic, rights metadata and actual dimensions (default long edge 1600 px, short edge 900 px). The agent inspects the pictures before final use. Word is editable. PDF and page previews require LibreOffice or Windows Word.

Use `--materials-only` for files alone, `--reuse path/to/manifest.json` to reflow verified local bytes, or `--offline` for explicitly supplied local files. Use a fresh output folder. [Configuration and review](auto-production.md) covers approved hosts, figure slots, topic aliases, original SHA-256 checks and filling a verified DOCX copy. Organizer documents are kept separately from illustrative images. Never treat third-party work as evidence of your own results.

## Build an offline directory

```bash
python scripts/competition_sources.py --out dist/events.json
python scripts/collect_materials.py --include dist/events.json --out dist/library.json --html dist/library.html
```

Open `dist/library.html` and switch to English. Search, filter and export your picks before closing the page. The [starter directory](competition-sources.json) contains 40 contests or platforms and 71 additional resource records across 14 categories. These are discovery leads. Dates, eligibility and availability must be checked for the current edition. For an unlisted contest use its native name, local governing body and official website. The tool generates search hints in 14 languages. It does not translate names or run a general web search.

## Collect public materials

```bash
python scripts/competition_sources.py --event "WSDC" --languages en es --out dist/debate.json
python scripts/collect_materials.py --providers crossref datacite github archive openverse commons nasa --public-query "urban heat island" --limit 5 --out dist/heat.json --html dist/heat.html
```

Use relevant providers only. Public queries are sent to the selected services. Local JSON imports stay local. Metadata is not an endorsement or reuse license. Check asset credits, data permissions, prior work and AI policies. The collector records errors and preserves successful results when another source is unavailable. See the [guide](collecting-materials.md) for HTML link extraction, explicit PDF archiving, multilingual queries and deduplication.

## Check an entry

`scripts/check_entry.py` works offline. Save a JSON manifest next to your files, recording only requirements that actually apply. This illustrative example checks the exact column order and the identifier set, preserving leading zeros.

```json
{"files":[{"path":"submission.csv","kind":"csv","columns":["id","score"],"id_column":"id","reference":"sample.csv"}]}
```

```bash
python scripts/check_entry.py ../project/entry.json
```

The checker also handles ZIP file lists, image pixel dimensions, UTF-8 text counts and byte limits. Record a deadline only when its UTC offset is known. A pass covers the specified structural checks. Review the content and official rules separately. No uploads, payments or registrations are performed.

The original Chinese application workflow, local image indexing, optional Windows or Tesseract OCR, template filling, illustrated Word output and PDF review remain available. Some specialist documentation and diagnostic messages are in Chinese.

## Contribute

Submit primary organizer links, native names and common aliases. Avoid private entrant materials, copyrighted submissions and changing deadlines. Run `python -m unittest discover -s tests -v` offline before proposing a change. To build a local archive, run `python scripts/pack_skill.py . --out dist/write-competition-application.skill`.

[MIT license](../LICENSE)
