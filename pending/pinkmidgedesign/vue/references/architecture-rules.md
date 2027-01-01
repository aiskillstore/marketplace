# Vue — Detailed Architecture Guide (Vue 3.5 SFC / `<script setup lang="ts">`, Reactive Props Destructure & `onWatcherCleanup`)

## 1. Strict Composition API Typing & Fine-Grained Reactivity

- Author every component with `<script setup lang="ts">` using type-based `defineProps<Props>()`, `defineEmits<Emits>()`, and `defineModel<T>()` for full IDE and `vue-tsc` verification.
- Prefer pure `computed()` properties for derived filtering and sorting over imperative `watch` hooks that mutate secondary refs.
- Use `shallowRef()` for large immutable API lists or third-party class instances so Vue does not pay deep proxy traversal overhead on every item.
- Never mutate props directly inside child components; communicate changes through typed emits or explicit `defineModel` two-way bindings.
- Always pair `v-for` loops with stable primitive `:key` identifiers and never combine `v-if` and `v-for` on the same element.

## 2. Race-Safe Watchers, Composable Teardown & Scoped Templates

- Register an `AbortController` inside `onWatcherCleanup()` whenever an async `watch` or `watchEffect` triggers network work so superseded fetches abort immediately.
- Ensure custom `use*` composables clean up event listeners, `ResizeObserver`s, and timers via `onScopeDispose` or `onUnmounted`.
- Keep template styling isolated via `<style scoped>` (or CSS Modules) and bind semantic ARIA attributes such as `aria-sort` on interactive data views.
- Run `vue-tsc --noEmit` in CI alongside unit tests to catch template binding typos and mismatched prop contracts across SFC boundaries.
- Lazy-load heavyweight route views and modal panels via `defineAsyncComponent` to keep initial application hydration lean.
