# Contributing to `hongyan-mcp`

Thank you for your interest in improving `hongyan-mcp`!

## Scope

This repository maintains the **open-source local MCP server, CLI, Native Messaging host, installer, and Agent skill (`SKILL.md`)** for the Hongyan desktop browser extension.

- Zero third-party Python dependencies (Python 3.10+ standard library only).
- Cross-platform support across macOS, Linux, and Windows.

## Local Development & Verification

```bash
# Run the full unit and integration test suite
python3 -m unittest discover -s tests -v

# Dry-run the installer in an isolated directory
python3 install.py --extension-id aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa --browser chrome --clients claude,codex --with-mcp --home /tmp/hy-test-home --dry-run

# Smoke-test MCP JSON-RPC stdio handshake
printf '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25"}}\n{"jsonrpc":"2.0","id":2,"method":"tools/list"}\n' | python3 mcp_server.py
```

## Pull Request Guidelines

1. Keep the runtime 100% free of third-party Python dependencies.
2. Preserve protocol compatibility with `PROTOCOL_VERSION = 1` and MCP `2024-11-05` through `2025-11-25`.
3. Add or update tests in `tests/test_mcp_and_bridge.py` for any behavioral changes.
4. Keep tool annotations (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) accurate for all MCP tools.
