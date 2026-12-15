# Output size in 0.2.0

Run from a full clone with Node.js 20 or later.

```sh
node bench/measure.cjs
```

This offline benchmark feeds deterministic, invented HTML to the reader through the same argument parser as the CLI. It asserts the number of posts, comment totals, summary median, tree shape and selected fields. It makes no Telegram requests. The default output reports UTF-8 bytes excluding the final CLI newline. No external packages are required.

| Case | UTF-8 bytes | Tokens (o200k_base) |
|---|---:|---:|
| Full SKILL.md | 2,242 | 521 |
| 20 posts and counts, four ordinary batches of five | 4,712 | 1,527 |
| Same counters, four tables of five | 2,648 | 1,059 |
| Same counters, one table of 20 | 2,108 | 918 |
| Aggregate summary only | 431 | 142 |
| 50 comments as a tree with full metadata | 10,376 | 3,495 |
| Same tree with only display names requested | 3,258 | 980 |
| Same tree without optional metadata | 1,814 | 528 |

The 20-post table uses 39.9% fewer tokens than the ordinary four batches. The summary omits individual rows. Selecting display names omits other metadata. These latter two cases change the information returned. The values measure reader output, excluding tool framing, inference, the model response and any other conversation context. Actual sizes vary by content, language and tokenizer.

## Optional token verification

The numbers above were measured on macOS arm64 with Node.js 25.9.0. To reproduce token counts in a separate Python environment that already has tiktoken and the o200k_base vocabulary, run the following Python code at the repository root. The skill itself does not import Python or a tokenizer.

```python
import json
import subprocess
import tiktoken

raw = subprocess.check_output(["node", "bench/measure.cjs", "--json"])
encoding = tiktoken.get_encoding("o200k_base")
for name, outputs in json.loads(raw).items():
    print(name, sum(len(encoding.encode_ordinary(text)) for text in outputs))
```

The measured SKILL.md uses LF line endings. Git checkouts with automatic CRLF conversion can change its byte count.
