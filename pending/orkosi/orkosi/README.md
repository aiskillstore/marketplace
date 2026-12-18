# Orkosi skill for Claude

An [Agent Skill](https://agentskills.io) that teaches Claude how to work with [Orkosi](https://orkosi.com), the platform that plans, builds, tests, deploys and hosts a product from plain-language tasks.

What is in it:

- `SKILL.md` tells Claude when to use Orkosi, the workflow (plan, create the product, create tasks, follow, approve or answer, fetch the report), every tool of the Orkosi MCP server, and the rules for anything that publishes or spends.
- `scripts/orkosi.sh` is a small curl client for the Orkosi REST API, for when the MCP connector is not available.

The skill is the knowledge; the tools come from the Orkosi MCP server at `https://orkosi.com/api/v1/public/mcp`. Install both.

## Install the skill (Claude Code)

A skill lives in a folder named after it. Clone this repository as `orkosi` into your skills folder:

```bash
git clone https://github.com/Orkosi/orkosi-skill ~/.claude/skills/orkosi
```

Use `.claude/skills/orkosi` inside a project to share it with that project only. If you downloaded the files from [orkosi.com/build-with/claude](https://orkosi.com/build-with/claude) instead, copy them into the same place:

```bash
mkdir -p ~/.claude/skills/orkosi
cp -r SKILL.md scripts ~/.claude/skills/orkosi/
```

Claude Code picks the skill up in the next session and loads it when Orkosi comes up.

## Connect Claude to Orkosi

### Claude Code

```bash
claude mcp add --transport http orkosi https://orkosi.com/api/v1/public/mcp
```

Then type `/mcp`, pick **orkosi** and sign in: the browser opens the Orkosi sign-in, and you choose **Approve**. For scripts and CI, use an API key instead of the sign-in:

```bash
claude mcp add --transport http orkosi https://orkosi.com/api/v1/public/mcp \
  --header "Authorization: Bearer $ORKOSI_API_KEY"
```

The [Orkosi plugin for Claude Code](https://github.com/Orkosi/orkosi-claude-plugin) adds the Orkosi connector of Claude's directory and a short skill in one install, if you prefer a plugin: inside Claude Code, `/plugin marketplace add Orkosi/orkosi-claude-plugin`, then `/plugin install orkosi@orkosi`.

### claude.ai, Claude desktop and Claude mobile

1. Open **Settings > Connectors > Add custom connector**.
2. Paste `https://orkosi.com/api/v1/public/mcp` and choose **Add**.
3. Choose **Connect**, sign in to Orkosi and choose **Approve**.
4. In a chat, make sure Orkosi is switched on in the tools menu.

Can't add it? A custom connector is added on claude.ai in a browser or in the Claude desktop app (the phone app only uses connectors added there) and needs a paid Claude plan (Pro, Max, Team or Enterprise). On a free plan use ChatGPT, Gemini or the assistant in your Orkosi hub.

## What Claude can then do

Ask in plain words:

- "List my Orkosi products."
- "Create a task on my notes app to add a contact page."
- "What is my newest task doing?"
- "Approve the task that is waiting, then give me its report."
- "How many credits do I have left?"

Claude can create and follow products and tasks, answer or approve what a task waits on, read reports, costs and credits, and run the free tools. A connection approved with workspace access can also read deployments, logs, analytics, social posts, ads and e-mail. Anything that publishes, spends or deletes is proposed first: Claude shows you exactly what would happen and acts only after you say yes. Creating a product or a task is real, and tasks spend credits when they run.

Sign-in, API keys, billing and team members stay in the Orkosi app.

## Without the connector: the REST script

`scripts/orkosi.sh` needs `bash` and `curl`. It reads `ORKOSI_API_KEY` (create a key in the Orkosi app under **Integrations, API**) and `ORKOSI_BASE_URL` (default `https://orkosi.com`):

```bash
export ORKOSI_API_KEY=ak_...
bash scripts/orkosi.sh me
bash scripts/orkosi.sh create-product "Notes app" "A note-taking app for freelancers"
bash scripts/orkosi.sh create-task <product id or slug> "Add a contact page" "A contact page with a form that emails the owner"
bash scripts/orkosi.sh task <task id>
bash scripts/orkosi.sh report <task id>
```

`bash scripts/orkosi.sh help` lists every command. Keep the key out of chats: set it in the connector or in the environment, and revoke it under **Integrations, API** if it was ever pasted.

## Links

- All assistants and packages: https://orkosi.com/build-with
- Documentation: https://orkosi.com/docs/ai-agents and https://orkosi.com/docs/public-api
- Support: https://orkosi.com/support

## License

MIT. See [LICENSE](LICENSE).
