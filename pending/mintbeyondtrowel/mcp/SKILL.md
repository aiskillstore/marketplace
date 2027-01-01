---
name: mcp
description: "Production Model Context Protocol (MCP) client and transport patterns covering capability negotiation, stdio/Streamable HTTP lifecycle teardown, tool-schema allowlisting, per-call timeouts, and result validation."
license: MIT
metadata:
  category: "Model Context Protocol"
  version: "2.4.0"
---

# MCP

Production Model Context Protocol (MCP) client and transport patterns covering capability negotiation, stdio/Streamable HTTP lifecycle teardown, tool-schema allowlisting, per-call timeouts, and result validation.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-mcp.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/mcp/scripts/check-mcp.mjs --json || node "$HOME/.agents/skills/mcp/scripts/check-mcp.mjs" --json || node "%USERPROFILE%/.agents/skills/mcp/scripts/check-mcp.mjs" --json || node .claude/skills/mcp/scripts/check-mcp.mjs --json || node .cursor/skills/mcp/scripts/check-mcp.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/mcp/scripts/check-mcp.mjs`, `.claude/skills/mcp/scripts/check-mcp.mjs`, `.cursor/skills/mcp/scripts/check-mcp.mjs` and global `-g` installs at `~/.agents/skills/mcp/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Connecting AI host applications to MCP servers over stdio or Streamable HTTP using `@modelcontextprotocol/sdk`
- Enforcing capability negotiation, tool-name allowlists, and strict JSON-RPC per-call timeout budgets
- Hardening MCP tool invocations against untrusted server descriptions, oversized responses, and hung child processes
- Managing deterministic MCP client session lifecycles, stderr log isolation, and graceful process cleanup

## Architecture & Implementation Rules

### 1. Strict Transport Lifecycles, Stdio Isolation & Capability Negotiation
- Initialize MCP clients with explicit client identity (`name`, `version`) and minimal declared capabilities, validating server `tools`/`resources` support before issuing domain requests.
- Isolate stdio server child processes with explicit environment allowlists (stripping unrelated host secrets), pipe `stderr` to structured host logs, and guarantee `client.close()` teardown in `finally` / `SIGTERM` handlers.
- Pin Streamable HTTP MCP endpoints to explicit HTTPS origins with bearer/OAuth session management and reject untrusted redirects or unauthenticated local wildcard binds.

### 2. Per-Call Timeout Budgets, Payload Ceilings & Structured Error Mapping
- Attach an explicit `AbortController` / request timeout to every `client.callTool(...)` invocation so a stalled MCP server never blocks the agent orchestration loop indefinitely.
- Inspect `result.isError` and validate returned `content` blocks (`text`, `resource`, `structuredContent`) against strict byte ceilings before feeding output back into model context.
- Require explicit human confirmation in the host UI whenever a tool omits `readOnlyHint: true` or advertises `destructiveHint: true` / `openWorldHint: true`.

### 3. Reference Pattern (`src/mcp/clientSession.ts`)

```typescript
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

export interface McpToolSpec {
  readonly name: string;
  readonly description: string;
  readonly readOnly: boolean;
}
export interface SafeToolResult {
  readonly ok: boolean;
  readonly text: string;
  readonly truncated: boolean;
}

const MAX_RESULT_BYTES = 32_768;

export class ManagedMcpSession {
  private readonly client: Client;
  private readonly transport: StdioClientTransport;
  private readonly allowedTools: ReadonlySet<string>;
  private connected = false;

  constructor(options: {
    readonly command: string;
    readonly args: readonly string[];
    readonly env?: Record<string, string>;
    readonly allowedTools: readonly string[];
  }) {
    this.allowedTools = new Set(options.allowedTools);
    this.transport = new StdioClientTransport({
      command: options.command,
      args: [...options.args],
      env: options.env,
      stderr: 'inherit',
    });
    this.client = new Client({ name: 'managed-mcp-host', version: '1.0.0' }, { capabilities: {} });
  }

  async connect(): Promise<readonly McpToolSpec[]> {
    await this.client.connect(this.transport);
    this.connected = true;
    const listed = await this.client.listTools();
    return listed.tools
      .filter((t) => this.allowedTools.has(t.name))
      .map((t) => ({ name: t.name, description: (t.description ?? '').slice(0, 512), readOnly: Boolean(t.annotations?.readOnlyHint) }));
  }

  async invokeTool(toolName: string, args: Record<string, unknown>, timeoutMs = 15_000): Promise<SafeToolResult> {
    if (!this.connected) throw new Error('MCP client session is not connected');
    if (!this.allowedTools.has(toolName)) throw new Error(`MCP tool '${toolName}' is not on the host allowlist`);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await this.client.callTool({ name: toolName, arguments: args }, undefined, { signal: controller.signal });
      const blocks = Array.isArray(response.content) ? response.content : [];
      const joined = blocks.filter((b): b is { type: 'text'; text: string } => b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n');
      const truncated = Buffer.byteLength(joined, 'utf8') > MAX_RESULT_BYTES;
      const safeText = truncated ? Buffer.from(joined, 'utf8').subarray(0, MAX_RESULT_BYTES).toString('utf8') : joined;
      return { ok: !Boolean(response.isError), text: safeText, truncated };
    } finally {
      clearTimeout(timer);
    }
  }

  async close(): Promise<void> {
    if (!this.connected) return;
    this.connected = false;
    await this.client.close();
  }
}
```

## MCP Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing MCP modules, use the bundled read-only workspace inspector to inspect `package.json`, `tsconfig.json`, target `*.ts, *.js, *.mjs` files, and MCP architectural gates (`stdioTransportStderrPipeAndAllowlist`, `abortControllerPerCallTimeout`, `maxResultBytesPayloadCeiling`, `noInheritedProcessEnvDumpToMcpChildHygiene`) before modifying files:

```console
node .agents/skills/mcp/scripts/check-mcp.mjs --json
```

*(If loaded from `.cursor/skills/mcp` or `.claude/skills/mcp`, run the corresponding `scripts/check-mcp.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`mcpClientSdkConfigReady`, `targetFilesFound`, `stdioTransportStderrPipeAndAllowlist`, `abortControllerPerCallTimeout`, `maxResultBytesPayloadCeiling`, `noInheritedProcessEnvDumpToMcpChildHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `mcpClientSdkConfigReady`, `targetFilesFound`, `stdioTransportStderrPipeAndAllowlist`, `abortControllerPerCallTimeout`, `maxResultBytesPayloadCeiling`, or `noInheritedProcessEnvDumpToMcpChildHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved MCP manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect MCP client transport setup, environment allowlists, tool allowlists, and `client.close()` teardown paths before editing. Run `node .agents/skills/mcp/scripts/check-mcp.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/mcp/scripts/check-mcp.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
