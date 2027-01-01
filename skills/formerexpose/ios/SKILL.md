---
name: ios
description: "Production iOS native engineering patterns for Swift 6 strict concurrency, actor isolation, @Observable SwiftUI state, structured cancellation, and Keychain-safe networking."
license: MIT
metadata:
  category: "Apple iOS Native"
  version: "2.4.0"
---

# iOS

Production iOS native engineering patterns for Swift 6 strict concurrency, actor isolation, @Observable SwiftUI state, structured cancellation, and Keychain-safe networking.

## When to Use

Apply this skill when working on tasks involving:

- Building SwiftUI features with Swift 6 strict concurrency (`-strict-concurrency=complete`) and `@Observable` stores
- Eliminating data races, retain cycles, and MainActor starvation across async iOS networking and persistence layers
- Designing `Package.swift` modular feature targets, Sendable domain models, and deterministic XCTest / Swift Testing suites
- Auditing Dynamic Type, VoiceOver accessibility, background lifecycle handling, and Keychain credential storage

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-ios.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/ios/scripts/check-ios.mjs --json || node .claude/skills/ios/scripts/check-ios.mjs --json || node .cursor/skills/ios/scripts/check-ios.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/ios/scripts/check-ios.mjs`, `.claude/skills/ios/scripts/check-ios.mjs`, or `.cursor/skills/ios/scripts/check-ios.mjs`.)*

## Architecture & Implementation Rules

### 1. Swift 6 Strict Concurrency, Actor Isolation & Structured Cancellation
- Enable Swift 6 language mode (or `StrictConcurrency` complete checking) in `Package.swift` and Xcode build settings; annotate UI state models explicitly with `@MainActor` and conform cross-actor DTOs to `Sendable`.
- Drive async view work via SwiftUI `.task(id:)` modifiers rather than detached `Task.detached` fire-and-forget closures so navigation pops cancel in-flight requests automatically.
- Isolate mutable caches, credential refreshers, and SQLite/CoreData writers inside dedicated `actor` types and avoid `@unchecked Sendable` unless guarded by an audited lock.

### 2. SwiftUI Identity Stability, `@Observable` Granularity & Platform Lifecycle
- Prefer Observation (`@Observable` + `@State` ownership) over legacy `ObservableObject` so SwiftUI tracks field-level reads and avoids full-tree invalidation storms.
- Assign stable domain identifiers (`Identifiable`) to `ForEach` rows and never instantiate heavy formatters, `JSONDecoder` instances, or network clients inside `var body: some View`.
- Respect Dynamic Type scaling (`@ScaledMetric`, `.lineLimit(nil)`), Reduce Motion, and explicit `.accessibilityLabel` / `.accessibilityHint` semantics on every custom interactive control.

### 3. Reference Pattern (`Sources/AppFeatures/AccountProfileStore.swift`)

```swift
import Foundation
import Observation
import SwiftUI

public struct AccountProfile: Sendable, Equatable, Decodable {
    public let id: UUID
    public let displayName: String
    public let planTier: String
}

public enum ProfileLoadError: Error, Sendable, Equatable {
    case unauthorized
    case transportFailed
    case decodingFailed
    case httpStatus(Int)
}

public protocol ProfileFetching: Sendable {
    func fetchProfile(accountID: UUID) async throws(ProfileLoadError) -> AccountProfile
}

public actor URLSessionProfileClient: ProfileFetching {
    private let session: URLSession
    private let baseURL: URL
    private let tokenProvider: @Sendable () async -> String?
    private let decoder: JSONDecoder

    public init(
        baseURL: URL,
        session: URLSession = .shared,
        tokenProvider: @escaping @Sendable () async -> String?
    ) {
        self.baseURL = baseURL
        self.session = session
        self.tokenProvider = tokenProvider
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        self.decoder = decoder
    }

    public func fetchProfile(accountID: UUID) async throws(ProfileLoadError) -> AccountProfile {
        var request = URLRequest(url: baseURL.appending(path: "v1/accounts/\(accountID.uuidString)"))
        request.timeoutInterval = 12
        request.setValue("application/json", forHTTPHeaderField: "Accept")

        guard let bearer = await tokenProvider(), !bearer.isEmpty else {
            throw .unauthorized
        }
        request.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization")

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw .transportFailed
        }

        guard let http = response as? HTTPURLResponse else {
            throw .transportFailed
        }
        guard (200..<300).contains(http.statusCode) else {
            if http.statusCode == 401 { throw .unauthorized }
            throw .httpStatus(http.statusCode)
        }

        do {
            return try decoder.decode(AccountProfile.self, from: data)
        } catch {
            throw .decodingFailed
        }
    }
}

@MainActor
@Observable
public final class AccountProfileStore {
    public enum Phase: Equatable {
        case idle
        case loading
        case loaded(AccountProfile)
        case failed(ProfileLoadError)
    }

    public private(set) var phase: Phase = .idle
    private let client: any ProfileFetching

    public init(client: any ProfileFetching) {
        self.client = client
    }

    public func load(accountID: UUID) async {
        phase = .loading
        do {
            let profile = try await client.fetchProfile(accountID: accountID)
            guard !Task.isCancelled else { return }
            phase = .loaded(profile)
        } catch {
            guard !Task.isCancelled else { return }
            phase = .failed(error)
        }
    }
}

public struct AccountProfileCard: View {
    let accountID: UUID
    @State private var store: AccountProfileStore

    public init(accountID: UUID, client: any ProfileFetching) {
        self.accountID = accountID
        _store = State(initialValue: AccountProfileStore(client: client))
    }

    public var body: some View {
        Group {
            switch store.phase {
            case .idle, .loading:
                ProgressView("Loading account")
            case .loaded(let profile):
                VStack(alignment: .leading, spacing: 6) {
                    Text(profile.displayName)
                        .font(.headline)
                    Text(profile.planTier)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                .accessibilityElement(children: .combine)
            case .failed:
                ContentUnavailableView(
                    "Profile unavailable",
                    systemImage: "exclamationmark.triangle",
                    description: Text("Check network connectivity and retry.")
                )
            }
        }
        .task(id: accountID) {
            await store.load(accountID: accountID)
        }
    }
}
```

## iOS Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing iOS modules, use the bundled read-only workspace inspector to inspect `Package.swift`, `PrivacyInfo.xcprivacy`, `Info.plist`, target `*.swift` files, and iOS architectural gates (`sendableProtocolAndModels`, `actorIsolatedNetworkClient`, `mainActorObservableStore`, `noUncheckedSendableOrDetachedTaskHygiene`) before modifying files:

```console
node .agents/skills/ios/scripts/check-ios.mjs --json
```

*(If loaded from `.cursor/skills/ios` or `.claude/skills/ios`, run the corresponding `scripts/check-ios.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`swiftPackageAndPrivacyReady`, `targetFilesFound`, `sendableProtocolAndModels`, `actorIsolatedNetworkClient`, `mainActorObservableStore`, `noUncheckedSendableOrDetachedTaskHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `swiftPackageAndPrivacyReady`, `targetFilesFound`, `sendableProtocolAndModels`, `actorIsolatedNetworkClient`, `mainActorObservableStore`, or `noUncheckedSendableOrDetachedTaskHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved iOS manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect `Package.swift`, Xcode concurrency build flags, actor isolation boundaries, and SwiftUI state ownership before editing. Run `node .agents/skills/ios/scripts/check-ios.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/ios/scripts/check-ios.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
