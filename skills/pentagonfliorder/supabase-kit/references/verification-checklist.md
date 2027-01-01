# Supabase Kit — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every tenant table enables `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` with explicit per-command policies scoped `TO authenticated`.
- [ ] All `auth.uid()` checks wrap in `(SELECT auth.uid())` initPlans and `SECURITY DEFINER` helpers pin `SET search_path = ''` with `REVOKE ... FROM PUBLIC, anon`.
- [ ] Composite indexes back every policy lookup column (`(user_id, tenant_id)` and `(tenant_id, updated_at DESC)`).

## 2. Runtime & Reliability Verification

- [ ] Role-impersonation test as `anon` returns zero rows and rejects inserts/updates against `public.project_documents`.
- [ ] Cross-tenant test as authenticated user B cannot read, modify, or reassign `tenant_id` on documents owned by tenant A.
- [ ] `EXPLAIN ANALYZE` confirms `(SELECT auth.uid())` evaluates once as an InitPlan and utilizes `idx_memberships_user_tenant`.
