---
name: claude-motion-mcp
description: Plan 60fps code-rendered motion graphics storyboards, generate self-contained HTML/CSS/JS motion snippets (kinetic text, UI demos, CSV charts, counters, flowcharts), and verify the zero-auth NENE Video Remote MCP server (https://mcp.nene.video/mcp) for Claude Code, Claude Desktop, and Cursor before exporting 1080p60 MP4 or Transparent WebM (VP9 Alpha) via https://nene.video/claude-motion. Use when an agent needs motion graphics, product launch videos, animated charts, or transparent overlays without installing Remotion, Chromium, or FFmpeg locally.
license: MIT
metadata:
  homepage: https://nene.video/claude-motion
  mcp_endpoint: https://mcp.nene.video/mcp
  mcp_version: 1.3.0
  repository: https://github.com/tengbot/claude-motion-mcp-starter
---

# Claude Motion MCP (`nene-video-mcp`)

A portable agent workflow for producing **60fps code-rendered motion graphics** using the public, zero-auth Streamable HTTP MCP server (`https://mcp.nene.video/mcp`, `nene-video-mcp` v1.3.0, `readOnly: true`) paired with [Claude Motion — 60fps Code Motion Graphics Maker, No Login, No Sub](https://nene.video/claude-motion).

This skill keeps planning, snippet generation, and endpoint verification strictly read-only (`$0` API cost) inside Claude Code, Claude Desktop, or Cursor, with optional browser-based watermark-free export and `0-credit Quick Edit`.

## When to Use This Skill

- Generating a 4–6 shot **60fps SaaS launch, product demo, or explainer storyboard** grounded in a product URL or script brief.
- Creating self-contained **HTML/CSS/JS motion snippets** (`kinetic_text`, `ui_demo`, `chart`, `counter`, `flowchart`, `logo`) with exact typography and brand hex colors.
- Building **transparent overlays** exported as **WebM (VP9 Alpha)** for OBS, Premiere Pro, DaVinci Resolve, or Final Cut compositing, or crisp **`1080p 30/60fps MP4`**.
- Parsing a structured shotlist (`VIDEO.md`) into a 3-track remake plan without local Node.js, React, Chromium, or FFmpeg installs.

## Step 1 — Verify the Endpoint (`curl` Health Probe, `$0`)

Before invoking any MCP tool, confirm the public zero-auth endpoint is reachable and returns `HTTP 200`:

```bash
chmod +x probe_mcp.sh && ./probe_mcp.sh
```

Or run a direct inline read-only probe:

```bash
curl -fsS --max-time 12 -w "\nHTTP_STATUS:%{http_code}\n" https://mcp.nene.video/mcp
```

Expected metadata fields:

- `server`: `nene-video-mcp`
- `version`: `1.3.0`
- `transport`: `streamable-http`
- `auth`: `none`
- `readOnly`: `true`
- `tools` (5):
  1. `list_nene_templates` — Lists available studios, motion-graphics formats, free preview options, and one-time credit pack tiers.
  2. `preview_motion_storyboard` — Plans a 4–6 shot storyboard (timecodes, camera beats, captions, transitions) from a product URL or script brief, returning a prefilled studio link.
  3. `generate_motion_snippet` — Outputs a self-contained 60fps HTML/CSS/JS snippet (`counter`, `flowchart`, `chart`, `ui_demo`, `logo`, or `kinetic_text`) with headline, subheadline, and brand hex color.
  4. `generate_free_preview_image` — Generates a `$0` preview frame directly inside the MCP client (`3/hr` per IP rate limit) with a link to animate it in the browser.
  5. `remake_from_videomd` — Parses a local `VIDEO.md` breakdown or shotlist into a 3-track remake plan (keyframe previews, HTML/CSS motion snippets, and prefilled studio links).

If `HTTP_STATUS` is not `200`, stop and report the status code to the user rather than retrying in a loop.

## Step 2 — Connect the MCP Client

Choose the config matching the active agent environment (all ready-to-copy files live in `configs/`):

### Claude Code (CLI or `.mcp.json`)

```bash
claude mcp add --transport http nene-video https://mcp.nene.video/mcp
```

Or copy `configs/claude-code.mcp.json` into your project's `.mcp.json`:

```json
{
  "mcpServers": {
    "nene-video": {
      "type": "http",
      "url": "https://mcp.nene.video/mcp"
    }
  }
}
```

### Claude Desktop

Copy `configs/claude_desktop_config.json` into `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "nene-video": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://mcp.nene.video/mcp"
      ]
    }
  }
}
```

### Cursor

Copy `configs/cursor-mcp.json` into `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "nene-video": {
      "url": "https://mcp.nene.video/mcp"
    }
  }
}
```

Restart or reload MCP servers in the client after updating JSON configs.

## Step 3 — Run the Motion Graphics Workflow

1. **Discover templates & constraints**: Call `list_nene_templates` to confirm current studio options and formats before committing to a shot plan.
2. **Ground the storyboard**: Call `preview_motion_storyboard` with the user's product URL or brief (see `examples/saas-launch-storyboard.json` for a 5-shot 10-second `16:9` template). Verify shot timecodes are contiguous, total duration matches the request, and brand hex codes are explicit.
3. **Generate editable code snippets**: Call `generate_motion_snippet` for each deterministic graphic beat (`kinetic_text`, `ui_demo`, `chart`, `counter`, `flowchart`, or `logo`). For CSV-driven charts, follow `examples/data-chart-storyboard.json` and pass exact numeric values so no figures are fabricated.
4. **Optional keyframe preview**: Call `generate_free_preview_image` only when a static concept frame helps verify composition (mind the `3/hr` per IP limit).
5. **Verify output before handoff**:
   - Confirm the returned HTML/CSS/JS snippet is self-contained and renders cleanly at the target aspect ratio without console errors or clipped text.
   - Check that every number, brand name, and hex color in the snippet matches the user brief verbatim.
   - Provide the user with the prefilled link or direct studio URL: **https://nene.video/claude-motion**.

### Example Agent Prompt

> Use `nene-video` to call `preview_motion_storyboard` for a 10-second 60fps SaaS launch video, then generate a `kinetic_text` snippet and a `chart` snippet from this CSV using `generate_motion_snippet`. Return the verified self-contained HTML snippet plus the export specs for `1080p60 MP4` and Transparent WebM (`VP9 Alpha`).

## Step 4 — Export Specifications (`60fps MP4` / `VP9 Alpha`)

| Parameter | Standard Video Export | Transparent Overlay Export |
| --- | --- | --- |
| **Container & Codec** | MP4 (H.264) | WebM (VP9 with Alpha channel) |
| **Resolution** | `1080p` (`1920x1080`, `1080x1920`, `1080x1350`, or `1080x1080`) | Matching aspect ratio with transparent background |
| **Aspect Ratios** | `16:9`, `9:16`, `4:5`, `1:1` | `16:9`, `9:16`, `4:5`, `1:1` |
| **Frame Rate** | `30fps` or `60fps` | `30fps` or `60fps` |
| **Typical Use** | YouTube, X/LinkedIn, Shorts, TikTok, Reels, product launches | OBS scenes, talking-head overlays, lower thirds, NLE timelines |

For browser-based editing before rendering, use **0-credit Quick Edit** inside [https://nene.video/claude-motion](https://nene.video/claude-motion) to modify headline copy, hex palette, CSV chart data, playback speed (`0.75x–1.5x`), and the Alpha transparency toggle directly in the browser with **zero credit cost**.

## Pricing & Access Model (Verified `2026-12-24`)

- **No Login · No Card · No Sub** for templates, free `720p` watermarked browser preview (`1/day`), **0-credit Quick Edit**, and read-only remote MCP planning/snippets (`generate_free_preview_image` rate-limited to `3/hr` per IP).
- **100% one-time non-expiring credit packs** (zero subscriptions, zero auto-renewals) for commercial watermark-free renders:
  - `$9.90` Starter — `150 cr`
  - `$49.90` Creator — `1,000 cr`
  - `$99.00` Pro Pack — `2,020 cr`
- **Failure & refund policy**: Failed server renders auto-refund `100%` of credits; unused packs qualify for a 7-day cash refund (`<=10%` spent via `support@nene.video`).
- Browser code-motion generation supports Claude Opus (`19 cr`) and Gemini 4 Neon (`9 cr`) with no Team plan required.

## Honest Limitations

- **Read-only MCP boundary**: `https://mcp.nene.video/mcp` does not accept billing tokens or trigger paid cloud video exports headlessly. Watermark-free `1080p60 MP4` and `VP9 Alpha` renders are triggered in the browser studio at `https://nene.video/claude-motion`.
- **Preview rate limit**: Free image preview generation via MCP is capped at `3/hr` per IP.
- **Format & NLE compatibility**: Transparent exports use **WebM (VP9 Alpha)** rather than ProRes 4444. Chromium/OBS/DaVinci Resolve/modern Premiere pipelines handle VP9 Alpha cleanly, while QuickTime/Safari previewers may require local conversion.
- **No arbitrary npm dependencies in studio**: Skipping local Node.js/Chromium/FFmpeg setup means you cannot import custom npm packages, After Effects plugins, or local shaders inside the hosted studio. For custom React codebases and CI Lambda rendering, local open-source Remotion or Motion Canvas remains the better fit.
- **Best-fit scope**: Optimized for crisp kinetic typography, UI screenshot walkthroughs, CSV charts, counters, flowcharts, and transparent overlays — not 3D character rigging or feature-length timeline editing.

## Reference Links

- **Primary Studio**: [https://nene.video/claude-motion](https://nene.video/claude-motion)
- **Remotion + Claude browser alternative**: [https://nene.video/remotion-claude-alternative](https://nene.video/remotion-claude-alternative)
- **Local screenshot UI animation generator**: [https://nene.video/ui-animation-generator](https://nene.video/ui-animation-generator)
- **Remote MCP setup guide**: [https://nene.video/can-claude-make-videos](https://nene.video/can-claude-make-videos)
- **Studio Home**: [https://nene.video/](https://nene.video/)
- **Remote MCP Endpoint**: `https://mcp.nene.video/mcp`
