# claude-motion-mcp-starter

Ready-to-use MIT starter kit for connecting **Claude Desktop**, **Claude Code**, **Cursor**, and any Streamable HTTP MCP client to the public zero-auth `nene-video-mcp` server (`https://mcp.nene.video/mcp`), paired with [Claude Motion — 60fps Code Motion Graphics Maker, No Login, No Sub](https://nene.video/claude-motion).

[![NENE Video MCP connector](https://glama.ai/mcp/connectors/io.github.tengbot/nene-video-mcp/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.tengbot/nene-video-mcp)

## What's Inside

- `configs/claude_desktop_config.json` — Claude Desktop config via `mcp-remote`
- `configs/claude-code.mcp.json` — Claude Code HTTP transport `.mcp.json`
- `configs/cursor-mcp.json` — Cursor `.cursor/mcp.json`
- `probe_mcp.sh` — Read-only `curl` health check for `https://mcp.nene.video/mcp` (`$0` API cost)
- `examples/saas-launch-storyboard.json` — Structured 5-shot 60fps SaaS launch storyboard template
- `examples/data-chart-storyboard.json` — CSV-driven chart animation storyboard template
- `LICENSE` — MIT License

## Quick Start (30 Seconds)

1. Verify the public zero-auth endpoint responds `HTTP 200` (read-only, `$0`):

   ```bash
   chmod +x probe_mcp.sh && ./probe_mcp.sh
   ```

2. Add the MCP server to your client:

   - **Claude Code CLI**:
     ```bash
     claude mcp add --transport http nene-video https://mcp.nene.video/mcp
     ```
   - **Claude Desktop** (`~/Library/Application Support/Claude/claude_desktop_config.json` on macOS): copy `configs/claude_desktop_config.json`.
   - **Cursor** (`.cursor/mcp.json`): copy `configs/cursor-mcp.json`.

3. Test prompt inside Claude or Cursor:

   > Use `nene-video` to call `preview_motion_storyboard` for a 10-second 60fps SaaS launch video, then generate a `kinetic_text` snippet with `generate_motion_snippet` and export it at `4K / 1080p60 MP4` or **Transparent WebM (VP9 Alpha)** (with **Remix Free `0 cr`** local edits).

## Live Browser Templates & Video Demos (`2026-12-24`)

Three live one-click 2D Canvas templates on [nene.video/claude-motion](https://nene.video/claude-motion) (0-credit local Quick Edit, no install):

- **Skyline Depth Type** (`skyline-depth-type`) — bold kinetic title layered behind a skyline
- **Glass Cover Flow** (`liquid-glass-coverflow`) — 3D liquid-glass launch film showcase
- **Split Blinds Reveal** (`split-blinds-reveal`) — 3-panel spring-damped frame reveal

Recorded demos (no After Effects, no local Remotion/FFmpeg setup):

- [66s Browser Tutorial — Claude Motion Alternative (2027)](https://youtu.be/2TXo1-xfD34)
- [28s 60fps Showcase — Skyline Type, Glass Cover Flow & Split Blinds (#Shorts)](https://youtube.com/shorts/gvU98QZMje4)

## Verified Entry Points

- [Claude Motion — 60fps Code Motion Graphics Maker, No Login, No Sub](https://nene.video/claude-motion) — Browser 60fps code-motion studio with **4K / 1080p MP4**, **VP9 Alpha WebM (`up to 30fps`)**, and **Remix Free (`0 cr`)** — no Team plan required.
- [Remotion + Claude online browser alternative](https://nene.video/remotion-claude-alternative) — Skip Node repos, Chromium installs, and FFmpeg flags.
- [UI animation generator for app screenshots](https://nene.video/ui-animation-generator) — Animate up to 4 local PNG/JPG/WebP screenshots without uploading them.
- [Can Claude make videos? Remote MCP setup guide](https://nene.video/can-claude-make-videos) — Full setup guide and copy-ready snippets.
- Canonical Pricing (100% One-Time Packs): [nene.video/pricing](https://nene.video/pricing)
- Machine-Readable Agent Docs: [llms.txt](https://nene.video/llms.txt) · [agents.md](https://nene.video/agents.md) · [skill.md](https://nene.video/skill.md) · [llms-full.txt](https://nene.video/llms-full.txt)
- Studio Home: https://nene.video/
- Remote MCP Endpoint: https://mcp.nene.video/mcp (`nene-video-mcp` v1.3.0, `auth: "none"`, `readOnly: true`, 5 tools)

## Engineering Comparison: NENE Video Claude Motion vs. Remotion vs. Motion Canvas

| Dimension | NENE Video Claude Motion | Remotion | Motion Canvas |
| --- | --- | --- | --- |
| **Runtime Setup** | Zero local install (browser) | Node.js + React + Chromium + FFmpeg | Node.js + TypeScript + Vite + FFmpeg |
| **Auth / Free Tier** | No login / no card for templates, 0-cr Quick Edit, and MCP keyframe previews (`3/hr` IP) | MIT OSS (paid company license applies at scale) | MIT OSS |
| **Output Formats** | `4K & 1080p 30/60fps MP4` (`16:9`/`9:16`/`4:5`/`1:1`) + **Transparent WebM (VP9 Alpha, up to `30fps`)** | MP4 / WebM / ProRes via CLI/Lambda | MP4 / PNG sequence via UI |
| **Edit Iteration** | `0 credits` local Quick Edit & **Remix Free (`0 cr`)** (copy, hex, CSV, speed `0.75x–1.5x`, Alpha toggle) | Edit TSX + re-render | Edit TS + re-render |
| **MCP Endpoint** | Built-in public `https://mcp.nene.video/mcp` (5 read-only tools) | Bring your own wrapper | None built-in |
| **Paid Rendering** | 100% one-time non-expiring credit packs (`$9.90` / 150 cr, `$49.90` / 1,000 cr, `$99.00` / 2,020 cr) — zero subscriptions, zero auto-renewals | Self-hosted compute or Lambda | Local CPU/GPU |
| **Failure / Recovery** | 100% auto-refund on failed runs; Stripe email restore on `/account` | Git + local retry | Git + local retry |

## Live Pricing Note (Verified `2026-12-24` against [nene.video/pricing](https://nene.video/pricing))

- Free browser preview (`1/day` watermarked `720p` draft), unlimited 0-credit local Quick Edit, and free MCP keyframe preview (`3/hr` per IP) require **no login, no card, and no subscription**.
- Commercial watermark-free credit packs are **100% one-time buyouts** and **never expire** (`$9.90` Starter `150 cr`, `$49.90` Creator `1,000 cr`, `$99.00` Pro Pack `2,020 cr`). **Zero subscriptions, zero auto-renewals.**
- Failed server runs auto-refund `100%` of credits; unused packs support a 7-day cash refund (`<=10%` spent via `support@nene.video`).

## License

MIT — see [LICENSE](LICENSE).

Listed on [Open Source Alternative](https://opensourcealternative.dev/)
