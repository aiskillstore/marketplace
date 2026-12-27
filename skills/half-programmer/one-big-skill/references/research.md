# Research and verified recommendations

Run from the trusted directory for this task. Replace `OBS` in each command with the full path to `scripts/one-big-skill.mjs` from this Skill, as a single argument. In an unpacked release, from the directory immediately above `one-big-skill`, you can use `node ./one-big-skill/scripts/one-big-skill.mjs` directly.

## Gather evidence

1. Identify the decision, relevant date, constraints and what would change the answer. Use public topic words. Keep private context in the host.
2. Use `node OBS brief "speech recognition"` for a starting list from public reference sites, Crossref and Hacker News. For one area use `discover web`, `discover papers` or `discover community` with the query. Search the wider web with the approved host search capability or `reach search` where available.
3. Read originals with `node OBS read https://shotcut.org/features/` or `node OBS read hn:32927360`. Use an authorized host reader for a DOI redirect, a video transcript or a site requiring authentication. Record URL, date, applicable version and the relevant passage. Check subsequent release notes against older tutorials before treating a claim as current. If they disagree, cite the evidence for the version in use. Distinguish a vendor claim, a community opinion, an inference and a measured result.
4. For user-authorized local evidence, `node OBS lookup notes.md "retention"` searches a single UTF-8 .md, .txt or .csv file in this directory, up to 512 KiB. Keep private excerpts and file names out of public searches. The output has up to 12 line references.
5. When a specialized method is useful, review it using the [connection guide](connections.md). Apply it before writing the result. Make a recommendation that answers the original question and say what evidence might change it.

## Worked example

For a one-person editing workflow, the choice depends on what costs more time, the first transcription or repeated structural edits. Open the original pages first. Save this example as `choice.json` in UTF-8 without a BOM in your current working directory. Use a new file and respect existing work.

```json
{
  "question": "Windows 上剪带字幕的口播视频，先试哪款剪辑工具？",
  "recommendation": "先试 Shotcut。可以从语音转文字窗口下载模型，再用短片检查字幕。首次使用请给模型下载留出时间。",
  "tradeoff": "如果常做需要拆成章节再组合的长片，优先试 Kdenlive 的嵌套时间线。这些说明无法证明哪款在你的电脑上识别中文更准。",
  "next": "用同一段获准使用的 90 秒普通话素材试剪，分别记录首次配置、校对字幕和导出的用时。",
  "comparison": [
    ["先看什么", "Shotcut", "Kdenlive"],
    ["首次字幕配置", "从语音转文字窗口下载模型", "按插件说明设置 Python 和所选引擎的模型"],
    ["何时优先试用", "先把一条短片做完", "按章节反复调整长片"]
  ],
  "sources": [
    {
      "url": "https://shotcut.org/blog/new-release-250726/",
      "match": "model downloader to the Speech to Text dialog",
      "finding": "Shotcut 25.07.26 的发行说明写明，安装包不再附带模型，语音转文字窗口增加了下载功能。"
    },
    {
      "url": "https://docs.kdenlive.org/en/getting_started/configure_kdenlive/configuration_plugins.html",
      "match": "You need to set up the models",
      "finding": "Kdenlive 的插件手册列出了 Windows 上的 Python 安装步骤以及 VOSK 和 Whisper 两种识别引擎的模型配置。"
    },
    {
      "url": "https://docs.kdenlive.org/en/getting_started/introduction.html",
      "match": "nested timelines",
      "finding": "Kdenlive 支持嵌套时间线，可以按章节组织较长的项目。"
    }
  ]
}
```

```sh
node ./one-big-skill/scripts/one-big-skill.mjs decision choice.json
```

Use the returned `file` path. Open the Markdown, confirm the question, conclusion, trade-off, evidence and next step, then run `node OBS status RUN_ID` in the same directory with the returned `run_id`.

- Write plain, single-line strings. Avoid Markdown styling inside fields. For an optional table, use `comparison` as shown, with a header and 1–4 rows of the same width, 2–4 columns, and 1–100 characters per cell. A raw multiline table in `tradeoff` triggers `INVALID_DECISION`. Invalid row shapes trigger `INVALID_COMPARISON`.
- To adapt the example, have the host write the four top-level text fields and 2–5 distinct public source records. Use 3–180 characters for `question` and 3–500 each for `recommendation`, `tradeoff` and `next`. Use an 8–120 character literal `match` per source and a short `finding`. Match ignores case and collapses whitespace in the extracted text. A Chinese question selects Chinese headings. The host supplies all reasoning and prose.
- If a particular method was applied, optionally include `"method_pin"` with the exact `pin` already staged using `prepare PIN --save` here. Its local bytes and provenance must match before source reads. The receipt records the local instructions. It cannot attest to how the host reasoned.
- Only the public URLs are sent by `decision`. Each must resolve publicly by IPv4 and return text, Markdown or HTML directly over HTTPS, without credentials, query, fragment, explicit port or redirect. The reader limits each response to 2 MiB and searches the first 32,000 extracted characters. Use a canonical original with supported characters. For inaccessible sources use an authorized host method and report its actual verification separately.
- A changed page or missing passage returns `incomplete` with the source error. Recheck the page and revise the input using actual evidence. An unsupported conclusion must be corrected even if its match is present. A source fragment check verifies text presence only.

## Recovery and evidence

`brief` retains the query, source metadata, result and receipt in `one-big-skill-runs/<run_id>/`. A verified list has results from at least two categories with no failed provider. Other outcomes can still contain useful links. A verified decision has the checked fragments and a matching Markdown file. The local SHA-256 helps detect changes against the saved receipt. It is not a signature.

- `node OBS status RUN_ID` rereads the saved file locally. It does not refetch the web. Keep results and receipts private unless disclosure is authorized.
- `node OBS resume RUN_ID` can continue interrupted source collection or retry only missing providers once when `can_resume` is true. Respect `retry_after`. Preserve the partial result. For a decision, recheck the source and start a new run.
- If an authorized app save is requested, write once to the approved destination, fetch the object independently, check its identifier, revision and content, and report the evidence. See [connections](connections.md). A local file cannot prove a remote save.
