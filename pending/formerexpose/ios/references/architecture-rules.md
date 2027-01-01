# iOS — Detailed Architecture Guide (Swift 6 / SwiftUI / Apple Platforms)

## 1. Swift 6 Strict Concurrency, Actor Isolation & Structured Cancellation

- Enable Swift 6 language mode (or `StrictConcurrency` complete checking) in `Package.swift` and Xcode build settings; annotate UI state models explicitly with `@MainActor` and conform cross-actor DTOs to `Sendable`.
- Drive async view work via SwiftUI `.task(id:)` modifiers rather than detached `Task.detached` fire-and-forget closures so navigation pops cancel in-flight requests automatically.
- Isolate mutable caches, credential refreshers, and SQLite/CoreData writers inside dedicated `actor` types and avoid `@unchecked Sendable` unless guarded by an audited lock.
- Use typed errors (`throws(ProfileError)`) or explicit `LoadState` enums instead of loosely optional booleans (`isLoading`, `errorMessage`, `data`) that permit impossible UI combinations.
- Store bearer tokens and refresh secrets strictly in the iOS Keychain (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`) — never in `UserDefaults`, plists, or unencrypted SwiftData fields.

## 2. SwiftUI Identity Stability, `@Observable` Granularity & Platform Lifecycle

- Prefer Observation (`@Observable` + `@State` ownership) over legacy `ObservableObject` so SwiftUI tracks field-level reads and avoids full-tree invalidation storms.
- Assign stable domain identifiers (`Identifiable`) to `ForEach` rows and never instantiate heavy formatters, `JSONDecoder` instances, or network clients inside `var body: some View`.
- Respect Dynamic Type scaling (`@ScaledMetric`, `.lineLimit(nil)`), Reduce Motion, and explicit `.accessibilityLabel` / `.accessibilityHint` semantics on every custom interactive control.
- Persist and restore scene state through `SceneStorage` / `scenePhase` transitions so app backgrounding flushes pending writes within Apple's background execution window.
- Verify Instruments Allocations, Main Thread Checker, and Thread Sanitizer report zero leaks, zero main-thread disk I/O, and zero data races prior to TestFlight submission.
