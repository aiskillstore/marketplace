---
name: claude-agent-kit
description: "Production Claude agent engineering kit implementing bounded `tool_use`/`tool_result` execution loops, ephemeral prompt caching, strict tool allowlists, and token/iteration circuit breakers."
license: MIT
metadata:
  category: "AI Agents & Tool Use"
  version: "2.4.0"
---

# Claude Agent Kit

Production Claude agent engineering kit implementing bounded `tool_use`/`tool_result` execution loops, ephemeral prompt caching, strict tool allowlists, and tokens/iteration circuit breakers.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-claude-agent-kit.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/claude-agent-kit/scripts/check-claude-agent-kit.mjs --json || node "$HOME/.agents/skills/claude-agent-kit/scripts/check-claude-agent-kit.mjs" --json || node "%USERPROFILE%/.agents/skills/claude-agent-kit/scripts/check-claude-agent-kit.mjs" --json || node .claude/skills/claude-agent-kit/scripts/check-claude-agent-kit.mjs --json || node .cursor/skills/claude-agent-kit/scripts/check-claude-agent-kit.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/claude-agent-kit/scripts/check-claude-agent-kit.mjs`, `.claude/skills/claude-agent-kit/scripts/check-claude-agent-kit.mjs`, `.cursor/skills/claude-agent-kit/scripts/check-claude-agent-kit.mjs` and global `-g` installs at `~/.agents/skills/claude-agent-kit/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Implementing autonomous multi-turn Claude agent loops with typed `tool_use` dispatch and `tool_result` correlation
- Reducing input tokens latency and cost using `cache_control: { type: 'ephemeral' }` on system prompts and tool schemas
- Enforcing hard `maxTurns`, cumulative tokens budgets, and per-tool timeouts to stop runaway agent loops
- Gating destructive tool calls behind explicit allowlists and structured error returns (`is_error: true`)

## Architecture & Implementation Rules

### 1. Bounded Tool-Use Loop, Strict Allowlists & Correlated Results
- Cap every agent invocation with explicit `maxTurns`, cumulative `maxTotalTokens`, and an `AbortSignal` deadline so malformed tool loops fail closed instead of burning unbounded API credits.
- Resolve every `tool_use` block exclusively through a frozen tool registry map, returning `{ type: 'tool_result', tool_use_id, is_error: true, content }` for unknown names or schema rejections instead of throwing mid-turn.
- Return every `tool_result` block in the immediately following `user` message matching the exact `tool_use.id` order expected by the Anthropic Messages API contract.

### 2. Prompt Cache Anchoring, Structured Errors & Observability
- Mark static system instructions and the final entry of the tool definition array with `cache_control: { type: 'ephemeral' }` to maximize cache-read hit rates across multi-step tool turns.
- Pin explicit dated Anthropic model identifiers and `max_tokens` per workload profile rather than relying on moving aliases in production.
- Record per-turn `input_tokens`, `output_tokens`, `cache_read_input_tokens`, `stop_reason`, and tool latency for deterministic cost attribution and regression alerts.

### 3. Reference Pattern (`src/agents/claudeToolLoop.ts`)

```typescript
import Anthropic from "@anthropic-ai/sdk";

export interface AgentTool {
  readonly definition: Anthropic.Tool;
  readonly execute: (input: Record<string, unknown>, signal: AbortSignal) => Promise<string>;
}

export interface AgentRunOptions {
  readonly client: Anthropic;
  readonly model: string;
  readonly systemPrompt: string;
  readonly userGoal: string;
  readonly tools: ReadonlyMap<string, AgentTool>;
  readonly maxTurns: number;
  readonly maxTotalTokens: number;
  readonly signal: AbortSignal;
}

const MAX_TOOL_OUTPUT_CHARS = 12_000;

export async function runClaudeAgentLoop(opts: AgentRunOptions) {
  const toolDefs = Array.from(opts.tools.values(), (t) => t.definition);
  const cachedTools = toolDefs.map((def, idx) =>
    idx === toolDefs.length - 1 ? { ...def, cache_control: { type: "ephemeral" as const } } : def,
  );
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: opts.userGoal }];
  let totalTokens = 0;

  for (let turn = 1; turn <= opts.maxTurns; turn += 1) {
    if (opts.signal.aborted) throw new Error("Agent loop aborted by caller signal");
    const response = await opts.client.messages.create(
      {
        model: opts.model, max_tokens: 2048, tools: cachedTools, messages,
        system: [{ type: "text", text: opts.systemPrompt, cache_control: { type: "ephemeral" } }],
      },
      { signal: opts.signal },
    );
    totalTokens += response.usage.input_tokens + response.usage.output_tokens;
    if (totalTokens > opts.maxTotalTokens) throw new Error(`tokens budget exceeded: ${totalTokens}`);
    messages.push({ role: "assistant", content: response.content });

    const calls = response.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (response.stop_reason !== "tool_use" || calls.length === 0) {
      const finalText = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text).join("\n");
      return { finalText, turnsUsed: turn, totalTokens };
    }
    const results: Anthropic.ToolResultBlockParam[] = await Promise.all(
      calls.map(async (call) => {
        const handler = opts.tools.get(call.name);
        if (!handler) return { type: "tool_result", tool_use_id: call.id, is_error: true, content: `Unknown tool: ${call.name}` };
        try {
          const out = await handler.execute((call.input ?? {}) as Record<string, unknown>, opts.signal);
          return { type: "tool_result", tool_use_id: call.id, content: out.slice(0, MAX_TOOL_OUTPUT_CHARS) };
        } catch (err) {
          return { type: "tool_result", tool_use_id: call.id, is_error: true, content: err instanceof Error ? err.message : "Tool execution failed" };
        }
      }),
    );
    messages.push({ role: "user", content: results });
  }
  throw new Error(`Exceeded maxTurns (${opts.maxTurns}) without terminal response`);
}
```

## Claude Agent Kit Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Claude Agent Kit modules, use the bundled read-only workspace inspector to inspect `package.json`, `tsconfig.json`, target `*.ts, *.js, *.mjs` files, and Claude Agent Kit architectural gates (`ephemeralCacheControlOnToolsAndSystem`, `boundedTurnsTotalTokensAndAbortSignal`, `readonlyMapToolRegistryAndBoundedToolResult`, `noUnboundedWhileTrueClaudeToolLoopHygiene`) before modifying files:

```console
node .agents/skills/claude-agent-kit/scripts/check-claude-agent-kit.mjs --json
```

*(If loaded from `.cursor/skills/claude-agent-kit` or `.claude/skills/claude-agent-kit`, run the corresponding `scripts/check-claude-agent-kit.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`claudeAgentKitSdkReady`, `targetFilesFound`, `ephemeralCacheControlOnToolsAndSystem`, `boundedTurnsTotalTokensAndAbortSignal`, `readonlyMapToolRegistryAndBoundedToolResult`, `noUnboundedWhileTrueClaudeToolLoopHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `claudeAgentKitSdkReady`, `targetFilesFound`, `ephemeralCacheControlOnToolsAndSystem`, `boundedTurnsTotalTokensAndAbortSignal`, `readonlyMapToolRegistryAndBoundedToolResult`, or `noUnboundedWhileTrueClaudeToolLoopHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Claude Agent Kit manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect tool schemas, `maxTurns`/`maxTotalTokens` circuit breakers, and `cache_control` breakpoint placement before wiring Claude agent workflows. Run `node .agents/skills/claude-agent-kit/scripts/check-claude-agent-kit.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/claude-agent-kit/scripts/check-claude-agent-kit.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
