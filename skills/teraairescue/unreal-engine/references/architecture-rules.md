# Unreal Engine — Detailed Architecture Guide (C++ / Unreal Engine 5.5, UWorldSubsystem, FStreamableManager & TSoftObjectPtr Streaming)

## 1. Soft-Reference Asset Discipline & Async Streaming Handles

- Reference heavy meshes, textures, and DataAssets through `TSoftObjectPtr<T>` or `FPrimaryAssetId` rather than hard `UPROPERTY()` pointers so loading one blueprint does not pull gigabytes into memory synchronously.
- Load soft assets asynchronously via `UAssetManager::GetStreamableManager().RequestAsyncLoad(...)` and retain the returned `TSharedPtr<FStreamableHandle>` strictly as long as the subsystem needs the asset resident.
- Bind completion delegates using `TWeakObjectPtr<ThisClass>` (never raw `this`) so world transitions or PIE stop events occurring mid-load never invoke callbacks on destroyed subsystems.
- Release every tracked `FStreamableHandle` inside `UWorldSubsystem::Deinitialize()` by calling `Handle->ReleaseHandle()` and clearing handle maps so unloaded assets return to the GC pool cleanly.
- Audit Reference Viewer and Size Map in Unreal Editor before every milestone to catch accidental hard references from HUD or PlayerController blueprints.

## 2. Subsystem Architecture, Module Boundaries & UE 5.5 Profiling

- Choose the exact Engine Subsystem lifetime (`UGameInstanceSubsystem`, `UWorldSubsystem`, `ULocalPlayerSubsystem`) and gate activation via `ShouldCreateSubsystem()` so dedicated servers skip client-only rendering subsystems.
- Keep gameplay module `.Build.cs` dependency graphs acyclic and avoid including monolithic `Engine.h` headers inside public `.h` files to preserve fast Incremental UnrealBuildTool link times.
- Instrument streaming stalls, Nanite cluster overdraw, and Lumen scene update cost with `TRACE_CPUPROFILER_EVENT_SCOPE` and Unreal Insights `.utrace` captures.
- Avoid `LoadSynchronous()` anywhere on the game thread after initial map load; if a fallback mesh is required immediately, pre-warm a tiny proxy asset during level startup.
- Verify World Partition cell streaming under target memory budgets with `stat streaming`, `stat memory`, and `obj list class=StaticMesh`.
