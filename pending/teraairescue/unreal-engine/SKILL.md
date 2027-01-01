---
name: unreal-engine
description: "Production Unreal Engine 5.5 architecture covering `UWorldSubsystem` lifecycle orchestration, hitch-free `FStreamableManager` async asset loading, `TSoftObjectPtr` memory budgets, and Lumen/Nanite profiling."
license: MIT
metadata:
  category: "Engine Subsystems & Rendering"
  version: "2.4.0"
---

# Unreal Engine

Production Unreal Engine 5.5 architecture covering `UWorldSubsystem` lifecycle orchestration, hitch-free `FStreamableManager` async asset loading, `TSoftObjectPtr` memory budgets, and Lumen/Nanite profiling.

## When to Use

Apply this skill when working on tasks involving:

- Architecting world-scoped services with `UWorldSubsystem` instead of monolithic `GameMode` or singleton managers
- Eliminating frame hitches caused by synchronous `LoadSynchronous()` calls using `FStreamableManager` and `TSoftObjectPtr`
- Managing `FStreamableHandle` lifetimes cleanly across World Partition level streaming and `Deinitialize()` teardown
- Auditing UE 5.5 asset reference graphs, hard-reference memory bloat, and Unreal Insights CPU/GPU frame budgets

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-unreal-engine.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/unreal-engine/scripts/check-unreal-engine.mjs --json || node .claude/skills/unreal-engine/scripts/check-unreal-engine.mjs --json || node .cursor/skills/unreal-engine/scripts/check-unreal-engine.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/unreal-engine/scripts/check-unreal-engine.mjs`, `.claude/skills/unreal-engine/scripts/check-unreal-engine.mjs`, or `.cursor/skills/unreal-engine/scripts/check-unreal-engine.mjs`.)*

## Architecture & Implementation Rules

### 1. Soft-Reference Asset Discipline & Async Streaming Handles
- Reference heavy meshes, textures, and DataAssets through `TSoftObjectPtr<T>` or `FPrimaryAssetId` rather than hard `UPROPERTY()` pointers so loading one blueprint does not pull gigabytes into memory synchronously.
- Load soft assets asynchronously via `UAssetManager::GetStreamableManager().RequestAsyncLoad(...)` and retain the returned `TSharedPtr<FStreamableHandle>` strictly as long as the subsystem needs the asset resident.
- Bind completion delegates using `TWeakObjectPtr<ThisClass>` (never raw `this`) so world transitions or PIE stop events occurring mid-load never invoke callbacks on destroyed subsystems.

### 2. Subsystem Architecture, Module Boundaries & UE 5.5 Profiling
- Choose the exact Engine Subsystem lifetime (`UGameInstanceSubsystem`, `UWorldSubsystem`, `ULocalPlayerSubsystem`) and gate activation via `ShouldCreateSubsystem()` so dedicated servers skip client-only rendering subsystems.
- Keep gameplay module `.Build.cs` dependency graphs acyclic and avoid including monolithic `Engine.h` headers inside public `.h` files to preserve fast Incremental UnrealBuildTool link times.
- Instrument streaming stalls, Nanite cluster overdraw, and Lumen scene update cost with `TRACE_CPUPROFILER_EVENT_SCOPE` and Unreal Insights `.utrace` captures.

### 3. Reference Pattern (`Source/WorldStreaming/Private/AssetStreamingSubsystem.cpp`)

```cpp
#include "AssetStreamingSubsystem.h"
#include "Engine/AssetManager.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"

bool UAssetStreamingSubsystem::ShouldCreateSubsystem(UObject* Outer) const
{
    const UWorld* World = Cast<UWorld>(Outer);
    return World != nullptr && World->IsGameWorld() && !IsRunningDedicatedServer();
}

void UAssetStreamingSubsystem::RequestMeshAsync(
    const TSoftObjectPtr<UStaticMesh>& SoftMesh,
    TFunction<void(UStaticMesh*)> OnLoaded)
{
    if (SoftMesh.IsNull())
    {
        if (OnLoaded) { OnLoaded(nullptr); }
        return;
    }

    if (UStaticMesh* LoadedNow = SoftMesh.Get())
    {
        if (OnLoaded) { OnLoaded(LoadedNow); }
        return;
    }

    const FSoftObjectPath AssetPath = SoftMesh.ToSoftObjectPath();
    TWeakObjectPtr<UAssetStreamingSubsystem> WeakSelf(this);
    FStreamableManager& Streamable = UAssetManager::GetStreamableManager();

    TSharedPtr<FStreamableHandle> Handle = Streamable.RequestAsyncLoad(
        AssetPath,
        FStreamableDelegate::CreateLambda([WeakSelf, SoftMesh, OnLoaded = MoveTemp(OnLoaded)]()
        {
            if (!WeakSelf.IsValid()) { return; }
            if (OnLoaded) { OnLoaded(SoftMesh.Get()); }
        }),
        FStreamableManager::DefaultAsyncLoadPriority);

    if (Handle.IsValid())
    {
        ActiveHandles.Add(AssetPath, Handle);
    }
}

void UAssetStreamingSubsystem::ReleaseMesh(const FSoftObjectPath& AssetPath)
{
    if (TSharedPtr<FStreamableHandle> Handle; ActiveHandles.RemoveAndCopyValue(AssetPath, Handle) && Handle.IsValid())
    {
        Handle->ReleaseHandle();
    }
}

void UAssetStreamingSubsystem::Deinitialize()
{
    for (TPair<FSoftObjectPath, TSharedPtr<FStreamableHandle>>& Pair : ActiveHandles)
    {
        if (Pair.Value.IsValid()) { Pair.Value->ReleaseHandle(); }
    }
    ActiveHandles.Empty();
    Super::Deinitialize();
}
```

## Unreal Engine Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Unreal Engine modules, use the bundled read-only workspace inspector to inspect `Config/DefaultEngine.ini`, `WorldStreaming.uproject`, `Source/WorldStreaming/WorldStreaming.Build.cs`, target `*.cpp, *.h` files, and Unreal Engine architectural gates (`shouldCreateSubsystemGameWorldGuard`, `softObjectPtrAndAsyncStreamableHandle`, `deinitializeReleaseHandlesAndEmpty`, `noSynchronousLoadSynchronousOnGameThreadHygiene`) before modifying files:

```console
node .agents/skills/unreal-engine/scripts/check-unreal-engine.mjs --json
```

*(If loaded from `.cursor/skills/unreal-engine` or `.claude/skills/unreal-engine`, run the corresponding `scripts/check-unreal-engine.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`unrealEngine55SubsystemConfigReady`, `targetFilesFound`, `shouldCreateSubsystemGameWorldGuard`, `softObjectPtrAndAsyncStreamableHandle`, `deinitializeReleaseHandlesAndEmpty`, `noSynchronousLoadSynchronousOnGameThreadHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `unrealEngine55SubsystemConfigReady`, `targetFilesFound`, `shouldCreateSubsystemGameWorldGuard`, `softObjectPtrAndAsyncStreamableHandle`, `deinitializeReleaseHandlesAndEmpty`, or `noSynchronousLoadSynchronousOnGameThreadHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Unreal Engine manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect `.uproject` plugin targets, `UAssetManager` configuration, and subsystem lifetimes before introducing UE 5.5 streaming services. Run `node .agents/skills/unreal-engine/scripts/check-unreal-engine.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/unreal-engine/scripts/check-unreal-engine.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
