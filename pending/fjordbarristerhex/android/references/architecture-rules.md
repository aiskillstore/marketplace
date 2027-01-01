# Android — Detailed Architecture Guide (Kotlin / Jetpack Compose, ViewModel StateFlow, Lifecycle Collection & Process-Death Safety)

## 1. Unidirectional StateFlow & Lifecycle-Aware Collection

- Expose a single immutable UI state `StateFlow` from `ViewModel` via `stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), initial)` so upstream flows pause 5 seconds after backgrounding yet survive screen rotation.
- Collect UI flows inside composables exclusively with `collectAsStateWithLifecycle()` rather than raw `collectAsState()` so stopped activities halt collector work.
- Persist user-editable navigation arguments and active filter keys in `SavedStateHandle` so Android OS process death restores the exact screen state seamlessly.
- Never pass a `ViewModel` instance down into leaf composables; hoist immutable data and event lambdas (`onRetry`, `onSelect`) so leaf UI stays previewable and unit-testable.
- Model one-off UI events (snackbars, navigation triggers) as consumed state fields or `Channel(Channel.BUFFERED)` collected inside `repeatOnLifecycle(Lifecycle.State.STARTED)`.

## 2. Skippable Composables, Stable Keys & Main-Thread Protection

- Annotate UI models holding collections with `@Immutable` (using `kotlinx.collections.immutable` or wrapped lists) and always supply `key` and `contentType` in `LazyColumn` / `LazyRow`.
- Keep composable bodies pure and side-effect free; run coroutine effects strictly inside `LaunchedEffect` or `rememberCoroutineScope` keyed on stable inputs.
- Perform Room database queries, DataStore reads, and JSON parsing on `Dispatchers.IO` or `Dispatchers.Default` so the Android main choreographer never misses a 16ms frame deadline.
- Enable R8 full mode with Baseline Profiles in release builds to shrink DEX size and eliminate cold-start JIT jank on Compose screens.
- Inspect Compose Compiler Metrics (`stabilityConfigurationPath`) in CI to verify every list-row composable is marked skippable and restartable.
