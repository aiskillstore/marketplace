---
name: marketing
description: "Production marketing engineering patterns for first-party server-side conversion attribution, canonical UTM governance, browser/server event_id deduplication, and consent-gated PII hashing."
license: MIT
metadata:
  category: "Growth SEO & Marketing"
  version: "2.4.0"
---

# Marketing

Production marketing engineering patterns for first-party server-side conversion attribution, canonical UTM governance, browser/server event_id deduplication, and consent-gated PII hashing.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-marketing.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/marketing/scripts/check-marketing.mjs --json || node "$HOME/.agents/skills/marketing/scripts/check-marketing.mjs" --json || node "%USERPROFILE%/.agents/skills/marketing/scripts/check-marketing.mjs" --json || node .claude/skills/marketing/scripts/check-marketing.mjs --json || node .cursor/skills/marketing/scripts/check-marketing.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/marketing/scripts/check-marketing.mjs`, `.claude/skills/marketing/scripts/check-marketing.mjs`, `.cursor/skills/marketing/scripts/check-marketing.mjs` and global `-g` installs at `~/.agents/skills/marketing/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Implementing first-party server-side conversion APIs (CAPI / Enhanced Conversions) with deterministic event deduplication
- Enforcing canonical UTM taxonomy (`utm_source`, `utm_medium`, `utm_campaign`) to eliminate fragmented analytics reporting
- Gating ad-network conversion forwarding strictly on verified user consent flags and salted PII minimization
- Reconciling attribution discrepancies between client pixels, backend billing webhooks, and warehouse tables

## Architecture & Implementation Rules

### 1. Canonical UTM Taxonomy, First-Party Capture & Event Deduplication
- Normalize and allowlist inbound UTM query keys (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`) into lowercase snake_case on the first landing request and persist both first-touch and last-touch attribution server-side.
- Generate a deterministic `event_id` (e.g., HMAC-SHA256 of `order_id + event_name`) shared identically by browser pixels and server-side Conversion APIs so ad platforms deduplicate conversions cleanly.
- Anchor revenue and purchase conversions exclusively to authoritative server-side payment/subscription webhooks rather than unreliable client thank-you pageviews.

### 2. Consent-Gated Telemetry, PII Minimization & Resilient Dispatch
- Evaluate explicit consent flags (`consent.analytics`, `consent.ads`) server-side BEFORE normalizing, hashing, or dispatching any conversion event to third-party ad endpoints.
- Never store raw customer contact identifiers inside attribution logs; normalize and SHA-256 hash match keys strictly in memory only when `consent.ads === true`.
- Queue outbound ad-platform CAPI deliveries asynchronously with idempotency keys, explicit HTTP timeouts, and dead-letter retries so marketing tags never block checkout latency.

### 3. Reference Pattern (`src/attribution/utmIngestion.ts`)

```typescript
import { createHash, createHmac } from 'node:crypto';

export interface ConsentState {
  readonly analytics: boolean;
  readonly ads: boolean;
  readonly globalPrivacyControl: boolean;
}

export interface CanonicalUtm {
  readonly source: string;
  readonly medium: string;
  readonly campaign: string;
  readonly content?: string;
  readonly term?: string;
}

export interface ConversionPayload {
  readonly orderId: string;
  readonly eventName: 'signup_completed' | 'subscription_started' | 'purchase';
  readonly valueMinorUnits: number;
  readonly currency: string;
  readonly customerIdentifier?: string;
  readonly rawQuery: URLSearchParams;
  readonly consent: ConsentState;
}

export interface AttributionEnvelope {
  readonly eventId: string;
  readonly eventName: ConversionPayload['eventName'];
  readonly valueMinorUnits: number;
  readonly currency: string;
  readonly utm: CanonicalUtm;
  readonly forwardToAdPlatforms: boolean;
  readonly hashedMatchKey?: string;
}

const ALLOWED_MEDIUMS = new Set([
  'organic',
  'cpc',
  'paid_social',
  'email',
  'referral',
  'affiliate',
  'direct',
]);

function normalizeToken(raw: string | null, fallback: string): string {
  const cleaned = (raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

export function canonicalizeUtm(params: URLSearchParams): CanonicalUtm {
  const source = normalizeToken(params.get('utm_source'), 'direct');
  const candidateMedium = normalizeToken(params.get('utm_medium'), 'direct');
  const medium = ALLOWED_MEDIUMS.has(candidateMedium) ? candidateMedium : 'referral';
  const campaign = normalizeToken(params.get('utm_campaign'), 'unassigned');
  const content = normalizeToken(params.get('utm_content'), '');
  const term = normalizeToken(params.get('utm_term'), '');

  return {
    source,
    medium,
    campaign,
    ...(content ? { content } : {}),
    ...(term ? { term } : {}),
  };
}

export function buildAttributionEnvelope(
  payload: ConversionPayload,
  dedupeSecret: string,
): AttributionEnvelope {
  if (!payload.orderId.trim()) {
    throw new Error('orderId is required for deterministic conversion deduplication');
  }
  if (!Number.isInteger(payload.valueMinorUnits) || payload.valueMinorUnits < 0) {
    throw new Error('valueMinorUnits must be a non-negative integer');
  }

  const eventId = createHmac('sha256', dedupeSecret)
    .update(`${payload.eventName}:${payload.orderId}`)
    .digest('hex')
    .slice(0, 32);

  const allowAds = payload.consent.ads && !payload.consent.globalPrivacyControl;
  let hashedMatchKey: string | undefined;
  if (allowAds && payload.customerIdentifier) {
    const normalized = payload.customerIdentifier.trim().toLowerCase();
    hashedMatchKey = createHash('sha256').update(normalized).digest('hex');
  }

  return {
    eventId,
    eventName: payload.eventName,
    valueMinorUnits: payload.valueMinorUnits,
    currency: payload.currency.toUpperCase(),
    utm: canonicalizeUtm(payload.rawQuery),
    forwardToAdPlatforms: allowAds,
    ...(hashedMatchKey ? { hashedMatchKey } : {}),
  };
}
```

## Marketing Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Marketing modules, use the bundled read-only workspace inspector to inspect `package.json`, `tsconfig.json`, target `*.ts, *.js, *.mjs` files, and Marketing architectural gates (`canonicalUtmMediumAllowlist`, `deterministicHmacEventId`, `consentAndGpcGateBeforeHashing`, `noRawPiiInEventEnvelopeHygiene`) before modifying files:

```console
node .agents/skills/marketing/scripts/check-marketing.mjs --json
```

*(If loaded from `.cursor/skills/marketing` or `.claude/skills/marketing`, run the corresponding `scripts/check-marketing.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`marketingAttributionConfigReady`, `targetFilesFound`, `canonicalUtmMediumAllowlist`, `deterministicHmacEventId`, `consentAndGpcGateBeforeHashing`, `noRawPiiInEventEnvelopeHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `marketingAttributionConfigReady`, `targetFilesFound`, `canonicalUtmMediumAllowlist`, `deterministicHmacEventId`, `consentAndGpcGateBeforeHashing`, or `noRawPiiInEventEnvelopeHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Marketing manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect UTM parameter parsers, consent middleware, payment conversion webhooks, and ad-platform dispatch queues before editing. Run `node .agents/skills/marketing/scripts/check-marketing.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/marketing/scripts/check-marketing.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
