---
name: vercel
description: "Production Vercel deployment architecture covering `@vercel/functions` background `waitUntil` tasks, explicit `Vercel-CDN-Cache-Control` policies, regional function timeouts, and signed webhook handlers."
license: MIT
metadata:
  category: "Frontend Hosting & Platforms"
  version: "2.4.0"
---

# Vercel

Production Vercel deployment architecture covering `@vercel/functions` background `waitUntil` tasks, explicit `Vercel-CDN-Cache-Control` policies, regional function timeouts, and signed webhook handlers.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-vercel.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/vercel/scripts/check-vercel.mjs --json || node "$HOME/.agents/skills/vercel/scripts/check-vercel.mjs" --json || node "%USERPROFILE%/.agents/skills/vercel/scripts/check-vercel.mjs" --json || node .claude/skills/vercel/scripts/check-vercel.mjs --json || node .cursor/skills/vercel/scripts/check-vercel.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/vercel/scripts/check-vercel.mjs`, `.claude/skills/vercel/scripts/check-vercel.mjs`, `.cursor/skills/vercel/scripts/check-vercel.mjs` and global `-g` installs at `~/.agents/skills/vercel/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Configuring Vercel Functions with `maxDuration`, preferred deployment regions, and non-blocking `waitUntil` telemetry
- Separating browser caching from edge CDN caching with `Vercel-CDN-Cache-Control` and `stale-while-revalidate`
- Hardening Vercel API routes and webhooks with Web Crypto HMAC verification and `x-vercel-id` request correlation
- Structuring `vercel.json` security headers, immutable asset rules, cron schedules, and environment-scoped variables

## Architecture & Implementation Rules

### 1. Bounded Serverless Execution & Non-Blocking Background Work
- Declare explicit `maxDuration` exports and pin compute regions close to primary databases so cold starts and cross-region query latency stay tightly bounded.
- Offload post-response audit logging, cache warming, and webhook fan-out to `waitUntil()` from `@vercel/functions` so clients receive fast status acknowledgments without premature runtime termination.
- Verify webhook signatures against raw request bytes using Web Crypto `crypto.subtle` before parsing untrusted JSON payloads or mutating downstream state.

### 2. Explicit Edge Cache Partitioning & Preview Deployment Hygiene
- Use `Vercel-CDN-Cache-Control` alongside `Cache-Control` when edge CDN retention should differ from end-user browser caching, and attach `Vary` headers whenever output depends on locale or encoding.
- Force `no-store` on authenticated API responses and webhook endpoints so private tenant data is never cached at shared edge POPs.
- Configure `vercel.json` with strict security headers (`Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`) and disable search engine indexing on non-production preview hosts.

### 3. Reference Pattern (`src/app/api/webhooks/orders/route.ts`)

```typescript
import { waitUntil } from "@vercel/functions";

export const runtime = "nodejs";
export const maxDuration = 30;

const encoder = new TextEncoder();

async function verifySignature(rawBody: string, headerHex: string, secrets: string): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/i.test(headerHex)) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secrets),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const sigBytes = Uint8Array.from(headerHex.match(/.{2}/g) ?? [], (hex) => parseInt(hex, 16));
  return crypto.subtle.verify("HMAC", key, sigBytes, encoder.encode(rawBody));
}

async function emitOrderAudit(orderId: string, requestId: string): Promise<void> {
  const endpoint = runtimeEnv.AUDIT_INGEST_URL;
  if (!endpoint) return;
  await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", "x-request-id": requestId },
    body: JSON.stringify({ orderId, requestId, acceptedAt: new Date().toISOString() }),
    signal: AbortSignal.timeout(4000),
  });
}

export async function POST(request: Request): Promise<Response> {
  const requestId = request.headers.get("x-vercel-id") ?? crypto.randomUUID();
  const secrets = runtimeEnv.ORDER_WEBHOOK_SECRET;
  if (!secrets) {
    return Response.json({ error: "webhook secrets unconfigured" }, { status: 500 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-order-signature") ?? "";
  if (!(await verifySignature(rawBody, signature, secrets))) {
    return Response.json({ error: "invalid signature", requestId }, { status: 401 });
  }

  const payload = JSON.parse(rawBody) as { orderId?: string };
  if (!payload.orderId || payload.orderId.length > 64) {
    return Response.json({ error: "invalid orderId", requestId }, { status: 400 });
  }

  waitUntil(emitOrderAudit(payload.orderId, requestId));

  return Response.json(
    { accepted: true, orderId: payload.orderId, requestId },
    {
      status: 202,
      headers: {
        "Cache-Control": "no-store",
        "Vercel-CDN-Cache-Control": "no-store",
      },
    },
  );
}
```

## Vercel Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Vercel modules, use the bundled read-only workspace inspector to inspect `vercel.json`, `package.json`, `tsconfig.json`, target `*.ts, *.js, *.mjs` files, and Vercel architectural gates (`pinnedRuntimeAndMaxDuration`, `webCryptoHmacWebhookVerification`, `waitUntilBackgroundAuditAndNoStoreHeaders`, `noPublicCachingOnWebhookRoutesHygiene`) before modifying files:

```console
node .agents/skills/vercel/scripts/check-vercel.mjs --json
```

*(If loaded from `.cursor/skills/vercel` or `.claude/skills/vercel`, run the corresponding `scripts/check-vercel.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`vercelFunctionsConfigReady`, `targetFilesFound`, `pinnedRuntimeAndMaxDuration`, `webCryptoHmacWebhookVerification`, `waitUntilBackgroundAuditAndNoStoreHeaders`, `noPublicCachingOnWebhookRoutesHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `vercelFunctionsConfigReady`, `targetFilesFound`, `pinnedRuntimeAndMaxDuration`, `webCryptoHmacWebhookVerification`, `waitUntilBackgroundAuditAndNoStoreHeaders`, or `noPublicCachingOnWebhookRoutesHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Vercel manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Review `vercel.json`, function `maxDuration`/region settings, edge cache headers, and Preview vs Production environment bindings before deploying. Run `node .agents/skills/vercel/scripts/check-vercel.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/vercel/scripts/check-vercel.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
