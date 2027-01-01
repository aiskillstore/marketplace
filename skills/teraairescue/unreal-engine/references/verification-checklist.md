# Unreal Engine — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Subsystem overrides `ShouldCreateSubsystem()` to exclude dedicated servers and editor preview worlds when visual-only.
- [ ] All heavy assets use `TSoftObjectPtr<T>` loaded via `FStreamableManager::RequestAsyncLoad` with `TWeakObjectPtr` callback guards.
- [ ] `Deinitialize()` iterates `ActiveHandles`, calls `ReleaseHandle()` on every entry, and empties the map cleanly.

## 2. Runtime & Reliability Verification

- [ ] Unreal Insights trace confirms zero synchronous `StaticLoadObject` game-thread hitches when streaming new world zones.
- [ ] Stopping PIE mid-async-load executes cleanly with zero use-after-free crashes or dangling lambda captures.
- [ ] Calling `ReleaseMesh` followed by `obj gc` releases unreferenced `UStaticMesh` assets from `stat memory`.
