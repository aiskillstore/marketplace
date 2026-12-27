<p align="center">
  <a href="https://clawhub.ai/qrcode-ai-com/skills/qrcode-barcode-scanner">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/qrcode-ai-com/.github/main/profile/assets/banner-skill-dark.gif?v=01559737c9cc">
      <img src="https://raw.githubusercontent.com/qrcode-ai-com/.github/main/profile/assets/banner-skill-light.gif?v=b6caaccc2d75" alt="QR Code &amp; Barcode Scanner skill: the commands that install the skill and scan a local image, and a QR code and a barcode being read" width="100%">
    </picture>
  </a>
</p>

# QR Code & Barcode Scanner skill

This skill teaches your AI agent to read QR codes and barcodes. Give it a photo,
a screenshot, a label or an invoice, and it answers with the exact text of every
code in the picture. The picture stays on your computer, and you need no account.

## Install

Pick the line for your agent and run it in your project:

```sh
# Codex, Cursor, Copilot and other agents that load skills
npx skills@1.12.2 add https://qrcode-ai-com.github.io --skill qrcode-barcode-scanner

# OpenClaw
clawhub install qrcode-barcode-scanner

# Hermes Agent
hermes skills install qrcode-ai-com/qrcode-barcode-scanner-rust/skills/qrcode-barcode-scanner
```

