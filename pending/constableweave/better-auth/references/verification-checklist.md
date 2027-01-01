# Better Auth — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `BETTER_AUTH_SECRET` is validated at startup (`>= 32` characters) and never committed to source control.
- [ ] `trustedOrigins` lists exact allowed origins and `advanced.defaultCookieAttributes` enforces `httpOnly`, `sameSite: 'lax'`, and `secure` in production.
- [ ] `secondaryStorage` and `rateLimit.storage = 'secondary-storage'` back session lookups and per-endpoint throttling (`sign-in`, `sign-up`, `verify-totp`, `password-reset`).
- [ ] `emailAndPassword.requireEmailVerification` is enabled with password length bounds `12..128`.
- [ ] Every enabled server plugin (`twoFactor`, `organization`) has generated/migrated tables and matching client plugin bindings.

## 2. Runtime & Reliability Verification

- [ ] Integration test confirms `auth.api.getSession({ headers })` rejects expired, revoked, or untrusted-origin requests.
- [ ] Rate-limit test confirms the 6th `/sign-in/email` attempt within 60 seconds returns HTTP 429 from secondary storage.
- [ ] Sensitive admin mutation bypasses `cookieCache` (`disableCookieCache: true`) and enforces `activeOrganizationId` membership.
