# Angular — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `angularCompilerOptions` enables `strictTemplates` and `strictInjectionParameters` with zero `NgModule` boilerplate on new features.
- [ ] All feature components declare `ChangeDetectionStrategy.OnPush`, typed signal inputs/outputs, and stable `@for (...; track ...)` keys.
- [ ] Imperative subscriptions and event handlers register deterministic cleanup via `DestroyRef` or `takeUntilDestroyed()`.

## 2. Runtime & Reliability Verification

- [ ] `ng build --configuration=production` passes with zero strict template errors and respects configured bundle budgets.
- [ ] Toggling filter signals recalculates `computed()` totals accurately without triggering full-tree dirty checks.
- [ ] Destroying routed components releases all registered timers, listeners, and HTTP subscriptions cleanly.
