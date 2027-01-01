# Supabase Kit — Detailed Architecture Guide (PostgreSQL / Supabase RLS, (SELECT auth.uid()) InitPlan & Pinned Security Definer)

## 1. Fail-Closed RLS Enforcement & InitPlan Query Optimization

- Enable both `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` on every public-schema tenant table, writing separate explicit `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies scoped strictly `TO authenticated`.
- Wrap every `auth.uid()` and `auth.jwt()` call inside a scalar subselect (`(SELECT auth.uid())`) so PostgreSQL evaluates the JWT claim once per statement as an initPlan instead of invoking it on every scanned row.
- Always include both `USING (...)` and `WITH CHECK (...)` predicates on `UPDATE` policies so authenticated users cannot reassign a row's `tenant_id` into another organization.
- Create composite B-tree indexes covering every column referenced by RLS predicates (`(tenant_id, user_id)`, `(tenant_id, created_at)`) so policy checks execute via index scans under load.
- Keep `service_role` keys strictly inside server-side workers and never ship them into browser bundles or mobile clients.

## 2. Pinned Search-Path Helpers, Invoker Views & PostgREST Exposure Hygiene

- Pin `SET search_path = ''` and fully qualify every table reference (`public.tenant_memberships`) inside `SECURITY DEFINER` RLS helper functions, revoking `EXECUTE` from `PUBLIC` / `anon`.
- Define exposed reporting views with `WITH (security_invoker = true)` (PostgreSQL 15+) so PostgREST queries honor the caller's underlying table RLS policies instead of bypassing them as view owner.
- Keep internal operational tables in a private non-exposed schema (`private.*`) rather than leaving unprotected tables inside the PostgREST-exposed `public` schema.
- Run automated pgTAP or transaction-rolled-back JWT role impersonation tests (`SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims = ...`) in CI for every migration.
- Verify Realtime channel subscriptions enforce equivalent RLS checks before broadcasting row changes to connected clients.
