---
name: anthropic
description: "Production Anthropic Messages API integration in TypeScript covering pinned Claude model snapshots, ephemeral prompt caching, strict tool-choice structured extraction, stop_reason handling, and abort budgets."
license: MIT
metadata:
  category: "Frontier Model Providers"
  version: "2.4.0"
---

# Anthropic

Production Anthropic Messages API integration in TypeScript covering pinned Claude model snapshots, ephemeral prompt caching, strict tool-choice structured extraction, stop_reason handling, and abort budgets.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-anthropic.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/anthropic/scripts/check-anthropic.mjs --json || node "$HOME/.agents/skills/anthropic/scripts/check-anthropic.mjs" --json || node "%USERPROFILE%/.agents/skills/anthropic/scripts/check-anthropic.mjs" --json || node .claude/skills/anthropic/scripts/check-anthropic.mjs --json || node .cursor/skills/anthropic/scripts/check-anthropic.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/anthropic/scripts/check-anthropic.mjs`, `.claude/skills/anthropic/scripts/check-anthropic.mjs`, `.cursor/skills/anthropic/scripts/check-anthropic.mjs` and global `-g` installs at `~/.agents/skills/anthropic/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Integrating `@anthropic-ai/sdk` Messages API endpoints with explicit `max_tokens` and pinned Claude snapshots
- Reducing input tokens cost and latency via `cache_control: { type: 'ephemeral' }` prompt caching breakpoints
- Enforcing deterministic structured JSON outputs via strict tool definitions and forced `tool_choice`
- Handling Anthropic `stop_reason` states (`end_turn`, `tool_use`, `max_tokens`, `refusal`) and rate-limit retries cleanly

## Architecture & Implementation Rules

### 1. Pinned Model Snapshots, Prompt Caching Breakpoints & Explicit `max_tokens`
- Pin explicit dated Anthropic model identifiers (e.g., `claude-sonnet-4-5-20250929`) and configure explicit `max_tokens` caps on every `messages.create` call so upgrades never silently shift latency or schema adherence.
- Place `cache_control: { type: 'ephemeral' }` breakpoints on stable system instructions and large shared tool schemas while keeping dynamic per-request user data strictly after the cached prefix.
- Log `usage.cache_read_input_tokens`, `usage.cache_creation_input_tokens`, and `usage.output_tokens` alongside the response `_request_id` header for cost attribution and support diagnostics.

### 2. Forced Tool-Use Schema Enforcement & Exhaustive `stop_reason` Handling
- Extract typed JSON payloads by declaring a single strict tool schema (`additionalProperties: false`, explicit `required` array) with `tool_choice: { type: 'tool', name: '...' }` and validating the parsed tool input before returning.
- Switch exhaustively over `message.stop_reason` (`end_turn`, `tool_use`, `max_tokens`, `stop_sequence`, `refusal`), treating `max_tokens` truncation and `refusal` as explicit typed failure variants rather than corrupt data.
- Read `ANTHROPIC_API_KEY` exclusively on server runtimes via secrets managers or process environment variables; never instantiate `@anthropic-ai/sdk` with `dangerouslyAllowBrowser: true` in production apps.

### 3. Reference Pattern (`src/ai/anthropicMessagesClient.ts`)

