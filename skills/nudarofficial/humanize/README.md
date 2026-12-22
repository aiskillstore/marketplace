# humanize

An Agent Skill that rewrites robotic, AI-generated text into natural human writing without changing the facts. It follows the open Agent Skills format, so the same folder is meant to work in Claude Code, the Claude apps, OpenAI Codex, GitHub Copilot, Gemini CLI, OpenCode, Grok Build (formerly Cursor) and other agents that read SKILL.md files. Only Claude Code has been run with a live model; for the others, installing and loading were checked (see docs/COMPATIBILITY.md in the repository).

What it does:

- Rewrite: paste a draft and get it back in plain, specific language with every fact, number and name kept.
- Write: give the facts and get new text that avoids AI writing patterns from the start.
- Review: ask whether a draft sounds AI-generated and get the exact phrases, the pattern each one matches and how strong the signal is.

Files:

- SKILL.md: the workflow, output format and rules.
- references/patterns-es.md: Spanish stock phrases and punctuation norms (editorial list).
- references/patterns-zh.md: Simplified Chinese "AI味" patterns and Chinese punctuation norms (editorial list with sources).
- references/patterns.md: the full pattern catalog, adapted from Wikipedia's Signs of AI writing guide (read 6 December 2026).
- examples/examples.md: finished rewrites and reviews, in English, Spanish and Chinese.
- scripts/check_patterns.py: an optional checker that flags AI writing patterns in a draft. Python 3, no dependencies, no network access. Run: python3 scripts/check_patterns.py draft.txt

Languages: English gets the full Wikipedia-based catalog. Spanish and Simplified Chinese get their own pattern lists and checker rules. The checker marks everyday phrases for review instead of flagging them, and marks a single AI-vocabulary word for review too; three or more different ones in a text count as a cluster, which is a hit to fix. Other languages get the language-independent rules (keeping facts, cutting inflated claims, removing chatbot leftovers and formatting habits).

Source code, tests and issues: https://github.com/nudarofficial/humanize
Also listed on Agensi: https://www.agensi.io/skills/humanize-ai-text-humanizer-built-on-wikipedia-s-ai-signs

Copyright © 2026 nudarofficial. Skill text and references are licensed CC BY-SA 4.0 (adapted from Wikipedia, CC BY-SA 4.0); the script is MIT. See the LICENSE file in this folder.
