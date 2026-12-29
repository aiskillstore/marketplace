---
name: lundproxy-diagnose
description: "Read a LundProxy error or check a configured proxy once: exit IP, HTTPS connectivity, CONNECT 407, timeouts and TLS failures. Use for a single connection, not latency distributions or general website debugging."
---

# Find the first failing stage

If the user provides a log, start with that evidence. An explanation does not need a new request. For an explicitly requested live check, choose the smallest single probe below. It uses the configured proxy to reach ipify and can expose the exit IP. Do not send credentials, endpoints or custom destinations as tool parameters.

| Need | LundProxy MCP name and arguments | Equivalent CLI |
| --- | --- | --- |
| Exit IP only | `ip`, `{}` | `lundproxy ip --json` |
| One HTTPS check | `test`, `{}` | `lundproxy test --json` |
| Stage breakdown | `doctor`, `{"timeout":10000}` | `lundproxy doctor --timeout 10000 --json` |

Respect the user's tool choice. If MCP is not configured, the CLI is an alternative, not a second attempt. Do not route around offline mode, denied permissions or a failed check. Without an available runtime, give the command to run and ask only for a redacted result. A timeout is a whole-probe deadline in milliseconds (250–60000), not a separate allowance for each stage.

## Interpret the evidence

Read MCP `structuredContent` (or its JSON text) or CLI JSON, including when `isError` is true or the process exits nonzero. Use `error.stage`, `error.code` and optional `error.status`; report the last successful step if recorded.

- **CONFIG**: check the HTTP(S) scheme, explicit port and auth mode. A full `LUNDPROXY_PROXY_URL` overrides saved settings. Do not echo it.
- **DNS / TCP**: check resolution or reachability of the assigned gateway and port. A numeric IP skips DNS.
- **PROXY_TLS**: check the proxy protocol and gateway certificate. This stage only applies to an HTTPS proxy.
- **CONNECT 407**: the gateway rejected authentication. Stop. Check the full generated username, proxy password, order port and plan status locally, or confirm the source IP is allowed. No destination TLS handshake occurred.
- **CONNECT 200 then TLS failure**: the tunnel request succeeded but the destination handshake did not finish. Check the route and destination certificate; do not disable verification or infer an authentication failure.
- **HTTP**: check the destination status or response shape. A gateway status and a destination status describe different stages.

Return the finding, evidence and one next check. A successful ipify result describes only that request. It does not establish a concurrency limit, country, long-term reliability or reachability of another site. Avoid returning an exact IP unless requested.
