# Design Details skill + MCP

Design and build website pages that look finished, not generated. The **skill** gives your AI a designer's process. The **MCP** lets it search and study sections from real, award-level websites in the [Design Details](https://designdetails.io) library before it builds.

Use the skill on its own, or with the MCP for the strongest results.

## Use them together

1. Connect the MCP (below) and add the skill to your AI.
2. Give it your brief and name an art direction, for example: "Use the Design Details skill and MCP. Use Modern SaaS. Build a complete desktop homepage for this brief."
3. The skill makes your AI search the MCP for references, look at the real screenshots, keep the strongest, and borrow their layouts, never a site's look. Then it builds, checks and reviews the page.

Without the MCP, the skill still works from its built-in references. Without the skill, the MCP still answers any search; ask in plain words and name Design Details, for example: "Use Design Details to find three hero sections where the headline wraps around a photo, then build mine."

More: [designdetails.io/mcp](https://designdetails.io/mcp)

## Same brief, three builds

One brief: a shop for Good Heat, a small hot sauce maker. On its own, the AI drew cartoon bottles on a sunburst. Told to be creative, it set a drawn bottle on chillies. With the skill and the MCP, it started from real shop sites and set all three bottles on a laid table.

<table>
<tr><th>AI on its own</th><th>Told to be creative</th><th>Design Details skill + MCP</th></tr>
<tr><td valign="top" align="center"><a href="examples/good-heat/ai-alone.jpg"><img src="examples/good-heat/ai-alone.jpg" width="280" alt="Good Heat shop page built by an AI on its own"></a></td><td valign="top" align="center"><a href="examples/good-heat/ai-creative.jpg"><img src="examples/good-heat/ai-creative.jpg" width="280" alt="Good Heat shop page built by an AI told to be creative"></a></td><td valign="top" align="center"><a href="examples/good-heat/skill-mcp.jpg"><img src="examples/good-heat/skill-mcp.jpg" width="280" alt="Good Heat shop page built with the Design Details skill and MCP"></a></td></tr>
</table>

Click a page to see it full size. [Start from the same brief as a board](https://designdetails.io/board?template=shop): the Online shop template opens ready to edit.

## The skill

A step-by-step design process for AI agents: brief, references, directions, a plan for every section, build, then checks and designer review rounds.

- **Claude Code and agents that read skills:** clone this repository into your skills folder:

  ```
  git clone https://github.com/designdetails-io/design-details-skill ~/.claude/skills/design-details
  ```

  Or copy this folder there by hand.
- **ChatGPT or any other chat AI:** give it `SKILL.md` and the files in `references/`, then your brief.

Seven built-in art directions: Modern SaaS, Editorial, Swiss, Warm craft, Raw, Playful and Atmospheric. Pick one from the [art direction menu](references/flavours.md) or name it in your brief. For a software homepage, ask for **Modern SaaS**, for example: "Use Modern SaaS. Build a complete desktop homepage for this brief." See [Modern SaaS](references/CD-modern-saas.md).

## The MCP

Connection address:

```
https://designdetails.io/api/mcp
```

The MCP needs a free key. Sign in at [designdetails.io/account](https://designdetails.io/account), make a key, and
copy it once; the account page also gives the exact line for each app. Below, `YOUR_KEY` stands for it.

- **Claude (claude.ai and the desktop app):** Settings → Connectors → Add custom connector, then paste
  `https://designdetails.io/api/mcp?key=YOUR_KEY`.
- **ChatGPT:** add a custom connector with the same address, `https://designdetails.io/api/mcp?key=YOUR_KEY`.
- **Claude Code:** `claude mcp add --transport http design-details https://designdetails.io/api/mcp --header "Authorization: Bearer YOUR_KEY"`
- **Cursor and other MCP clients:** add a remote (HTTP) MCP server with the address above and the header
  `Authorization: Bearer YOUR_KEY`.
- **Clients without MCP:** use the web form with the key, for example
  `https://designdetails.io/api/mcp?key=YOUR_KEY&tool=search_sections&args={"query":"headline split around a photo"}`

### Tools

- `search_sections`: search the library by composition or by the job a section must do.
- `get_section_preview`: the real screenshot of a section.
- `get_section`, `get_section_design_md`, `get_section_build_blueprint`: notes and a layout study for one section.
- `create_page_recipe`: ranked candidates for job sections such as pricing, booking or team.
- `list_websites`, `get_website_design`, `list_section_taxonomy`: browse sites and section types.
- `list_boards`, `get_board`: your own project boards, from the account the key belongs to.
- `list_saved`, `save`: your saved designs. `save` adds a website or a section to your account, or removes it.

### Fair use

Free to use, with limits per account, shared by all your keys: 100 tool calls a week and 50 an hour (about two full sites). The week resets on Monday at midnight UTC.

## License

MIT. See [LICENSE](LICENSE).

## Files

- `SKILL.md`: the process
- `references/`: art directions, build rules, review rounds, sample screens and how to use the MCP
- `examples/forma/`: the same HR software brief (Forma) built in each art direction, one page per direction
- `scripts/check-page.mjs`: a page checker that runs in a real browser (`npm i -D playwright && npx playwright install chromium`, then `node scripts/check-page.mjs page.html`)
- `scripts/look-log.mjs`: records each page's look so the next one does not repeat it
