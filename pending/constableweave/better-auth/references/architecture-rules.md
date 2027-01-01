# Better Auth — Detailed Architecture Guide (TypeScript / Better Auth Server Config, Secondary Storage, Organizations & 2FA Plugins)

## 1. Server Hardening, Trusted Origins & Secondary Storage Hygiene

- Source `secret` (`>= 32` high-entropy bytes) and `baseURL` strictly from validated runtime environment variables; fail startup immediately if `BETTER_AUTH_SECRET` is missing or short.
- Pin an explicit `trustedOrigins` allowlist (never wildcards) and enforce `advanced.useSecureCookies: true` with `httpOnly: true`, `sameSite: 'lax'`, and a custom `cookiePrefix` in production.
- Wire Redis into `secondaryStorage` (`get`, `set` with TTL, `delete`) and set `rateLimit.storage = 'secondary-storage'` so session validation and brute-force throttling stay consistent across horizontally scaled replicas.
- Keep `session.cookieCache` TTL short (e.g., 60-300 seconds) and bypass cache (`disableCookieCache: true`) on privilege-sensitive endpoints so revoked sessions cannot survive in signed cookie caches.
- Enable `emailAndPassword.requireEmailVerification: true` and configure `account.accountLinking.trustedProviders` strictly to providers that guarantee verified email ownership to prevent pre-account takeover.
- Always invoke `auth.api.getSession({ headers })` on the server boundary rather than trusting client-side React hook state or decoding cookies manually.
- Run `npx @better-auth/cli migrate` (or generate Drizzle/Prisma schema diffs via `npx @better-auth/cli generate`) whenever adding plugins like `twoFactor`, `organization`, or `passkey`.

## 2. Plugin Composition, Rate-Limit Rules & Multi-Tenant Boundaries

- Configure fine-grained `rateLimit.customRules` with tight windows on `/sign-in/email`, `/sign-up/email`, `/two-factor/verify-totp`, and `/request-password-reset` to stop credential stuffing.
- Scope multi-tenant data queries to `session.session.activeOrganizationId` verified against the `organization` plugin membership table instead of trusting an arbitrary `orgId` header from the client.
- Use `twoFactor` with an explicit `issuer` name, encrypted TOTP secrets, and single-use backup codes, enforcing 2FA checks before sensitive org-admin mutations.
- Mirror every server plugin in the matching `createAuthClient({ plugins: [...] })` factory so TypeScript types and client actions stay strictly synchronized with server routes.
- Avoid exporting or bundling `src/auth/betterAuthServer.ts` into browser chunks; expose only inferred types (`type AuthSession = typeof auth.$Infer.Session`) across the client/server boundary.
- Implement `databaseHooks.session.create.before` to populate default `activeOrganizationId` cleanly and reject sign-ins for suspended accounts before issuing session cookies.
- Rotate `BETTER_AUTH_SECRET` via coordinated session invalidation or staged key rotation windows, and keep OAuth provider client secrets out of public client config.
