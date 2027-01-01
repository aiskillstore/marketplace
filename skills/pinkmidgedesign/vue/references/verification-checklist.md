# Vue — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] All SFCs use `<script setup lang="ts">` with strictly typed `defineProps`, `defineEmits`, and `defineModel` declarations.
- [ ] Async watchers register `AbortController` teardown via `onWatcherCleanup` to prevent stale response races.
- [ ] Every `v-for` loop uses a unique stable `:key` and avoids combining `v-if` on the same node.

## 2. Runtime & Reliability Verification

- [ ] `vue-tsc --noEmit` passes cleanly across all `.vue` templates and composable modules.
- [ ] Rapidly switching `warehouseId` aborts in-flight requests cleanly and renders only the latest warehouse inventory.
- [ ] Sorting and filtering update `aria-sort` and visible table rows without mutating prop references.
