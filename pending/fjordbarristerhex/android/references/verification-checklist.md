# Android — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every `ViewModel` flow converts via `SharingStarted.WhileSubscribed(5_000)` and is collected via `collectAsStateWithLifecycle()`.
- [ ] All `LazyColumn` items define deterministic `key` and `contentType` lambdas with `@Immutable` UI models.
- [ ] Screen filter and route inputs survive OS process death through `SavedStateHandle` instead of ephemeral in-memory fields.

## 2. Runtime & Reliability Verification

- [ ] Enabling 'Don't keep activities' in Android Developer Options preserves search queries and restores list state cleanly.
- [ ] Layout Inspector shows zero unnecessary row recompositions when updating unrelated top-bar controls.
- [ ] Instrumented Macrobenchmark confirms cold startup and scroll P95 frame times stay under 16ms on mid-tier hardware.
