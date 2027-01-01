# iOS — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `Package.swift` / Xcode targets compile cleanly under Swift 6 strict concurrency with zero Sendable warnings.
- [ ] All UI-bound `@Observable` stores are `@MainActor`-isolated and receive dependencies via `Sendable` protocols.
- [ ] Privacy manifest (`PrivacyInfo.xcprivacy`) declares every Required Reason API and SecItem access attributes are hardened.

## 2. Runtime & Reliability Verification

- [ ] Swift Testing / XCTest suites verify cancellation during `.task(id:)` transitions, HTTP 401 handling, and decoding errors.
- [ ] Dynamic Type up to Accessibility3 (DynamicTypeSize.accessibility3) and VoiceOver focus order pass without clipped text or unlabeled buttons.
- [ ] Thread Sanitizer and Instruments Leaks report zero data races, retain cycles, or main-thread stalls.
