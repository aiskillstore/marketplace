---
name: lundproxy-gateways
description: "Find the correct LundProxy gateway, regional entry point or port for an existing product. Explain the difference between the gateway region, exit country and session settings. No network probe or account change is needed."
---

# Select an entry point

Use the LundProxy MCP tool `gateways` with `{"product":"premium"}`, or the equivalent CLI:

```sh
lundproxy gateways --product premium --json
```

Substitute the matching product ID. If unclear, list all five with `gateways` and `{}` or `lundproxy gateways --json`. This reads the bundled catalog without a network request. Do not query both interfaces or call `ip` just to look up a host. If neither is available, direct the user to the console's generated connection rather than inventing an endpoint.

## Read the result

- **Rotating Proxies** (`rotating`) and **Premium Residential** (`premium`): use the matching `products[].hosts` entry: `us`, `as` (Asia), or `eu`. Keep the port generated for that product. They use different host families.
- **Unmetered Residential Ports** (`unmetered`): keep the returned host or IP and the assigned consecutive ports. Assign only ports in that range.
- **Unlimited Residential** (`unlimited`): use the exact hostname and dedicated port on the Mbps order. No regional substitution.
- **High-Bandwidth** (`bandwidth`): the regional list applies only to thread plans. A custom project uses its assigned URL. If the subtype is unknown, explain both branches before choosing one.

Give the host when it is known, where to obtain the port, and what the user must keep unchanged. Never guess a default port, reuse a sample port or treat an absent `hosts` field as a failure.

A gateway is the **entry** to the network. A request for a German exit is not a request for an EU gateway. Set exit country and, when supported, the sticky session in the console. Keep the full generated username unchanged. Reuse a session for related requests; separate independent sessions using the console's credentials. A session can expire. Do not promise an exit IP, synthesize username tokens or ask for passwords.
