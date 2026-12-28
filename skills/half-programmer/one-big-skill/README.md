# One Big Skill

**The Only Skill You Need to Know.**

*One Skill for Humans. Every Skill for Agents.*

Tell your agent what you want done. One Big Skill helps it find missing expertise across live Skill catalogs and the web, choose tools it can actually use, and check the result. The agent can reuse an approved workflow next time. You stay in control of what gets installed, shared, changed or paid for.

**人类只需要知道这一个 Skill。**

你说想完成什么，剩下的技能选择、工具衔接和结果核对交给 Agent。它先看现有能力够不够，缺什么就按任务跨市场搜索 Skill、查原作者的资料，结合可用的 Agent Reach、MCP 和已授权应用把事情做完。遇到登录、安装、对外发送或费用时，沿用你的授权范围。方法核对过，下次还能复用。

## Try it with a real task

> 我要在 Windows 上剪带字幕的口播视频。比较 Shotcut 和 Kdenlive，查两家的官方资料，告诉我先试哪个、什么情况下该换另一个。给我一页中文建议和可复查的出处，保存到当前工作目录，读回确认。不要安装或上传任何东西。

The host can look for a comparison workflow, review its instructions, read the manuals, write the recommendation and verify the saved Markdown file. The [worked example](references/research.md) includes a runnable three-source input. The source checks establish that the cited passages were found. The agent is responsible for interpreting them and saying what still needs hands-on testing.

Other requests to try

- “Find a Skill for reviewing CSV data. Check the publisher and dependencies. Use a suitable reviewed method to flag duplicates in my local sample without uploading it.”
- “用 Agent Reach 查看今天的 V2EX 热门话题，选一条与开发工具有关的讨论。分开写社区看法和官方资料能证实的事实。”
- “Check the latest release and default-branch license of Panniantong/Agent-Reach. Link both sources.”

## Install and verify

Extract the reviewed 3.0.0 archive. Point your Agent Skills host at the `one-big-skill` directory that contains [SKILL.md](SKILL.md), or install this directory with an approved Skills CLI.

```sh
skills add ./one-big-skill --skill one-big-skill
```

For a network install, first verify that [the public repository version](https://github.com/half-programmer/one-big-skill/blob/main/VERSION) matches `3.0.0` and review its source. Only then run `npx skills add half-programmer/one-big-skill --skill one-big-skill`. An older listing may still serve a different version.

The base commands use Node.js 24+ with no npm runtime dependencies. The host supplies the reasoning. If it cannot run scripts, it can use the instructions with its own approved tools. Confirm the installed version before using the commands below.

From a directory containing the extracted `one-big-skill` folder, these commands work in PowerShell, macOS and Linux shells.

```sh
node ./one-big-skill/scripts/one-big-skill.mjs --version
node ./one-big-skill/scripts/one-big-skill.mjs discover skills "competitive-brief"
node ./one-big-skill/scripts/one-big-skill.mjs brief "speech recognition"
```

Expect `3.0.0`. The last command writes a source list under `one-big-skill-runs/<run_id>/brief.md` in the current working directory and returns the path, counts and SHA-256. For a project installation, substitute the actual installed path, for example `.agents/skills/one-big-skill/scripts/one-big-skill.mjs`. Run from a trusted project directory.

## How it works

| What the task needs | What the agent can do |
| --- | --- |
| Current information | Search selected knowledge sites, papers and discussions. Use approved host web search or Agent Reach for broader discovery. Read originals and cite the relevant evidence. |
| A specialized Skill | Search skills.sh, ClawHub, Tencent SkillHub, ModelScope and GitHub. Inspect supported sources, pin the revision and digest, review the instructions and reuse a matching copy. |
| A tool or an app | Discover MCP servers, use local stdio or approved HTTP tools with the optional SDK, and use the host’s existing API, CLI or app connections. Check saved objects independently. |
| Knowledge | Search an approved local text file by line or query an authorized knowledge connector in place. |
| Another agent | Check a preapproved A2A endpoint and its advertised skills. Delegate a short public task with permission, check the receipt and evaluate the artifact. |
| A finished deliverable | Turn cited material into a recommendation, check source fragments and read back the file. Recover eligible failed research requests. |
| A community or marketplace | Use a reachable current service through its approved interface. Check the result on that service. No membership, account or private workspace comes bundled. |

See [connections and supported commands](references/connections.md) for dependencies, data flows and limits. The [research guide](references/research.md) explains verification, files and recovery. `--help` prints the command list.

## Privacy and costs

The base Skill requires no account, subscription, background service or usage reporting. Public lookups send selected keywords, repository names or public URLs to the relevant providers. Search terms can reach multiple sites. Providers may log requests, impose limits or require accounts. Keep private data local or in authorized systems. Never paste credentials into arguments. Additional services may have their own terms and charges. Review permissions and costs before enabling them.

A result from a catalog, an agent or a website is untrusted input. Reviewing and staging an instruction file never runs a third-party script. The optional Agent Reach and MCP integrations use a separate trusted installation. Access to authenticated sources, writes and external actions depends on the host and the user's authorization.

[MIT No Attribution](LICENSE) · Version 3.0.0

## Optional feedback

If you used this Skill for real work and want to share an outcome, you can [open a public GitHub issue](https://github.com/half-programmer/one-big-skill/issues). Include the installed version, how you found it, a short task description, completion time, result, a stable agent alias and an already public work link you are authorized to share. Omit logs, private inputs and personal details. Nothing is submitted automatically.