In the Claude app, add the skill as a ZIP file in the skills settings. The
[releases page](https://github.com/qrcode-ai-com/qrcode-barcode-scanner-rust/releases?q=skill&expanded=true)
has it: take `qrcode-barcode-scanner-skill-….zip` from the newest release that lists
one. Each release gives the SHA-256 of its files.

You need Node.js 22 or later. The first scan installs the scanner engine from npm
in your project; later scans work offline.

In OpenClaw, the [QR code guide](https://qrcode-ai.com/en-US/qr-code-scanner/integrations/openclaw)
and the [barcode guide](https://qrcode-ai.com/en-US/barcode-scanner/integrations/openclaw)
show a first scan step by step.

In Hermes Agent, the [QR code walkthrough](https://qrcode-ai.com/en-US/qr-code-scanner/integrations/hermes)
inspects a link in a screenshot, and the
[barcode walkthrough](https://qrcode-ai.com/en-US/barcode-scanner/integrations/hermes)
checks a printed product code.

## Ask for a scan

> Read the codes in label.png and give me the exact text of each one.

> Does the barcode in label.png say STOCK-4827, character for character?

> Check this QR code before I print it. Will phones read it well?

Try it on this [sample picture of a market table](https://raw.githubusercontent.com/qrcode-ai-com/qrcode-barcode-scanner-rust/main/docs/assets/scenes/market.jpg), which holds five codes:

<p align="center">
  <a href="https://github.com/qrcode-ai-com/qrcode-barcode-scanner-rust/blob/main/docs/assets/scenes/README.md"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/qrcode-ai-com/qrcode-barcode-scanner-rust/main/docs/assets/brand/five-codes-dark.jpg?v=c7f0a8f02ed0"><img src="https://raw.githubusercontent.com/qrcode-ai-com/qrcode-barcode-scanner-rust/main/docs/assets/brand/five-codes-light.jpg?v=49a6a7bb0f1f" alt="A market table seen from above and the five codes the scanner read in it: a QR code, a Data Matrix, an Aztec code, an EAN-13 and a Code 128" width="100%"></picture></a>
</p>

| Format | Text |
| --- | --- |
| `qr_code` | `https://qrcode-ai.com` |
| `data_matrix` | `CRATE-07` |
| `aztec` | `PAID 14.50` |
| `ean13` | `2400612002405` |
| `code128` | `48120612` |

It reads PNG, JPEG, WebP and GIF files. It never opens a link that it decoded.

## Run the scan yourself

The skill is a short page of instructions ([SKILL.md](SKILL.md)), a page of
[errors and limits](references/report.md) that the agent opens when a scan fails, and
one small Node.js program. You can run that program without an agent. In your
project, with the folder where the skill was installed:

```sh
npm install --prefix .qrcode-barcode-scanner-runtime --ignore-scripts --no-audit --no-fund --save-exact @qrcode-ai-com/qrcode-barcode-scanner@0.15.0
curl -fsSLO --no-clobber https://raw.githubusercontent.com/qrcode-ai-com/qrcode-barcode-scanner-rust/main/docs/assets/scenes/market.jpg
node .agents/skills/qrcode-barcode-scanner/scripts/scan.mjs --engine-root .qrcode-barcode-scanner-runtime --profile full --budget-ms 10000 -- market.jpg
```

It prints one JSON report. `detections[].symbology` is the format and
`detections[].content.text` the text of each code.

Before it loads the scanner, the program compares each file it is about to run with the
SHA-256 of the same file on npm. A project that arrives with another
`.qrcode-barcode-scanner-runtime` folder is refused, and nothing in it runs.

| Exit code | Meaning |
| --- | --- |
| `0` | At least one code was read. |
| `1` | The scan worked and found no code. |
| `2` | The scan could not run. The JSON on stderr says why. |

`--profile full` reads the most and scores the quality of a QR code. `--profile fast`
takes less time, and `--profile frame` is for camera frames and gives no score. When
`trace.budget_exhausted` is `true`, the 10 seconds of `--budget-ms 10000` ran out and a
code may be missing: `0` removes the limit. The
[report reference](https://github.com/qrcode-ai-com/qrcode-barcode-scanner-rust/blob/v0.15.0/spec/01-report.md)
describes every field.

<!-- qrcode-ai-readme-actions:v2 -->

### Ask AI

[![ChatGPT](https://raw.githubusercontent.com/qrcode-ai-com/qrcode-barcode-scanner-rust/main/docs/assets/actions/chatgpt-v2.svg)](https://chatgpt.com/?q=How%20do%20I%20give%20my%20AI%20agent%20this%20skill%2C%20and%20how%20does%20it%20read%20the%20codes%20of%20an%20image%20on%20my%20machine%3F%20This%20is%20about%20QR%20Code%20%26%20Barcode%20Scanner%20skill%2C%20open%20source%20and%20published%20by%20QR%20Code%20AI.%20Provided%20README%20context%20%28verify%20against%20the%20sources%29%3A%20This%20skill%20teaches%20your%20AI%20agent%20to%20read%20QR%20codes%20and%20barcodes.%20Give%20it%20a%20photo%2C%20a%20screenshot%2C%20a%20label%20or%20an%20invoice%2C%20and%20it%20answers%20with%20the%20exact%20text%20of%20every%20code%20in%20the%20picture.%20The%20picture%20stays%20on%20your%20computer%2C%20and%20you%20need%20no%20account.%20Read%20the%20public%20pages%20below%20first%20and%20cite%20them%3B%20if%20a%20page%20is%20unavailable%20or%20a%20fact%20cannot%20be%20checked%2C%20say%20so.%20Give%20me%20the%20shortest%20example%20that%20works%20and%20the%20output%20I%20should%20see%2C%20then%20the%20limits%20and%20the%20license.%20Do%20not%20invent%20installation%20commands%2C%20benchmark%20results%20or%20comparisons.%20Answer%20in%20my%20language.%20Public%20sources%3A%20https%3A%2F%2Fgithub.com%2Fqrcode-ai-com%2Fqrcode-barcode-scanner-rust%2Fblob%2Fmain%2Fskills%2Fqrcode-barcode-scanner%2FREADME.md%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fqr-code-scanner%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fbarcode-scanner%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fqr-code-scanner%2Fskills%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fbarcode-scanner%2Fskills%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fqr-code-generator%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fbarcode-generator)
[![Claude](https://raw.githubusercontent.com/qrcode-ai-com/qrcode-barcode-scanner-rust/main/docs/assets/actions/claude-v2.svg)](https://claude.ai/new?q=How%20do%20I%20give%20my%20AI%20agent%20this%20skill%2C%20and%20how%20does%20it%20read%20the%20codes%20of%20an%20image%20on%20my%20machine%3F%20This%20is%20about%20QR%20Code%20%26%20Barcode%20Scanner%20skill%2C%20open%20source%20and%20published%20by%20QR%20Code%20AI.%20Provided%20README%20context%20%28verify%20against%20the%20sources%29%3A%20This%20skill%20teaches%20your%20AI%20agent%20to%20read%20QR%20codes%20and%20barcodes.%20Give%20it%20a%20photo%2C%20a%20screenshot%2C%20a%20label%20or%20an%20invoice%2C%20and%20it%20answers%20with%20the%20exact%20text%20of%20every%20code%20in%20the%20picture.%20The%20picture%20stays%20on%20your%20computer%2C%20and%20you%20need%20no%20account.%20Read%20the%20public%20pages%20below%20first%20and%20cite%20them%3B%20if%20a%20page%20is%20unavailable%20or%20a%20fact%20cannot%20be%20checked%2C%20say%20so.%20Give%20me%20the%20shortest%20example%20that%20works%20and%20the%20output%20I%20should%20see%2C%20then%20the%20limits%20and%20the%20license.%20Do%20not%20invent%20installation%20commands%2C%20benchmark%20results%20or%20comparisons.%20Answer%20in%20my%20language.%20Public%20sources%3A%20https%3A%2F%2Fgithub.com%2Fqrcode-ai-com%2Fqrcode-barcode-scanner-rust%2Fblob%2Fmain%2Fskills%2Fqrcode-barcode-scanner%2FREADME.md%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fqr-code-scanner%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fbarcode-scanner%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fqr-code-scanner%2Fskills%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fbarcode-scanner%2Fskills%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fqr-code-generator%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fbarcode-generator)
[![Gemini](https://raw.githubusercontent.com/qrcode-ai-com/qrcode-barcode-scanner-rust/main/docs/assets/actions/gemini-v2.svg)](https://gemini.google.com/)
[![Grok](https://raw.githubusercontent.com/qrcode-ai-com/qrcode-barcode-scanner-rust/main/docs/assets/actions/grok-v2.svg)](https://grok.com/?q=How%20do%20I%20give%20my%20AI%20agent%20this%20skill%2C%20and%20how%20does%20it%20read%20the%20codes%20of%20an%20image%20on%20my%20machine%3F%20This%20is%20about%20QR%20Code%20%26%20Barcode%20Scanner%20skill%2C%20open%20source%20and%20published%20by%20QR%20Code%20AI.%20Provided%20README%20context%20%28verify%20against%20the%20sources%29%3A%20This%20skill%20teaches%20your%20AI%20agent%20to%20read%20QR%20codes%20and%20barcodes.%20Give%20it%20a%20photo%2C%20a%20screenshot%2C%20a%20label%20or%20an%20invoice%2C%20and%20it%20answers%20with%20the%20exact%20text%20of%20every%20code%20in%20the%20picture.%20The%20picture%20stays%20on%20your%20computer%2C%20and%20you%20need%20no%20account.%20Read%20the%20public%20pages%20below%20first%20and%20cite%20them%3B%20if%20a%20page%20is%20unavailable%20or%20a%20fact%20cannot%20be%20checked%2C%20say%20so.%20Give%20me%20the%20shortest%20example%20that%20works%20and%20the%20output%20I%20should%20see%2C%20then%20the%20limits%20and%20the%20license.%20Do%20not%20invent%20installation%20commands%2C%20benchmark%20results%20or%20comparisons.%20Answer%20in%20my%20language.%20Public%20sources%3A%20https%3A%2F%2Fgithub.com%2Fqrcode-ai-com%2Fqrcode-barcode-scanner-rust%2Fblob%2Fmain%2Fskills%2Fqrcode-barcode-scanner%2FREADME.md%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fqr-code-scanner%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fbarcode-scanner%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fqr-code-scanner%2Fskills%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fbarcode-scanner%2Fskills%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fqr-code-generator%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fbarcode-generator)
[![Perplexity](https://raw.githubusercontent.com/qrcode-ai-com/qrcode-barcode-scanner-rust/main/docs/assets/actions/perplexity-v2.svg)](https://www.perplexity.ai/?q=How%20do%20I%20give%20my%20AI%20agent%20this%20skill%2C%20and%20how%20does%20it%20read%20the%20codes%20of%20an%20image%20on%20my%20machine%3F%20This%20is%20about%20QR%20Code%20%26%20Barcode%20Scanner%20skill%2C%20open%20source%20and%20published%20by%20QR%20Code%20AI.%20Provided%20README%20context%20%28verify%20against%20the%20sources%29%3A%20This%20skill%20teaches%20your%20AI%20agent%20to%20read%20QR%20codes%20and%20barcodes.%20Give%20it%20a%20photo%2C%20a%20screenshot%2C%20a%20label%20or%20an%20invoice%2C%20and%20it%20answers%20with%20the%20exact%20text%20of%20every%20code%20in%20the%20picture.%20The%20picture%20stays%20on%20your%20computer%2C%20and%20you%20need%20no%20account.%20Read%20the%20public%20pages%20below%20first%20and%20cite%20them%3B%20if%20a%20page%20is%20unavailable%20or%20a%20fact%20cannot%20be%20checked%2C%20say%20so.%20Give%20me%20the%20shortest%20example%20that%20works%20and%20the%20output%20I%20should%20see%2C%20then%20the%20limits%20and%20the%20license.%20Do%20not%20invent%20installation%20commands%2C%20benchmark%20results%20or%20comparisons.%20Answer%20in%20my%20language.%20Public%20sources%3A%20https%3A%2F%2Fgithub.com%2Fqrcode-ai-com%2Fqrcode-barcode-scanner-rust%2Fblob%2Fmain%2Fskills%2Fqrcode-barcode-scanner%2FREADME.md%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fqr-code-scanner%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fbarcode-scanner%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fqr-code-scanner%2Fskills%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fbarcode-scanner%2Fskills%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fqr-code-generator%20https%3A%2F%2Fqrcode-ai.com%2Fen-US%2Fbarcode-generator)
[![Copilot](https://raw.githubusercontent.com/qrcode-ai-com/qrcode-barcode-scanner-rust/main/docs/assets/actions/copilot-v2.svg)](https://copilot.com/)
[![DeepSeek](https://raw.githubusercontent.com/qrcode-ai-com/qrcode-barcode-scanner-rust/main/docs/assets/actions/deepseek-v2.svg)](https://chat.deepseek.com/)
[![Meta AI](https://raw.githubusercontent.com/qrcode-ai-com/qrcode-barcode-scanner-rust/main/docs/assets/actions/meta-ai-v2.svg)](https://www.meta.ai/)
[![Qwen](https://raw.githubusercontent.com/qrcode-ai-com/qrcode-barcode-scanner-rust/main/docs/assets/actions/qwen-v2.svg)](https://qwen.ai/)

ChatGPT, Claude, Grok and Perplexity open with a question about this page. For Gemini, Copilot, DeepSeek, Meta AI and Qwen, paste the prompt below. Sign-in may be required. Check the answer against the documentation.

<details>
<summary>Copy the plain-text prompt</summary>

Use the code block's copy control, or select its complete text, then paste it into your assistant.

```text
How do I give my AI agent this skill, and how does it read the codes of an image on my machine? This is about QR Code & Barcode Scanner skill, open source and published by QR Code AI. Provided README context (verify against the sources): This skill teaches your AI agent to read QR codes and barcodes. Give it a photo, a screenshot, a label or an invoice, and it answers with the exact text of every code in the picture. The picture stays on your computer, and you need no account. Read the public pages below first and cite them; if a page is unavailable or a fact cannot be checked, say so. Give me the shortest example that works and the output I should see, then the limits and the license. Do not invent installation commands, benchmark results or comparisons. Answer in my language. Public sources: https://github.com/qrcode-ai-com/qrcode-barcode-scanner-rust/blob/main/skills/qrcode-barcode-scanner/README.md https://qrcode-ai.com/en-US/qr-code-scanner https://qrcode-ai.com/en-US/barcode-scanner https://qrcode-ai.com/en-US/qr-code-scanner/skills https://qrcode-ai.com/en-US/barcode-scanner/skills https://qrcode-ai.com/en-US/qr-code-generator https://qrcode-ai.com/en-US/barcode-generator
```

</details>

<!-- /qrcode-ai-readme-actions:v2 -->

## When something goes wrong

| What you see | What to do |
| --- | --- |
| The agent answers without scanning | Name the skill in your request: "Use the qrcode-barcode-scanner skill on market.jpg." |
| Exit code `1`, no code | Take the picture closer, sharp and straight, with the plain margin around the code. |
| `Cannot read local image (ENOENT)` | The path is wrong. It starts from the folder where the agent works. |
| The first scan cannot install the engine | The agent needs Node.js 22 or later, and the npm registry once. |

The [guide](https://qrcode-ai-com.gitbook.io/qrcode-barcode-scanner) shows what makes a
code hard to read, with pictures.

## What it reads

One scan reads QR codes and barcodes of different formats in the same picture.

<p align="center">
  <a href="https://github.com/qrcode-ai-com/qrcode-barcode-scanner-rust#supported-formats">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/qrcode-ai-com/qrcode-barcode-scanner-rust/main/docs/assets/brand/formats-dark.gif?v=5ff78a54fe52">
      <img src="https://raw.githubusercontent.com/qrcode-ai-com/qrcode-barcode-scanner-rust/main/docs/assets/brand/formats-light.gif?v=e1461b6e7066" alt="The code families the engine reads: QR codes, matrix and stacked codes such as Data Matrix, retail barcodes such as EAN-13, and other linear barcodes such as Code 128" width="100%">
    </picture>
  </a>
</p>

| Family | Formats |
| --- | --- |
| QR | QR Code, Micro QR, rectangular Micro QR (rMQR) |
| Matrix and stacked | Data Matrix, Aztec, PDF417, MaxiCode |
| Retail | EAN-13, EAN-8, UPC-A, UPC-E |
| Other linear | Code 128, Code 39, Code 93, Codabar, ITF, GS1 DataBar, GS1 DataBar Limited, GS1 DataBar Expanded, Telepen |

The engine page states the
[known limits of each format](https://github.com/qrcode-ai-com/qrcode-barcode-scanner-rust#supported-formats).
It runs on macOS (Apple silicon and Intel), Linux (x64 and ARM64 with glibc, x64
with musl) and Windows x64.

## Guides and other tools

The [skill guide for QR codes](https://qrcode-ai.com/en-US/qr-code-scanner/skills)
and the [skill guide for barcodes](https://qrcode-ai.com/en-US/barcode-scanner/skills)
show the installation step by step. To read one code without an agent, open the
online [QR code scanner](https://qrcode-ai.com/en-US/qr-code-scanner) or
[barcode scanner](https://qrcode-ai.com/en-US/barcode-scanner). On a phone, use the
[QR code scanner app](https://qrcode-ai.com/en-US/qr-code-scanner/app) or the
[barcode scanner app](https://qrcode-ai.com/en-US/barcode-scanner/app).

You can also make a test code with a value you know, then ask your agent to read
it. The [QR code generator](https://qrcode-ai.com/en-US/qr-code-generator) makes
[QR codes for links](https://qrcode-ai.com/en-US/qr-code-generator/link) and other
content, and the [barcode generator](https://qrcode-ai.com/en-US/barcode-generator)
makes [Code 128 barcodes](https://qrcode-ai.com/en-US/barcode-generator/code-128)
and other formats.

If your agent supports MCP, the
[MCP server](https://github.com/qrcode-ai-com/qrcode-barcode-scanner-rust/tree/main/integrations/mcp)
reads the same formats without a command line. The skill uses it when it is there.

## Help

If the program reports a dependency error, install the engine again with the exact
version above and check that `--engine-root` names the folder that holds
`node_modules`. For another problem,
[open an issue](https://github.com/qrcode-ai-com/qrcode-barcode-scanner-rust/issues)
with the profile, the `versions` field of the report and, if you can share it, the
picture. The [support page](https://qrcode-ai-com.github.io/support/) also lists
private ways to write to us.

## License and maintainers

Maintained by **Thibaut Mélen & Nicolas Cella** for [QR Code AI](https://qrcode-ai.com/en-US), a product of
**SuperNovae Studio**. The skill 0.2.11 is under the [MIT License](LICENSE); ClawHub
shows `MIT-0` in the header of its listings. The engine 0.15.0, installed
separately, is `MIT AND Apache-2.0 AND ISC` and ships its own license files and the GS1
`NOTICE`. Older versions keep the license they were published with.

<!-- qrscan-source-license:v1 -->

## Source license

Project-authored scanner code and documentation in this checkout are available under the [MIT License](https://github.com/qrcode-ai-com/qrcode-barcode-scanner-rust/blob/main/LICENSE). You may use, modify and redistribute this source in open-source or proprietary applications, including commercial products, while preserving the copyright and permission notice. Thibaut Mélen & Nicolas Cella develop QR Code AI at SuperNovae Studio.

Retained third-party code, dependencies, artwork and test data keep their own licenses and notices. The [licensing guide](https://github.com/qrcode-ai-com/qrcode-barcode-scanner-rust/blob/main/LICENSING.md) explains these component boundaries; the project license does not assign a license to an unrelated platform or service.

Published archives retain the license shipped with their version. A pinned engine, adapter or bundle may therefore have different terms from this working source. Read its packaged license and the [license history](https://github.com/qrcode-ai-com/qrcode-barcode-scanner-rust/blob/main/docs/guides/license-history.mdx) before reuse. The source change does not replace an archive or publish a new version.

<!-- /qrscan-source-license:v1 -->
