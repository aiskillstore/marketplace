# Manifest and evidence reference | 清单与证据说明

The checker reads a directory or a ZIP; it does not unpack, execute, rewrite, download, upload or scan other folders. A private report may contain relative names and hashes: review it before external sharing.

## Manifest schema v1

UTF-8 JSON, max 1 MiB; no duplicate object keys. Unknown fields are rejected. A manifest must specify 1–2000 unique required file paths.

```json
{
  "schema_version": 1,
  "allow_extra_files": false,
  "forbid_duplicate_content": false,
  "required": [
    {"path": "notes.txt", "min_bytes": 1, "format": "utf8"},
    {"path": "results.json", "format": "json"}
  ]
}
```

- `path`: exact case-sensitive POSIX relative filename using '/' (directory path relative to selected root; ZIP member path, not ZIP container name). No absolute paths, empty components, dot/dot-dot, backslashes, control characters, common Windows reserved device names (including COM/LPT superscript digits and console device names) or invalid characters. Case-fold/NFC collisions and file-vs-directory conflicts are rejected.
- Optional `bytes` exact size and `min_bytes` lower bound are nonnegative integer values. Do not obtain expected values from the very candidate being validated.
- Optional `sha256` is a 64-digit hexadecimal expected digest from a trusted source supplied independently. The report can contain a real digest even if no expected digest was provided; distinguish inventory from comparison.
- Optional `format` is one of `any`, `utf8`, `json`, `pdf-header`, `png-header`, `jpeg-header`, `wav-header`, `mp4-header`, `zip-header`. UTF-8 is checked over the streamed content; JSON gets a UTF-8 JSON parse up to 1 MiB. Header checks are deliberately limited signature rules and may reject otherwise valid uncommon variants; they never prove that a file can be decoded or rendered. `any` makes no format claim. No automatic extension inference.
- `allow_extra_files`: defaults false. Any observed file beyond the required file list fails; explicitly allow extras where the contract permits them. Directories are not treated as extra files. `forbid_duplicate_content`: defaults false; identical SHA-256 groups are reported as information unless forbidden. Empty files are informational unless a size requirement excludes them.
- A manifest without exact hashes, byte counts or domain tests does not verify those properties. For requirements that allow alternatives or optional files, record them in the skill's human-readable acceptance table; the script schema intentionally remains small.

## Safety bounds

Defaults: 2,000 scanned directory entries or ZIP entries, maximum 128 MiB streamed per file, 512 MiB total, ZIP container ≤256 MiB, per-member declared compression ratio ≤200:1. A bound produces REVIEW and prevents overall mechanical PASS. ZIP members are streamed, never extracted. Unix special-file modes and Windows reparse attribute markers are rejected; this is not an exhaustive validator for every archive metadata encoding or filesystem. An encrypted or unsupported entry is REVIEW; confirmed corruption caught by ZIP, CRC, DEFLATE or LZMA integrity errors, or BZIP2 invalid-stream errors is FAIL. Other I/O, optional codec availability and ambiguous decoder errors are REVIEW. Nested ZIPs are ordinary opaque members; their internals are not checked. Files that change size, identity or modification timestamp while read are not accepted as stable evidence.

Run only with static files you are authorized to read. This is a defensive verifier for ordinary handoffs, not a hardened sandbox for adversarial concurrent changes or arbitrary archive formats. Keep resource limits low for untrusted archives. Use dedicated specialist tools for full decoders and document/application validation.

Optional CLI bounds: `--max-entries` (1..10000), `--max-file-mib` (1..1024), `--max-total-mib` (1..4096), `--max-container-mib` (1..1024), `--max-ratio` (1..1000). Raise a bound only if there is a justified task need and available resources. No password option.

## Results and exit codes

- 0: PASS, requested mechanical checks verified against manifest.
- 1: FAIL, confirmed mechanical mismatch or unsafe structure.
- 2: NEEDS_REVIEW, no confirmed failure but an incomplete check or no expected manifest.
- 3: INPUT_ERROR, invalid manifest or input. CLI argument parser errors may also use 2, without a JSON result.

JSON `requirement_checks` includes expected and observed values for every required path; `files` lists fully read relative paths, sizes and SHA-256. `issues` gives exact codes, paths (except unsafe names deliberately omitted) and details. `duplicates` lists identical-content groups. `files_not_fully_read` counts known recorded entries without full hashes; skipped unsafe or unenumerated entries are instead evidenced by issues and must not be inferred to be absent. Counts do not override failure or unresolved evidence.

A successful SHA-256 check does not establish creator rights, content quality, non-maliciousness, or that the artifact still matches after being modified. Use the appropriate format-specific tools on a separate copy.

## 中文速查

清单需由原始需求或可信独立资料得到，路径为根目录／ZIP内精确相对文件名。必需文件可指定精确字节数、最小字节数、预先给定的 SHA-256、有限格式检查。默认不允许多余文件；重复和空文件会提示，但只有明确违反约定才失败。ZIP不解压、不检查嵌套压缩包，安全限额、加密及未知完整性都会形成待复核证据。无清单时只能做盘点，不能宣布验收通过。输出JSON只包含相对路径和证据，不含原文件正文；对外发送前仍需复查敏感信息。
