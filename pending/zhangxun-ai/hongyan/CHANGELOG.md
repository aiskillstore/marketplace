# Changelog

All notable changes to `hongyan-mcp` are documented in this file.

## [2026.12.26.13] - 2026-12-27

### English

- Compare recent posts, pinned posts and high-engagement posts on the same profile. Use the original sample for follow-ups across tabs. Missing dates and uncertain rankings are marked.
- Configure 22 desktop and command-line clients, including DeepSeek Harness and TRAE China, at the user level. Doubao Work uses a manual local STDIO connector. Check the connection from another project. Use extension `26.12.26.2` and restart your MCP client after updating.
- Research YouTube and TikTok alongside Xiaohongshu, Douyin and Bilibili. Use `latest` and `timeRange` for recent samples. Preserve video IDs, Bilibili parts, TikTok creator paths and YouTube vocabulary timestamps.
- Read study notes and vocabulary. Save an idea with the new twelfth tool, `hongyan_save_topic`, then use the returned `briefId` to verify it in the local inbox.
- The matching five-platform extension checks mixed-platform costs together. Review a changed or expired quote again. If the payment status is uncertain, check the original task and billing record before retrying.
- The PyPI installer now includes the bundled skill and README. Existing command names and module entry points still work.
- Update the extension and local bridge together, restart your MCP client and grant YouTube and TikTok access in the sidebar on first use. Older extensions keep their existing capabilities.

### 简体中文

- 区分最近发布、主页置顶和高互动作品。切换标签页后可在原样本中继续比较，缺失日期和不确定的排名会单独提示。
- 支持 DeepSeek Harness、TRAE 中国版等 22 款客户端的用户级配置，豆包工作电脑版可手动添加本机 STDIO 连接器。换个项目也能检查连接。请搭配扩展 `26.12.26.2`，升级后重启 MCP 客户端。
- 在小红书、抖音和哔哩哔哩之外，新增 YouTube 和 TikTok。可按最新发布和时间范围采样，保留视频编号、B 站分集、TikTok 原作者路径和 YouTube 生词时间点。
- 支持查阅精读笔记和生词本。新增第 12 个工具 `hongyan_save_topic`，存入本地灵感暂存箱后凭 `briefId` 回查。
- 配套五平台扩展会合并核对同批转录费用。报价变更或失效后须重新核价，结算不明时先查原任务和账单。
- 修复通过 PyPI 安装时缺少技能和说明文件的问题。原有命令和模块入口继续可用。
- 请同步更新扩展和本地助手，再重启 MCP 客户端。首次使用 YouTube 和 TikTok 时需在侧栏授权。旧扩展仍按原有范围提供服务。

## [2026.12.22.13] - 2026-12-22

### Added
- **Three-Platform Core `SKILL.md` Overhaul**: Streamlined bundled `SKILL.md` for Xiaohongshu, Douyin, and Bilibili with explicit MCP-first routing, single-command CLI reference parity (`preflight --goal`, `search --sort/--mode`, `evidence` pagination/filters, `task resume/status`), prompt-injection guardrails, and creator-ready output templates.
- **Multi-Hop Custom `SKILL.md` Self-Update Protection**: `host.py` now archives every replaced managed `SKILL.md` snapshot under `previous/<sha256>/SKILL.md` so clients jumping across multiple versions preserve user customizations safely while still auto-updating unmodified official templates.

### Fixed
- **MCP `SERVER_INSTRUCTIONS`, Prompts & Schema Hardening**: Clarified `hongyan_evidence` field descriptions (`page` for image/OCR pages vs `offset`/`limit` for rows/comments/transcripts; `atMs` for single-timestamp lookup), unbound comment mining (`transcript=false`) from transcript extraction (`comments=0`) to avoid unintended ASR charges, and aligned `CLOUD_ASR_CONFIRM_REQUIRED` / `BILLING_CHANGED` / `BUDGET_CHANGED` / `QUOTE_EXPIRED` / `ASR_RESULT_UNCERTAIN` recovery rules.
- **Cross-Platform Diagnostics & Env Isolation**: Fixed empty `XDG_CONFIG_HOME` / `APPDATA` / `LOCALAPPDATA` handling, Windows launcher path detection (`AppData/Local/Hongyan/bin/hongyan.cmd`), explicit `home` directory isolation in `helper_diagnostics()`, and legacy `~/.workbuddy/.mcp.json` detection.

## [2026.12.22.10] - 2026-12-22

