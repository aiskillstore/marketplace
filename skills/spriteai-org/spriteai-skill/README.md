# SpriteAI.io skill for coding agents

A skill that teaches Claude Code and other coding agents to make 2D game art with [SpriteAI.io](https://spriteai.io) — characters, animated sprite sheets, true pixel art, synced sound effects, icons, tilesets and UI kits — and import it into Godot, Unity, Phaser, GameMaker or RPG Maker.

The [hosted MCP server](https://spriteai.io/agents) provides 33 tools on every plan, including Free. Start by asking for a quote for a four-direction walk cycle. You can also [download a CC0 sample](https://spriteai.io/free-sprite-sheets) to check your import settings before generating your own art.

## Install

```bash
npx skills add spriteai-org/spriteai-skill
```

The [skills.sh](https://skills.sh/docs) installer supports Claude Code, Codex, Cursor, Windsurf and Antigravity.

For a manual Claude Code installation, clone the repository into your personal skills directory.

```bash
git clone https://github.com/spriteai-org/spriteai-skill ~/.claude/skills/spriteai-skill
```

If you already installed the skill as `~/.claude/skills/spriteai`, rename that folder to `spriteai-skill` when updating to avoid loading two copies.

## Connect the MCP server

If SpriteAI.io is already connected, keep your existing setup. Otherwise, register the server yourself and sign in through your client’s OAuth flow. The skill leaves your settings unchanged.

For Claude Code, run this once from your project directory. It saves the connection for you in this project.

```bash
claude mcp add --transport http --scope local spriteai https://spriteai.io/api/mcp
```

If you prefer one connection across all your projects, use `--scope user` in place of `--scope local`. See the [connection guide](https://spriteai.io/agents) for other clients.

## What it does

- Checks options and prices first, reuses existing characters and quotes jobs before spending credits.
- Exports PNG sheets, TexturePacker atlas JSON and native Aseprite JSON with animation tags in `meta.frameTags`. Uses your engine’s preset and writes the import code.
- Defaults to quotes. Generation requires your approval or an explicit budget for the task. Each generation request carries a `max_credits` limit. The skill cannot approve a purchase or change your plan.

## Plans and usage rights

Free workspaces start with 15 welcome credits in total, including 5 available before sign-in. Daily check-ins earn up to 20 more per week, valid for seven days each. Ask the agent to check your balance before starting a batch.

Any non-expiring credit pack from $5 unlocks Pro quality, 12-frame illustrations, 16-frame pixel animation and Batch permanently. It also removes the 10-second Free wait. Workspaces are private by default on every plan, and commercial use is permanently royalty-free with no attribution required. Read the [terms](https://spriteai.io/terms) and [pricing](https://spriteai.io/pricing).

## Check the live connection

Run `node scripts/check.mjs --public` from this folder with Node 20 or later to verify OAuth discovery and the live tool directory, even if credentials are configured.

For optional authenticated diagnostics, run `node scripts/check.mjs` yourself. If your local secret manager supplies a read-only key to the process as `SPRITEAI_KEY`, it also checks MCP initialization, published schemas and free quotes over both transports. Without a key it runs the public checks. Neither mode submits a generation. Keep the key out of prompts, commands and project files.

Use the [live tool directory](https://spriteai.io/api/v1/tools) to check arguments and [options](https://spriteai.io/api/v1/options) for current prices. Read [workflow details](references/workflows.md) for original images, direction approvals, item sheets, and exports.

## Links

- MCP & Agents guide: https://spriteai.io/agents
- REST API: https://spriteai.io/developers
- Engine import guides: https://spriteai.io/docs/engines

## License

MIT — see LICENSE.
