---
name: lundproxy-setup
description: "Set up the LundProxy CLI or local MCP server, print client configuration for VS Code or mcpServers clients, or explain missing tools and credential precedence. Use for installation and configuration, not for probing a connection."
---

# Connect LundProxy to an agent

Work with the runtime the user chose. Installing this skill does not install a CLI, start a server or grant access to a proxy.

## Choose a local setup

- **CLI only:** check `lundproxy --version`. If missing, offer `npm install -g @lundproxy/cli` (Node.js 18.20+). A no-traffic check is `lundproxy gateways --json`.
- **MCP:** check `lundproxy-mcp --version`. If missing, offer `npm install -g @lundproxy/mcp` (Node.js 20+). This is a local stdio server. Running the bare command waits for protocol messages; it is not an interactive login.
- Use an existing installation when possible. For a request for instructions, show commands without installing packages or editing settings. If changes are requested, preserve unrelated entries; check before replacing an existing LundProxy configuration.

## Print the client entry

For a first offline check, run **one** helper in the environment where the client will launch the server:

```sh
lundproxy-mcp --config --offline
```

For VS Code, use `lundproxy-mcp --config --vscode --offline` instead. Both print JSON without writing it. Use the generated absolute paths. Merge only the `lundproxy` entry into `mcpServers` or VS Code's `servers`; do not overwrite the whole file. After a reload, check the tools advertised by the LundProxy server. Expect `cost` and `gateways` in offline mode. If the client is unavailable, say the snippet is prepared, not connected.

## When the user wants live checks

Keep secrets out of chat, arguments, diagnostics and checked-in files. Configure them in the **server process** through a local secret manager. A desktop app may not inherit a terminal's environment.

- A complete `LUNDPROXY_PROXY_URL` takes precedence over saved settings, even if invalid. It must include the HTTP(S) scheme and port. Encode special characters in each credential once. Check presence, never print the value.
- Alternatively, `lundproxy init` stores the server and auth mode locally. Use an HTTP(S) gateway with an explicit port and **no credentials**. For password auth, supply `LUNDPROXY_USERNAME` and `LUNDPROXY_PASSWORD` separately, preserving routing tokens. For allowlisting, the source IP must be authorized on that plan. No MCP tool runs `init`.
- Use HTTPS to the gateway where supported; HTTP does not protect credentials on the first hop. These tools do not take SOCKS URLs.
- Only switch out of `--offline` when requested. Regenerate the same helper without that flag and restart the client. Look for `ip`, `test`, `doctor` and `benchmark` alongside the two offline tools. Discovery alone uses no proxy traffic; a live call does.