### Added
- **MCP 2025-11-25 Full Capabilities & Context Efficiency**: Added `initialize.instructions`, `prompts/list` & `prompts/get` (4 workflow templates), `resources/list` / `resources/read` / `resources/templates/list`, real-time `notifications/progress` heartbeats (preventing 60s client idle timeouts), non-blocking concurrent control messages (`ping` / `notifications/cancelled` while long tasks run), and inline `digestPreview` for small batches (~31.5% lower tool schema + instruction context footprint).
- **Ordered Cancellation & Transport Isolation (`asyncCancel` / `orderedCancel`)**: Per-host isolated maildrop directories, pre-registered cancel tracking, and immediate end-to-end cancellation across Unix Socket, Windows TCP, and filesystem fallback transports (including EOF, Ctrl+C, and request timeout).

### Fixed
- **Windows UTF-8 Stdio & Diagnostics Safety**: Forced UTF-8 stdio pipes across `mcp_server.py`, `cli.py`, and `host.py` so Chinese text and emoji never break under Windows CP936 / CP1252 locales.
- **Strict Local Evidence & Security Boundaries**: Hardened `read_run_evidence` and `list_recent_runs` against symlinks, hardlinks, Windows junctions/reparse points, TOCTOU directory swaps, oversized files, and read-only working directory fallbacks; preserved strict `exact` / `approximate` / `lowerBound` / `unknown` metric precision rules.
- **Accurate Tool Annotations & Light Defaults**: Aligned `readOnlyHint` honestly with local receipt persistence, defaulted search sampling to lightweight single-pool (`limit=8`), and improved Chromium Native Messaging registration diagnostics.

## [2026.12.21.2] - 2026-12-21

### Fixed
- **WorkBuddy MCP Config Path**: Write and diagnose `~/.workbuddy/mcp.json` (the active WorkBuddy MCP config file) instead of `~/.workbuddy/.mcp.json`, while keeping legacy `.mcp.json` synchronized if already present.

## [2026.12.21.1] - 2026-12-21

### Fixed
- **Xiaohongshu (RedNote) 404 / `300031` Link Reliability**: Support `public_share_session` and `public_share_verified` official `webshare` URLs (`sourceMarkdown` + full `xsec_token` parameters) across search, current page, author overview, and enrich results; automatically provide clickable `fallbackMarkdown` (title search + author profile) when no live share exists and strip bare `/explore/<id>` leaks from `candidates`, `openPlatformTabs`, and persisted `library.json`.
- **MCP Tool Descriptions & Guidance**: Embed anti-404 link rules directly into MCP tool schemas and `sourceGuidance` so MCP-only clients (WorkBuddy, Cursor, Claude, Codex) always preserve verifiable links.

### Added
- **Silent Signed Auto-Update (`selfUpdate`)**: Built-in zero-dependency RSA-3072 (RSASSA-PKCS1-v1_5 + SHA-256) verification and atomic multi-file updater in `host.py`, allowing the Hongyan browser extension to silently update installed helpers when idle while preserving customized user `SKILL.md` files and MCP configs.
- **Outdated Helper Upgrade Hint**: `hongyan_status` surfaces `upgradeHint` whenever the connected extension bundles a newer helper version.
- **Expanded Client Installer (`install.py`)**: Auto-detect and configure MCP for Antigravity, Cursor, Windsurf, Trae, and Claude Desktop alongside Claude Code, Codex, and WorkBuddy.

## [2026.12.6.2] - 2026-12-07

### Added
- Standalone open-source release of `hongyan-mcp` (MIT License) with zero third-party Python dependencies.
- Full MCP tool `annotations` (`title`, `readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) across all 11 tools for MCP `2025-11-25` / `2025-06-18` / `2025-03-26` / `2024-11-05`.
- Standardized MCP registry manifests: `server.json` (Official MCP Registry), `glama.json` (Glama), `smithery.yaml` (Smithery), and `pyproject.toml`.
- Standalone cross-platform `unittest` suite and GitHub Actions CI matrix (Python 3.10–3.13 on Ubuntu & macOS).
- Bilingual documentation (`README.md`, `README.zh-CN.md`) and ready-to-use prompt cookbook (`examples/prompts.md`).
- `allowApproximateBounds` support in `hongyan_evidence` for conservative upper-bound filtering on approximate platform follower counts (e.g., Xiaohongshu `2.2万`).
- `hongyan_preflight` zero-request capability boundary check to prevent hallucinated product-sales rankings.
