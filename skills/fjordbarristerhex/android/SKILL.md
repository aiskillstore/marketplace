---
name: android
description: "Production Android engineering using Jetpack Compose, lifecycle-aware `StateFlow` collection, `SavedStateHandle` process-death restoration, and skippable immutable UI state modeling."
license: MIT
metadata:
  category: "Android Native Platform"
  version: "2.4.0"
---

# Android

Production Android engineering using Jetpack Compose, lifecycle-aware `StateFlow` collection, `SavedStateHandle` process-death restoration, and skippable immutable UI state modeling.

## When to Use

Apply this skill when working on tasks involving:

- Building Android screens in Jetpack Compose with unidirectional `ViewModel` and `StateFlow` state
- Eliminating Compose recomposition storms using `@Immutable` state classes and stable `LazyColumn` keys
- Preventing background battery drain and memory leaks with `collectAsStateWithLifecycle()` and `WhileSubscribed`
- Surviving Android configuration changes and OS process death via `SavedStateHandle`

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-android.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/android/scripts/check-android.mjs --json || node .claude/skills/android/scripts/check-android.mjs --json || node .cursor/skills/android/scripts/check-android.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/android/scripts/check-android.mjs`, `.claude/skills/android/scripts/check-android.mjs`, or `.cursor/skills/android/scripts/check-android.mjs`.)*

## Architecture & Implementation Rules

### 1. Unidirectional StateFlow & Lifecycle-Aware Collection
- Expose a single immutable UI state `StateFlow` from `ViewModel` via `stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), initial)` so upstream flows pause 5 seconds after backgrounding yet survive screen rotation.
- Collect UI flows inside composables exclusively with `collectAsStateWithLifecycle()` rather than raw `collectAsState()` so stopped activities halt collector work.
- Persist user-editable navigation arguments and active filter keys in `SavedStateHandle` so Android OS process death restores the exact screen state seamlessly.

### 2. Skippable Composables, Stable Keys & Main-Thread Protection
- Annotate UI models holding collections with `@Immutable` (using `kotlinx.collections.immutable` or wrapped lists) and always supply `key` and `contentType` in `LazyColumn` / `LazyRow`.
- Keep composable bodies pure and side-effect free; run coroutine effects strictly inside `LaunchedEffect` or `rememberCoroutineScope` keyed on stable inputs.
- Perform Room database queries, DataStore reads, and JSON parsing on `Dispatchers.IO` or `Dispatchers.Default` so the Android main choreographer never misses a 16ms frame deadline.

### 3. Reference Pattern (`app/src/main/kotlin/dev/mobilekit/feed/FeedScreen.kt`)

```kotlin
package dev.mobilekit.feed

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.*
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch

@Immutable
data class ArticleRow(val id: String, val title: String, val category: String)

@Immutable
sealed interface FeedUiState {
    data object Loading : FeedUiState
    data class Ready(val rows: List<ArticleRow>, val query: String) : FeedUiState
    data class Failure(val message: String) : FeedUiState
}

class FeedViewModel(
    private val savedStateHandle: SavedStateHandle,
    private val loadArticles: suspend (String) -> List<ArticleRow>,
) : ViewModel() {
    private val queryFlow = savedStateHandle.getStateFlow("query", "")
    private val refreshTick = MutableStateFlow(0)

    val uiState: StateFlow<FeedUiState> = combine(queryFlow, refreshTick) { q, _ -> q }
        .mapLatest { q ->
            runCatching { FeedUiState.Ready(loadArticles(q), q) }
                .getOrElse { FeedUiState.Failure(it.message ?: "Load failed") }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), FeedUiState.Loading)

    fun updateQuery(next: String) { savedStateHandle["query"] = next.trim() }
    fun retry() { viewModelScope.launch { refreshTick.update { it + 1 } } }
}

@Composable
fun FeedRoute(viewModel: FeedViewModel, onSelect: (String) -> Unit) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    when (val current = state) {
        FeedUiState.Loading -> LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
        is FeedUiState.Failure -> Button(onClick = viewModel::retry) { Text(current.message) }
        is FeedUiState.Ready -> LazyColumn(contentPadding = PaddingValues(16.dp)) {
            items(items = current.rows, key = { it.id }, contentType = { it.category }) { row ->
                ElevatedCard(onClick = { onSelect(row.id) }, modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp)) {
                    Text(row.title, modifier = Modifier.padding(16.dp), style = MaterialTheme.typography.titleMedium)
                }
            }
        }
    }
}
```

## Android Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Android modules, use the bundled read-only workspace inspector to inspect `build.gradle.kts`, `settings.gradle.kts`, `gradle/libs.versions.toml`, target `*.kt` files, and Android architectural gates (`immutableUiModelsAndSavedStateHandle`, `stateInWhileSubscribed5000`, `collectAsStateWithLifecycleAndKeyedLazyColumn`, `noUnscopedCollectAsStateOrSharingEagerlyHygiene`) before modifying files:

```console
node .agents/skills/android/scripts/check-android.mjs --json
```

*(If loaded from `.cursor/skills/android` or `.claude/skills/android`, run the corresponding `scripts/check-android.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`androidGradleConfigReady`, `targetFilesFound`, `immutableUiModelsAndSavedStateHandle`, `stateInWhileSubscribed5000`, `collectAsStateWithLifecycleAndKeyedLazyColumn`, `noUnscopedCollectAsStateOrSharingEagerlyHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `androidGradleConfigReady`, `targetFilesFound`, `immutableUiModelsAndSavedStateHandle`, `stateInWhileSubscribed5000`, `collectAsStateWithLifecycleAndKeyedLazyColumn`, or `noUnscopedCollectAsStateOrSharingEagerlyHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Android manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect Gradle `compileSdk`, Compose BOM versions, and `ViewModel` flow sharing policies before modifying Android UI or navigation modules. Run `node .agents/skills/android/scripts/check-android.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/android/scripts/check-android.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
