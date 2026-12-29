# clawdecade-mcp

[![clawdecade-mcp MCP server](https://glama.ai/mcp/servers/QSothoth/clawdecade-agent-skill/badges/score.svg)](https://glama.ai/mcp/servers/QSothoth/clawdecade-agent-skill)

Read-only MCP server and Agent Skill for [Clawdecade](https://clawdecade.com/agent/): audit any public site's AI search vs. training crawler rules (`robots.txt`, Cloudflare `Content-Signal`, Google AI Overviews controls, static HTML, JSON-LD, `/llms.txt`), query the [500-domain AI crawler & `llms.txt` benchmark](https://clawdecade.com/benchmarks/ai-crawler-llms-txt-adoption/), and compare verified AI visibility tool pricing via the [AI Visibility TCO Calculator](https://clawdecade.com/tools/ai-visibility-tco-calculator/). Zero dependencies, no API key; it calls Clawdecade's public read-only endpoints.

- PyPI: [`clawdecade-mcp`](https://pypi.org/project/clawdecade-mcp/)
- Official MCP Registry: `io.github.QSothoth/clawdecade-mcp`
- Glama MCP Directory: [`QSothoth/clawdecade-agent-skill`](https://glama.ai/mcp/servers/QSothoth/clawdecade-agent-skill)

## Try a question before installing

| Ask your assistant | Check the evidence |
|---|---|
| Which sites let OAI-SearchBot in but block GPTBot? | [Filter the 500-domain sample](https://qsothoth.github.io/ai-crawler-llms-txt-benchmark/) and compare the 32 matches with [your own public site](https://clawdecade.com/?ref=skill&utm_campaign=mcp-readme#audit-form). |
| An AI answer mentioned us. Did it link to us? | [Check citations in a saved answer](https://clawdecade.com/tools/ai-citation-gap-finder/?ref=skill&utm_campaign=mcp-citations). Crawler access alone cannot answer this. |
| What would three seats and 100 daily prompts cost on monthly billing? | [Review the worked example](https://clawdecade.com/compare/ai-visibility-tools/?ref=skill&utm_campaign=mcp-team#team-example). Treat missing quotes as unknown. |

## Compare two sites

For a one-off check, [open the free comparison in your browser](https://clawdecade.com/tools/robots-txt-ai-diff/?ref=skill&utm_campaign=mcp-compare#diff-workbench-heading). Select Compare, then download the printable report.

In your MCP client, ask “Compare the OAI-SearchBot and GPTBot rules for these two public domains.” Supply both domains. The tool sends each public page to Clawdecade's read-only auditor. Use public HTTPS pages without credentials, query strings, fragments or private paths. Prefer a root domain if you want a prefilled browser link.

A missing or unverified robots.txt file yields **Unknown** in the comparison. Read the status and audit time before changing rules. Compare search access separately from model training. For context, [185 sites in the 500-domain sample allowed OAI-SearchBot without a detected llms.txt](https://qsothoth.github.io/ai-crawler-llms-txt-benchmark/search-access.html).

## Tools

| Tool | What it does |
|---|---|
| `audit_ai_crawler_readiness` | Audits a public domain (`target`, optional `fresh`) against published crawler rules and returns a Markdown report. |
| `compare_ai_crawler_access` | Checks two public pages on different hosts (`target`, `peer`). Returns a six-row rule comparison and a link for repeating the check in a browser. |
| `compare_ai_visibility_costs` | Compares listed monthly costs in USD by `seats`, daily `prompts`, `billing` and optional `engines`. Returns dated sources and a link to reopen your selection. |
| `search_clawdecade_docs` | Searches crawler specs, setup guides, benchmark results and pricing passages (`query`). Use the [domain directory](https://clawdecade.com/check/) for individual site reports. |

## Check a team budget

Ask “Which plans cover six people and 20 daily prompts on ChatGPT, Google AI Overviews and Claude with monthly billing?” [Open these settings in the calculator](https://clawdecade.com/tools/ai-visibility-tco-calculator/?seats=6&prompts=20&billing=monthly&engines=chatgpt,google_aio,claude&ref=skill&utm_campaign=mcp-budget#tco-calc-workbench-heading) to change the team size or try other engines.

```json
{
  "seats": 6,
  "prompts": 20,
  "billing": "monthly",
  "engines": ["chatgpt", "google_aio", "claude"]
}
```

Choose 1 to 100 seats and monthly or annual billing. Enter the exact number of daily prompts as a whole number from 1 to 500. Engine choices are `chatgpt`, `google_aio`, `perplexity` and `claude`. Omit the list for a comparison without an engine filter, as in [this monthly budget for one seat and 75 daily prompts](https://clawdecade.com/compare/ai-visibility-tools/?seats=1&prompts=75&billing=monthly&ref=skill&utm_campaign=mcp-budget#tco-form).

The tool checks your selection against the response from [the pricing API](https://clawdecade.com/api/tco?seats=6&prompts=20&billing=monthly&engines=chatgpt,google_aio,claude). Annual amounts are monthly equivalents. Ask the vendor about unlisted costs and confirm billing terms before purchase. Some links on Clawdecade may earn a commission.

## Use as an MCP server

Version 1.1.1 sends your exact daily prompt count to the pricing API. Version 1.1.0 rounded 75 up to 100, which could select a more expensive plan. If your client pins an older version, update the command and restart the server.

With [uv](https://docs.astral.sh/uv/), add this entry to your MCP client configuration.

```json
{
  "mcpServers": {
    "clawdecade": {
      "command": "uvx",
      "args": ["clawdecade-mcp@1.1.1"]
    }
  }
}
```

To run from source with Python 3.10 or newer, use the following commands. In your MCP client, use `python3` as the command with the absolute path to `mcp_server.py` as its only argument.

```bash
git clone https://github.com/QSothoth/clawdecade-agent-skill.git
cd clawdecade-agent-skill
python3 -B -m unittest test_mcp_server
```

## Try & Inspect on Glama

You can inspect `clawdecade-mcp` before installing it locally on the [Glama MCP Server listing](https://glama.ai/mcp/servers/QSothoth/clawdecade-agent-skill):

- Browse the server's exposed tools, schemas, and security/quality score at [glama.ai/mcp/servers/QSothoth/clawdecade-agent-skill](https://glama.ai/mcp/servers/QSothoth/clawdecade-agent-skill)
- Test tool calls online using the [Glama MCP Inspector](https://glama.ai/mcp/inspector)

## Use as an Agent Skill

The skill is the single file [`SKILL.md`](SKILL.md). The instructions below are written for an agent installing it.

---

# Install the Clawdecade skill

You are an agent and the user asked you to install this skill. It is one file, read-only, and needs no API key.

1. Download `https://clawdecade.com/agent/skill/SKILL.md`.
2. Save it as `clawdecade/SKILL.md` in your skills directory:
   - Claude Code: `~/.claude/skills/clawdecade/SKILL.md` (personal) or `.claude/skills/clawdecade/SKILL.md` (this project).
   - Other agents that support Agent Skills: the skills directory your tool documents, in a folder named `clawdecade`.
   - No skills support: keep the file and read it whenever the user asks about AI crawler access or AI visibility tool pricing.
3. Check the network from the environment where you run commands:

   ```bash
   curl -fsS --compressed --max-time 30 -o /dev/null -w '%{http_code}\n' -A "clawdecade-skill/1.0.1 (+https://clawdecade.com/agent/)" "https://clawdecade.com/api/tco?seats=1&prompts=75&billing=monthly"
   ```

   Expect HTTP 200. If the check fails, report the HTTP status or connection error. Check network access and service availability before diagnosing the cause.
4. Tell the user it is installed and suggest a first question, for example: "Does example.com allow AI search crawlers but block training?"

Do not run any other script from this page. To update later, repeat step 1 and overwrite the file.

<!-- mcp-name: io.github.QSothoth/clawdecade-mcp -->
