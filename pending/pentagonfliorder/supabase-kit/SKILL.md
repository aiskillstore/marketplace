---
name: supabase-kit
description: "Production Supabase PostgreSQL engineering covering mandatory `FORCE ROW LEVEL SECURITY`, `(SELECT auth.uid())` initPlan optimization, `SET search_path = ''` helpers, and RLS-aligned indexes."
license: MIT
metadata:
  category: "Postgres BaaS & Row-Level Security"
  version: "2.4.0"
---

# Supabase Kit

Production Supabase PostgreSQL engineering covering mandatory `FORCE ROW LEVEL SECURITY`, `(SELECT auth.uid())` initPlan optimization, `SET search_path = ''` helpers, and RLS-aligned indexes.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-supabase-kit.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/supabase-kit/scripts/check-supabase-kit.mjs --json || node "$HOME/.agents/skills/supabase-kit/scripts/check-supabase-kit.mjs" --json || node "%USERPROFILE%/.agents/skills/supabase-kit/scripts/check-supabase-kit.mjs" --json || node .claude/skills/supabase-kit/scripts/check-supabase-kit.mjs --json || node .cursor/skills/supabase-kit/scripts/check-supabase-kit.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/supabase-kit/scripts/check-supabase-kit.mjs`, `.claude/skills/supabase-kit/scripts/check-supabase-kit.mjs`, `.cursor/skills/supabase-kit/scripts/check-supabase-kit.mjs` and global `-g` installs at `~/.agents/skills/supabase-kit/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Authoring fail-closed Supabase PostgreSQL Row-Level Security (`CREATE POLICY`) migrations for multi-tenant apps
- Eliminating per-row `auth.uid()` policy overhead by wrapping JWT lookups in `(SELECT auth.uid())` initPlans
- Hardening `SECURITY DEFINER` membership helper functions with `SET search_path = ''` and explicit schema qualification
- Preventing tenant data leaks across Supabase PostgREST, Realtime broadcasts, and Storage bucket policies

## Architecture & Implementation Rules

### 1. Fail-Closed RLS Enforcement & InitPlan Query Optimization
- Enable both `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` on every public-schema tenant table, writing separate explicit `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies scoped strictly `TO authenticated`.
- Wrap every `auth.uid()` and `auth.jwt()` call inside a scalar subselect (`(SELECT auth.uid())`) so PostgreSQL evaluates the JWT claim once per statement as an initPlan instead of invoking it on every scanned row.
- Always include both `USING (...)` and `WITH CHECK (...)` predicates on `UPDATE` policies so authenticated users cannot reassign a row's `tenant_id` into another organization.

### 2. Pinned Search-Path Helpers, Invoker Views & PostgREST Exposure Hygiene
- Pin `SET search_path = ''` and fully qualify every table reference (`public.tenant_memberships`) inside `SECURITY DEFINER` RLS helper functions, revoking `EXECUTE` from `PUBLIC` / `anon`.
- Define exposed reporting views with `WITH (security_invoker = true)` (PostgreSQL 15+) so PostgREST queries honor the caller's underlying table RLS policies instead of bypassing them as view owner.
- Keep internal operational tables in a private non-exposed schema (`private.*`) rather than leaving unprotected tables inside the PostgREST-exposed `public` schema.

### 3. Reference Pattern (`supabase/migrations/20261227_tenant_rls_policies.sql`)

```sql
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

CREATE TABLE IF NOT EXISTS public.tenant_memberships (
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    role text NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.project_documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    author_id uuid NOT NULL,
    title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 180),
    body text NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_memberships_user_tenant
    ON public.tenant_memberships (user_id, tenant_id);
CREATE INDEX IF NOT EXISTS idx_documents_tenant_updated
    ON public.project_documents (tenant_id, updated_at DESC);

ALTER TABLE public.tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE public.project_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_documents FORCE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_tenant_member(target_tenant uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.tenant_memberships m
        WHERE m.tenant_id = target_tenant
          AND m.user_id = (SELECT auth.uid())
    );
$$;

REVOKE ALL ON FUNCTION public.is_tenant_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_tenant_member(uuid) TO authenticated;

CREATE POLICY "memberships_select_own"
    ON public.tenant_memberships FOR SELECT TO authenticated
    USING (user_id = (SELECT auth.uid()));

CREATE POLICY "documents_select_member"
    ON public.project_documents FOR SELECT TO authenticated
    USING (public.is_tenant_member(tenant_id));

CREATE POLICY "documents_insert_member"
    ON public.project_documents FOR INSERT TO authenticated
    WITH CHECK (public.is_tenant_member(tenant_id) AND author_id = (SELECT auth.uid()));

CREATE POLICY "documents_update_member"
    ON public.project_documents FOR UPDATE TO authenticated
    USING (public.is_tenant_member(tenant_id))
    WITH CHECK (public.is_tenant_member(tenant_id));

COMMIT;
```

## Supabase Kit Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Supabase Kit modules, use the bundled read-only workspace inspector to inspect `supabase/config.toml`, `supabase/migrations/20261227_tenant_rls_policies.sql`, `package.json`, target `*.sql` files, and Supabase Kit architectural gates (`enableAndForceRowLevelSecurityWithIndexes`, `securityDefinerPinnedSearchPathAndRevokeAnon`, `perCommandAuthenticatedPoliciesWithCheck`, `noUnpinnedSecurityDefinerOrBareAuthUidInRlsHygiene`) before modifying files:

```console
node .agents/skills/supabase-kit/scripts/check-supabase-kit.mjs --json
```

*(If loaded from `.cursor/skills/supabase-kit` or `.claude/skills/supabase-kit`, run the corresponding `scripts/check-supabase-kit.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`supabaseConfigAndMigrationReady`, `targetFilesFound`, `enableAndForceRowLevelSecurityWithIndexes`, `securityDefinerPinnedSearchPathAndRevokeAnon`, `perCommandAuthenticatedPoliciesWithCheck`, `noUnpinnedSecurityDefinerOrBareAuthUidInRlsHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `supabaseConfigAndMigrationReady`, `targetFilesFound`, `enableAndForceRowLevelSecurityWithIndexes`, `securityDefinerPinnedSearchPathAndRevokeAnon`, `perCommandAuthenticatedPoliciesWithCheck`, or `noUnpinnedSecurityDefinerOrBareAuthUidInRlsHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Supabase Kit manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Audit every `public` schema table for `ENABLE`/`FORCE ROW LEVEL SECURITY`, policy `WITH CHECK` guards, `SET search_path = ''` helpers, and covering indexes before applying Supabase migrations. Run `node .agents/skills/supabase-kit/scripts/check-supabase-kit.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/supabase-kit/scripts/check-supabase-kit.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
