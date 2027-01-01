---
name: vue
description: "Production Vue 3.5 Single File Component engineering with typed `<script setup lang=\"ts\">`, `defineModel`, `shallowRef` performance discipline, `onWatcherCleanup` cancellation, and scoped styles."
license: MIT
metadata:
  category: "Frontend Frameworks"
  version: "2.4.0"
---

# Vue

Production Vue 3.5 Single File Component engineering with typed `<script setup lang="ts">`, `defineModel`, `shallowRef` performance discipline, `onWatcherCleanup` cancellation, and scoped styles.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-vue.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/vue/scripts/check-vue.mjs --json || node "$HOME/.agents/skills/vue/scripts/check-vue.mjs" --json || node "%USERPROFILE%/.agents/skills/vue/scripts/check-vue.mjs" --json || node .claude/skills/vue/scripts/check-vue.mjs --json || node .cursor/skills/vue/scripts/check-vue.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/vue/scripts/check-vue.mjs`, `.claude/skills/vue/scripts/check-vue.mjs`, `.cursor/skills/vue/scripts/check-vue.mjs` and global `-g` installs at `~/.agents/skills/vue/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Authoring strictly typed Vue 3.5 SFCs using `<script setup lang="ts">`, `defineProps<T>()`, `defineEmits<T>()`, and `defineModel()`
- Preventing async watcher race conditions cleanly with Vue 3.5 `onWatcherCleanup` and `AbortController`
- Optimizing large tables and external object graphs using `shallowRef` and pure `computed` derivations
- Organizing reusable stateful logic into composable functions (`use*`) with deterministic lifecycle teardown

## Architecture & Implementation Rules

### 1. Strict Composition API Typing & Fine-Grained Reactivity
- Author every component with `<script setup lang="ts">` using type-based `defineProps<Props>()`, `defineEmits<Emits>()`, and `defineModel<T>()` for full IDE and `vue-tsc` verification.
- Prefer pure `computed()` properties for derived filtering and sorting over imperative `watch` hooks that mutate secondary refs.
- Use `shallowRef()` for large immutable API lists or third-party class instances so Vue does not pay deep proxy traversal overhead on every item.

### 2. Race-Safe Watchers, Composable Teardown & Scoped Templates
- Register an `AbortController` inside `onWatcherCleanup()` whenever an async `watch` or `watchEffect` triggers network work so superseded fetches abort immediately.
- Ensure custom `use*` composables clean up event listeners, `ResizeObserver`s, and timers via `onScopeDispose` or `onUnmounted`.
- Keep template styling isolated via `<style scoped>` (or CSS Modules) and bind semantic ARIA attributes such as `aria-sort` on interactive data views.

### 3. Reference Pattern (`src/components/InventoryTable.vue`)

```vue
<script setup lang="ts">
import { computed, onWatcherCleanup, shallowRef, watch } from "vue";

export interface StockRow {
  readonly sku: string;
  readonly name: string;
  readonly available: number;
}

const props = defineProps<{ readonly warehouseId: string }>();
const emit = defineEmits<{ (event: "select", sku: string): void }>();
const query = defineModel<string>("query", { default: "" });

const rows = shallowRef<readonly StockRow[]>([]);
const sortDir = shallowRef<"asc" | "desc">("asc");
const errorText = shallowRef<string | null>(null);

watch(
  () => props.warehouseId,
  async (warehouseId) => {
    const controller = new AbortController();
    onWatcherCleanup(() => controller.abort());
    errorText.value = null;
    try {
      const url = `/api/warehouses/${encodeURIComponent(warehouseId)}/stock`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      rows.value = (await res.json()) as StockRow[];
    } catch (err: unknown) {
      if (!controller.signal.aborted) {
        errorText.value = err instanceof Error ? err.message : "Failed to load stock";
      }
    }
  },
  { immediate: true },
);

const visibleRows = computed(() => {
  const needle = query.value.trim().toLowerCase();
  const filtered = needle
    ? rows.value.filter((r) => r.name.toLowerCase().includes(needle) || r.sku.toLowerCase().includes(needle))
    : rows.value;
  return [...filtered].sort((a, b) => (sortDir.value === "asc" ? a.available - b.available : b.available - a.available));
});
</script>

<template>
  <section class="inventory-panel">
    <input v-model="query" type="search" aria-label="Filter inventory" placeholder="Filter by SKU or name" />
    <p v-if="errorText" role="alert">{{ errorText }}</p>
    <table>
      <thead>
        <tr>
          <th scope="col">SKU</th>
          <th scope="col">Item</th>
          <th scope="col" :aria-sort="sortDir === 'asc' ? 'ascending' : 'descending'">
            <button type="button" @click="sortDir = sortDir === 'asc' ? 'desc' : 'asc'">Available</button>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in visibleRows" :key="row.sku" @click="emit('select', row.sku)">
          <td>{{ row.sku }}</td><td>{{ row.name }}</td><td>{{ row.available }}</td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>.inventory-panel { display: grid; gap: 0.75rem; }</style>
```

## Vue Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Vue modules, use the bundled read-only workspace inspector to inspect `package.json`, `tsconfig.json`, `vite.config.ts`, target `*.vue` files, and Vue architectural gates (`scriptSetupTsTypedPropsEmitsModel`, `onWatcherCleanupAbortController`, `keyedVForAndScopedStyles`, `noVIfWithVForOnSameElementHygiene`) before modifying files:

```console
node .agents/skills/vue/scripts/check-vue.mjs --json
```

*(If loaded from `.cursor/skills/vue` or `.claude/skills/vue`, run the corresponding `scripts/check-vue.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`vue35TsConfigReady`, `targetFilesFound`, `scriptSetupTsTypedPropsEmitsModel`, `onWatcherCleanupAbortController`, `keyedVForAndScopedStyles`, `noVIfWithVForOnSameElementHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `vue35TsConfigReady`, `targetFilesFound`, `scriptSetupTsTypedPropsEmitsModel`, `onWatcherCleanupAbortController`, `keyedVForAndScopedStyles`, or `noVIfWithVForOnSameElementHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Vue manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect Vue SFC `<script setup lang="ts">` contracts, reactive state granularity, watcher cleanup hooks, and `vue-tsc` settings before editing. Run `node .agents/skills/vue/scripts/check-vue.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/vue/scripts/check-vue.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
