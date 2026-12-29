---
name: rstream-private-mcp
description: Connect a coding agent to a private MCP server over Streamable HTTP using rstream tunnels. Choose between a loopback adapter for an existing service and a Python transport with no listening port in either application.
---

# Private MCP access over Streamable HTTP

A private MCP connection gives an agent access to an application’s tools
without a public endpoint or a shell on the service host. With rstream
tunnels, both sides connect outbound to the Engine. The application
remains responsible for authenticating callers and authorizing each tool call.

Start with the process that sends the HTTP requests. A chat window on
a laptop may use a client running in a container, a remote workspace
or a hosted service.

- If the client accepts a local URL and the server already listens on
  HTTP, run an adapter alongside the client.
- If neither application can open a listening port, integrate the
  transport at both ends. The Python example below requires access to
  the server’s ASGI application and the client’s HTTP transport.
- If a hosted client accepts only public HTTPS URLs, check whether it
  offers a private connector. Without one, neither approach fits. Keep
  the service private.

For tools that manage tunnels or operate remote machines, see the
[rstream MCP server](https://rstream.io/docs/integrations/agent-native).
Connecting to an application’s tools requires no such management access.

## Connect to an existing HTTP listener

Use a [private byte stream](https://rstream.io/docs/tunnels/private-tunnels)
on the same Pro or Enterprise project or self-hosted Community Edition
Engine. The forwarder needs permission to create the tunnel. The adapter
needs permission to open a stream to it. Keep the operator’s credentials
out of the agent’s environment and home directory.

The tunnel carries the entire listener. If the same port serves
administrative routes, separate them before granting access.

For a service at `http://127.0.0.1:18220/mcp`, choose an unused tunnel
name and start the forwarder on the service host.

```sh
rstream forward 127.0.0.1:18220 --bytestream --no-publish --name lab-mcp
```

On the client side, bind the adapter to an available loopback port.

```sh
rstream nc -L 127.0.0.1:18221 -R rstrm://lab-mcp
```

Point the MCP client at `http://127.0.0.1:18221/mcp`. Preserve the path,
authentication and origin checks. In a container, check the connection
from the client’s network namespace. Inside an isolated container,
`127.0.0.1` refers to the container itself. Other processes sharing
the adapter’s network namespace can also reach the listener.

The [two-host example](https://gist.github.com/uartnet/10feab54f8a76380a886adaabb027b0a)
includes a server and client. Stop the adapter to close the local port.
Stop the forwarder to withdraw the private endpoint. The original
service keeps listening on its own host.

### Select a service or a single registration

A new connection by name can reach a replacement that registers as
`lab-mcp`. Restrict who may register that name.

To reach only the current registration, have the operator look up its
`id` with `rstream tunnel list -o json`. In the adapter command, replace
`-R rstrm://lab-mcp` with `-R rstrm://<tunnel-id>`, substituting that ID.
The MCP client still calls `http://127.0.0.1:18221/mcp`. If the service
registers again with a different ID, the adapter can no longer reach it
until the operator selects the new ID.

On a managed project, match the [credential restrictions](https://rstream.io/docs/security/fine-grained-tokens)
to the intended scope. Choosing an address alone imposes no restriction
on what the credential can reach.

## Run both Python applications without a listening port

Both applications connect outbound through the Python SDK. Here the
client process needs its own permission to dial the service. If the agent
must have no access to the tunnel credential, keep that credential in
a separate adapter and use the first approach when a local port is allowed.

The server runs the ASGI application returned by
`MCPServer.streamable_http_app()`. Enter its lifespan, create a private
tunnel with `publish=False` and pass the application and tunnel to
`rstream.asgi.serve`. Keep the control channel open while serving.
The [FastAPI example](https://github.com/rstreamlabs/rstream-examples/tree/main/python-fastapi-rstream-tunnel)
uses the same ASGI integration.

The client supplies its own HTTP transport to
[`streamable_http_client`](https://py.sdk.modelcontextprotocol.io/client/transports/).
In the [Python MCP example](https://gist.github.com/uartnet/4fde2bf9bf260d157280dc7432dc80bd#use-the-same-connection-model-for-mcp),
the transport opens a stream with `await client.dial(name)` for each
request. The URL provides the HTTP authority and path. The transport
checks the authority and dials a fixed service by name.

Install the pinned dependencies from the example. The SDK package is
`rstreamlabs-rstream` and the Python import is `rstream`. MCP 2.4.1
uses `httpx2.AsyncClient`. Run `python instruments.py serve` on the
service host and `python instruments.py read` in the agent’s environment.

The custom transport is example code. It can surface HTTPCore errors
directly. The example covers short, stateless JSON exchanges. Check
long-lived event streams and session recovery separately if required.

## Verify the tool call

Initialize a session from the client’s environment, inspect the tool
inventory and call a permitted read. Both examples return a simulated
temperature. An unknown tool exercises dispatch. It tells you nothing
about who may call a registered tool.

To check permissions in an isolated fixture, call the same harmless
read with two identities that have different grants. Both may see the
same inventory. If the client reports a generic execution error, check
the server’s decision for that call before attributing it to a policy.
Repeat the permitted call to check that the service is still available.