```typescript
import Anthropic from '@anthropic-ai/sdk';

export interface ChangeRiskReport {
  readonly riskLevel: 'low' | 'moderate' | 'high';
  readonly impactedSubsystems: readonly string[];
  readonly requiredChecks: readonly string[];
  readonly rationale: string;
}

export interface AnthropicUsageMetrics {
  readonly requestId: string | null;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
  readonly cacheCreationTokens: number;
}

const REPORT_TOOL: Anthropic.Tool = {
  name: 'emit_change_risk_report',
  description: 'Emit a deterministic change-risk classification for a release diff summary.',
  input_schema: {
    type: 'object',
    properties: {
      riskLevel: { type: 'string', enum: ['low', 'moderate', 'high'] },
      impactedSubsystems: { type: 'array', items: { type: 'string' } },
      requiredChecks: { type: 'array', items: { type: 'string' } },
      rationale: { type: 'string' },
    },
    required: ['riskLevel', 'impactedSubsystems', 'requiredChecks', 'rationale'],
    additionalProperties: false,
  },
};

export class AnthropicReleaseAnalyzer {
  private readonly client: Anthropic;
  private readonly model: string;
  private readonly systemRubric: string;

  constructor(options: { apiKeys: string; systemRubric: string; model?: string }) {
    if (!options.apiKeys.trim()) {
      throw new Error('Anthropic API key is required');
    }
    this.client = new Anthropic({ apiKeys: options.apiKeys, maxRetries: 2, timeout: 25_000 });
    this.model = options.model ?? 'claude-sonnet-4-5-20250929';
    this.systemRubric = options.systemRubric;
  }

  async classifyDiff(
    diffSummary: string,
    timeoutMs = 20_000,
  ): Promise<{ report: ChangeRiskReport; usage: AnthropicUsageMetrics }> {
    const response = await this.client.messages.create(
      {
        model: this.model,
        max_tokens: 1024,
        temperature: 0,
        system: [
          {
            type: 'text',
            text: this.systemRubric,
            cache_control: { type: 'ephemeral' },
          },
        ],
        tools: [REPORT_TOOL],
        tool_choice: {
          type: 'tool',
          name: REPORT_TOOL.name,
          disable_parallel_tool_use: true,
        },
        messages: [
          {
            role: 'user',
            content: `<release_diff>\n${diffSummary}\n</release_diff>`,
          },
        ],
      },
      { signal: AbortSignal.timeout(timeoutMs) },
    );

    if (response.stop_reason !== 'tool_use') {
      throw new Error(`Expected tool_use completion, received stop_reason=${response.stop_reason}`);
    }

    const toolBlock = response.content.find(
      (block): block is Anthropic.ToolUseBlock =>
        block.type === 'tool_use' && block.name === REPORT_TOOL.name,
    );
    if (!toolBlock || typeof toolBlock.input !== 'object' || toolBlock.input === null) {
      throw new Error('Missing structured tool_use payload in Anthropic response');
    }

    const raw = toolBlock.input as Record<string, unknown>;
    const report: ChangeRiskReport = {
      riskLevel: raw.riskLevel as ChangeRiskReport['riskLevel'],
      impactedSubsystems: Array.isArray(raw.impactedSubsystems) ? raw.impactedSubsystems.map(String) : [],
      requiredChecks: Array.isArray(raw.requiredChecks) ? raw.requiredChecks.map(String) : [],
      rationale: String(raw.rationale ?? ''),
    };

    return {
      report,
      usage: {
        requestId: response._request_id ?? null,
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
        cacheCreationTokens: response.usage.cache_creation_input_tokens ?? 0,
      },
    };
  }
}
```

## Anthropic Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Anthropic modules, use the bundled read-only workspace inspector to inspect `package.json`, `tsconfig.json`, target `*.ts, *.js, *.mjs` files, and Anthropic architectural gates (`strictToolInputSchema`, `ephemeralPromptCacheAndForcedToolChoice`, `stopReasonAndCacheUsageTelemetry`, `noDangerouslyAllowBrowserHygiene`) before modifying files:

```console
node .agents/skills/anthropic/scripts/check-anthropic.mjs --json
```

*(If loaded from `.cursor/skills/anthropic` or `.claude/skills/anthropic`, run the corresponding `scripts/check-anthropic.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`anthropicSdkConfigReady`, `targetFilesFound`, `strictToolInputSchema`, `ephemeralPromptCacheAndForcedToolChoice`, `stopReasonAndCacheUsageTelemetry`, `noDangerouslyAllowBrowserHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `anthropicSdkConfigReady`, `targetFilesFound`, `strictToolInputSchema`, `ephemeralPromptCacheAndForcedToolChoice`, `stopReasonAndCacheUsageTelemetry`, or `noDangerouslyAllowBrowserHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Anthropic manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect `@anthropic-ai/sdk` initialization, pinned model IDs, `cache_control` breakpoints, and `stop_reason` handling before editing. Run `node .agents/skills/anthropic/scripts/check-anthropic.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/anthropic/scripts/check-anthropic.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
