# Security Policy

## Security Architecture

`hongyan-mcp` is designed around a **local-first, zero-open-port** security model:

1. **No Public or LAN Listening Ports**
   - On macOS and Linux, the Native Messaging host binds an `AF_UNIX` domain socket created under umask `0177` (`chmod 0600`) inside a user-private `0700` directory.
   - On Windows, the host binds strictly to `127.0.0.1` (loopback only).
2. **Per-Session 256-bit Authentication Token**
   - Every browser session generates a fresh cryptographically random 256-bit hex token (`secrets.token_hex(32)`), stored in a `0600`-permission `endpoint.json` file and validated with constant-time `hmac.compare_digest`.
   - When the browser exits or the user toggles off "AI Agent Connection", the socket and `endpoint.json` are automatically deleted.
3. **Origin-Locked Chrome Native Messaging**
   - The Native Messaging manifest (`com.hongyan.agent.json`) restricts `allowed_origins` strictly to the explicitly registered 32-character Hongyan extension ID(s).
4. **No Raw Cookie Extraction or Headless Scraping**
   - This bridge never reads browser SQLite cookie databases and never spawns headless scrapers. It only relays user-authorized requests to the Hongyan browser extension running inside your real desktop browser session.
5. **Workspace-Scoped Local Evidence Queries**
   - `hongyan_evidence` enforces `workspace_only=True` over MCP and rejects symlinks or paths escaping the current workspace.
6. **Zero Third-Party Dependencies**
   - Implemented entirely with the Python 3 standard library (`host.py`, `cli.py`, `mcp_server.py`, `install.py`), eliminating supply-chain dependency risk.

## Reporting a Vulnerability

Please **do not** open public issues for security vulnerabilities. Report them privately via:

- Email: `support@zhangxun.org`
- Or GitHub Security Advisories on this repository

We aim to acknowledge reports within 48 hours and provide a remediation plan or patch as quickly as possible.
