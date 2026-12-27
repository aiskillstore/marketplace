# 搜集可用素材 · Material collection

**需要图片、获奖原稿、模板或配图稿时，先执行[下载与配图流程](auto-production.md)。** For actual materials use `prepare_submission.py` to retrieve originals and prepare the requested files. Use the discovery tools below to find sources, refine weak searches or produce a link-only shortlist when requested. Do not simply return the first page of search results or the raw tool output. All commands below run from the skill root. Use a private project folder outside the repository.

## A. Locate the event · 从赛事名定位官网

```bash
python scripts/competition_sources.py --event "美赛" --edition 2026 --languages en zh --out ../event.json
python scripts/competition_sources.py --event "グッドデザイン賞" --languages ja en --out ../design.json
python scripts/competition_sources.py --family engineering --out ../engineering.json
```

- The [directory](competition-sources.json) lists organizer and platform leads. Its region and language tags describe where to look, not eligibility, accepted submission languages or active registration. Names, acronyms and aliases can be ambiguous. Check for multiple matches. With no filters, the first script returns the entire directory.
- `--edition` is a search hint. `--languages` generates search phrases in en, zh, es, pt, fr, de, ja, ko, ar, it, ru, hi, id and tr. It can reuse an existing alias but does not translate the event name or run a search engine. Search the organizer's original name, native abbreviation and English version separately. Try short combinations if a literal full-name query is too restrictive.
- **No directory match**. Still use the generated queries. Search the web for the original-language call, governing body, regional qualifying body and published corrections, then narrow to the verified domain. For unsupported languages, translate the concepts in context. Keep classification open to other formats. A directory miss is never evidence that a contest does not exist.
- **Looking for opportunities**. First search the user's country or region, level, subject and eligibility, then widen geography. Check the actual registration page before claiming an event is open. Preserve distinctions between deadline, fee waiver, call, jury announcement and event date. See [global guidance](global-playbook.md).

## B. Collect rules, briefs and examples · 查原页和附件

```bash
python scripts/competition_sources.py --page https://www.imo-official.org/regulations/ --out ../links.json
python scripts/competition_sources.py --page https://www.imo-official.org/assets/documents/imo-general-regulations.pdf --save-pdfs ../01_requirements --out ../files.json
```

The first command reads the requested HTML page and indexes likely links. The second opens a selected PDF, verifies that a PDF reader can parse it, records page count and SHA-256 and, with `--save-pdfs`, keeps a local copy. Use public documents you are permitted to retain. Keep embargoed tasks, entrant data and copyrighted entries private. The demo paths illustrate general regulations. Verify annual rules separately.

- Repeat `--page` up to eight times for explicitly selected public HTTPS inputs. No recursive crawl, authentication, cross-domain redirect or automatic linked-file download. Responses above 20,000,000 bytes are skipped. HTML extraction is heuristic and stops at 200 candidate links. Check embedded viewers, JavaScript tabs, tables and images separately.
- `directory` and `link_only` are leads. `html_opened` / `saved_html` / `pdf_opened` mean the file was parsed, **not** that the contents have been reviewed. Verify title, year, body, issuing authority and amendments. A site's terms of use may have been classified as contest rules. An archive link may lead to results, not a full submission.
- For a legitimate saved page use `--page ORIGINAL_HTTPS_URL --saved-html ../saved.html --out ../saved-links.json` offline. For denied or dynamic pages use a normal browser when permitted, a public alternate from the same organizer or a user-provided copy. Never bypass a login or guess a private attachment URL.
- 查往届时分开查“官方获奖名单”和“公开作品正文”。以项目题名、团队、赛道、年份交叉匹配。获奖团队的代码仓库也可能对应后续版本。赛事结论不得靠二手转载证实。中国校赛另见[规则层级与 A–E 分级](research-and-evidence.md)。

## C. Search by material type · 按缺口查素材

Before sending a query, remove team names, unpublished methods, identifying filenames, internal numbers and confidential text. The collector sends only the explicit public queries to the chosen catalogs. Never put private inputs in `--public-query`. No keys or accounts are required by these adapters. Rate limits and coverage vary.

| Provider | Intended use | Verify before relying on it |
|---|---|---|
| crossref | Journal metadata and DOI leads | Full text, year, correction or retraction, population, table or figure. No assumption of image rights |
| datacite | Dataset records and DOI links | Actual availability, version, variables, geography, date range, redistribution and event policy |
| github | Public repositories whose metadata suggests a contest | Official event and edition, license, provenance and existing work policy. Year is repository creation. Never run unknown code |
| archive | Internet Archive text records | Actual primary publisher, edition, access and reuse. This is not an official winner database |
| openverse, commons | Public illustration candidates | Original file page, author, attribution, reuse and editing restrictions, consent |
| nasa | Space and Earth imagery | Original credit, third-party rights and original dimensions. Width often unknown |

```bash
python scripts/collect_materials.py --providers crossref datacite github --public-query "urban heat island" --limit 6 --out ../research.json
python scripts/collect_materials.py --providers openverse commons nasa --public-query "urban heat island" --public-query "ilha de calor urbana" --exclude cartoon --out ../visual.json
python scripts/collect_materials.py --include ../research.json ../visual.json --out ../shortlist.json --html ../shortlist.html
```

- One to four query variants, up to 30 results per source per query. Translate the topic deliberately. For images try object + action + setting, then a technical synonym. For datasets try place + period + measured quantity. Search a separate topic per run when purposes differ.
- If the first batch misses, inspect why. Broaden a term when there are too few results. If “conveyor” returns sushi, add `parcel sorting` and exclude `sushi`. When metadata is weak, inspect the original gallery or official data portal. Try the user's authoritative sources before introducing another catalog. Do not keep retrying a rate-limited endpoint.
- `--require` requires every listed term. `--exclude` drops a result containing any listed term. These are metadata substring filters. `--min-width 1200` excludes unknown and smaller image widths. Re-run against a saved JSON using `--include` to filter offline. A local source registry in `{"sources":[{"title":"…","url":"https://…","kind":"rules"}]}` format is also accepted.
- All candidates remain pending. Sorting reflects access and keyword matches only. The JSON preserves retrieval paths and errors. Duplicate photo URLs and DOIs merge with provenance. Similar titles alone are not sufficient. `--html` makes a local Chinese/English filterable list. Click titles to verify, save picks and export before closing. Treat even a filtered export as private until reviewed. The two collection commands return 0 for hits, 1 for partial failure with retained hits, 2 for no candidates or invalid input. Check individual run counts even when the status is 0.
- 选图要看实物。无字照片先看本地缩略图总览并给图 ID 打标签。核对图中主体、图例与原页。用[本地识图流程](visual-research.md)复核，公开图不可冒充现场证据。

## D. Deliver the selection · 给出有用的取舍

For each requested item show **what it answers, where it came from, what can be reused, and what remains unknown**. Give the user the best items first, the local index if useful, and any consequential missing evidence. Separate competition rules, primary data, inspiration and the team's own work. Record the date checked, edition, source URL and locator, actual license and required credit, and which conclusions depend on the material. If the user asks for an asset pack, collect permitted originals when possible and provide a source ledger. When only links or metadata are available, say so.

例：寻找城市热岛比赛的地图。若候选图展示的是某日地表温度，原始任务要比较全年夜间气温，这张图只适合说明空间差异。不能用其颜色反推出全年数值。改查本地气象观测、站点时间序列与城市边界文件，逐项确认单位、覆盖范围和数据许可。获奖页面可展示图例如何引导阅读，不可拿获奖图换标题当自己的实测结果。
