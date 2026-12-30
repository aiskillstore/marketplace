---
name: human-approval-gate
description: "Enforce explicit human authorization before any social media publishing operation."
license: MIT
---

# Human Approval Gate

## Do the work

- No valid approval record means no publishing. The record names approval id, account, platform, exact media and caption versions, hashtags, scheduled time with timezone and visibility.

- Draft creation is not approval. Editing caption or media, or changing platform, account or time, invalidates the previous approval and needs a new one.

- After a failed publish, check whether the platform accepted it before any retry, record the platform response and return the live link or the exact failure reason.

## Shared social media standards

- Publishing needs explicit user approval of the exact final version, account, platform, caption, hashtags, time and visibility. Content approval and publishing approval are separate, any material change invalidates approval, and silence is never approval.

- Never invent algorithm factors, statistics, testimonials, prices, offers or results. Every time-sensitive claim carries its source and verification date, and every recommendation is labelled as evidence-based or as a hypothesis to test.

- Never buy followers or fake engagement, never scrape or access accounts without authorization, and use only official APIs and granted permissions. Never store passwords or access tokens in skill files.

- Write in Modern Standard Arabic or Iraqi dialect as the job requires, adapted to the Iraqi and wider Arab market without mixing dialects carelessly.

- Keep a log of posts, versions, approvals, results and changes, and mark unavailable metrics as unavailable instead of estimating them.

- Check the licence of every tool, template and asset before commercial use. Postiz is AGPL-3.0, Mixpost Lite is MIT with paid editions separate, and n8n uses the Sustainable Use License and is not OSI open source, each re-verified at the source before adoption.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
