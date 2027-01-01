---
name: better-auth
description: "Production Better Auth TypeScript identity engineering covering typed database adapters, Redis `secondaryStorage` session acceleration, strict `trustedOrigins`, per-route rate limits, and 2FA/organization plugins."
license: MIT
metadata:
  category: "Auth Identity And Security"
  version: "2.4.0"
---

# Better Auth

Production Better Auth TypeScript identity engineering covering typed database adapters, Redis `secondaryStorage` session acceleration, strict `trustedOrigins`, per-route rate limits, and 2FA/organization plugins.

## When to Use

Apply this skill when working on tasks involving:

- Configuring a hardened `betterAuth(...)` server instance with Drizzle/Prisma adapters and environment-sourced secrets
- Offloading high-frequency session lookups and rate-limit counters to Redis via `secondaryStorage`
- Enabling multi-tenant RBAC with the `organization` plugin, `twoFactor` TOTP/backup codes, and `passkey` plugins
- Locking down CSRF and cross-origin cookie behavior via `trustedOrigins` and `advanced.defaultCookieAttributes`
- Verifying authenticated sessions server-side in middleware or route handlers via `auth.api.getSession({ headers })`
- Configuring safe `accountLinking` rules and email verification requirements before granting session access

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-better-auth.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/better-auth/scripts/check-better-auth.mjs --json || node .claude/skills/better-auth/scripts/check-better-auth.mjs --json || node .cursor/skills/better-auth/scripts/check-better-auth.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/better-auth/scripts/check-better-auth.mjs`, `.claude/skills/better-auth/scripts/check-better-auth.mjs`, or `.cursor/skills/better-auth/scripts/check-better-auth.mjs`.)*

## Architecture & Implementation Rules

### 1. Server Hardening, Trusted Origins & Secondary Storage Hygiene
- Source `secrets` (`>= 32` high-entropy bytes) and `baseURL` strictly from validated runtime environment variables; fail startup immediately if `BETTER_AUTH_SECRET` is missing or short.
- Pin an explicit `trustedOrigins` allowlist (never wildcards) and enforce `advanced.useSecureCookies: true` with `httpOnly: true`, `sameSite: 'lax'`, and a custom `cookiePrefix` in production.
- Wire Redis into `secondaryStorage` (`get`, `set` with TTL, `delete`) and set `rateLimit.storage = 'secondary-storage'` so session validation and brute-force throttling stay consistent across horizontally scaled replicas.
- Keep `session.cookieCache` TTL short (e.g., 60-300 seconds) and bypass cache (`disableCookieCache: true`) on privilege-sensitive endpoints so revoked sessions cannot survive in signed cookie caches.

### 2. Plugin Composition, Rate-Limit Rules & Multi-Tenant Boundaries
- Configure fine-grained `rateLimit.customRules` with tight windows on `/sign-in/email`, `/sign-up/email`, `/two-factor/verify-totp`, and `/request-passwords-reset` to stop credential stuffing.
- Scope multi-tenant data queries to `session.session.activeOrganizationId` verified against the `organization` plugin membership table instead of trusting an arbitrary `orgId` header from the client.
- Use `twoFactor` with an explicit `issuer` name, encrypted TOTP secrets, and single-use backup codes, enforcing 2FA checks before sensitive org-admin mutations.
- Mirror every server plugin in the matching `createAuthClient({ plugins: [...] })` factory so TypeScript types and client actions stay strictly synchronized with server routes.

### 3. Reference Pattern (`src/auth/betterAuthServer.ts`)

```typescript
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { organization, twoFactor } from 'better-auth/plugins';

export interface KvSecondaryStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface AuthEnvConfig {
  readonly appName: string;
  readonly baseUrl: string;
  readonly authSecret: string;
  readonly trustedOrigins: readonly string[];
  readonly isProd: boolean;
  readonly cookiePrefix?: string;
}

export function createBetterAuthServer(
  db: Record<string, unknown>, schema: Record<string, unknown>,
  redisStore: KvSecondaryStore, cfg: AuthEnvConfig,
) {
  if (cfg.authSecret.length < 32) throw new Error('BETTER_AUTH_SECRET must be at least 32 characters');
  return betterAuth({
    appName: cfg.appName,
    baseURL: cfg.baseUrl,
    secrets: cfg.authSecret,
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    secondaryStorage: {
      get: (key) => redisStore.get(`ba:${key}`),
      set: (key, value, ttl) => redisStore.set(`ba:${key}`, value, ttl),
      delete: (key) => redisStore.delete(`ba:${key}`),
    },
    trustedOrigins: [...cfg.trustedOrigins],
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 12,
      cookieCache: { enabled: true, maxAge: 180 },
    },
    rateLimit: {
      enabled: true,
      storage: 'secondary-storage',
      window: 60,
      max: 60,
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/sign-up/email': { window: 60, max: 5 },
        '/two-factor/verify-totp': { window: 60, max: 5 },
        '/request-passwords-reset': { window: 300, max: 3 },
      },
    },
    advanced: {
      useSecureCookies: cfg.isProd,
      cookiePrefix: cfg.cookiePrefix ?? 'app_session',
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', secure: cfg.isProd, path: '/' },
    },
    plugins: [
      twoFactor({ issuer: cfg.appName }),
      organization({ allowUserToCreateOrganization: false, membershipLimit: 250 }),
    ],
  });
}
```

## Better Auth Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Better Auth modules, use the bundled read-only workspace inspector to inspect `package.json`, `tsconfig.json`, target `*.ts, *.tsx` files, and Better Auth architectural gates (`secretLengthGuardAndSecondaryStorage`, `endpointRateLimitAndEmailVerification`, `hardenedCookiesAndTwoFactorOrgPlugins`, `noWildcardTrustedOriginsInBetterAuthHygiene`) before modifying files:

```console
node .agents/skills/better-auth/scripts/check-better-auth.mjs --json
```

*(If loaded from `.cursor/skills/better-auth` or `.claude/skills/better-auth`, run the corresponding `scripts/check-better-auth.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`betterAuthPackageReady`, `targetFilesFound`, `secretLengthGuardAndSecondaryStorage`, `endpointRateLimitAndEmailVerification`, `hardenedCookiesAndTwoFactorOrgPlugins`, `noWildcardTrustedOriginsInBetterAuthHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `betterAuthPackageReady`, `targetFilesFound`, `secretLengthGuardAndSecondaryStorage`, `endpointRateLimitAndEmailVerification`, `hardenedCookiesAndTwoFactorOrgPlugins`, or `noWildcardTrustedOriginsInBetterAuthHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Better Auth manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect the Better Auth server factory, database adapter schema, `secondaryStorage` client, and enabled plugin list before modifying auth routes or session checks. Run `node .agents/skills/better-auth/scripts/check-better-auth.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/better-auth/scripts/check-better-auth.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
