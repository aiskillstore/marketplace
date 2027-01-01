# Roblox — Detailed Architecture Guide (Roblox Luau / --!strict Server Authority, RemoteEvent Validation & UpdateAsync)

## 1. Zero-Trust RemoteEvent Validation & Server Authority

- Treat every `RemoteEvent.OnServerEvent` parameter from clients as hostile: explicitly check `typeof(...)`, reject `NaN` (`val ~= val`), verify finite integer bounds (`math.floor(qty) == qty`), and validate catalog ownership server-side.
- Throttle every player remote endpoint with a server-side per-`UserId` cooldown map and clean up entries on `Players.PlayerRemoving` so exploiters cannot flood server CPU or DataStore queues.
- Annotate all server and shared modules with `--!strict` Luau mode and never accept prices, damage values, or item grants directly from client payloads.
- Keep authoritative currency ledgers, loot tables, and cooldown timestamps exclusively under `ServerStorage` / `ServerScriptService`, exposing read-only replicas to clients.
- Guard every `RemoteFunction` against client-side yield deadlocks by preferring unidirectional `RemoteEvent` state replication from server to client.

## 2. Atomic DataStore UpdateAsync Persistence & Shutdown Hygiene

- Persist mutable player profiles strictly via `DataStore:UpdateAsync` inside `pcall` retries with exponential backoff rather than blind `SetAsync`, preserving version monotonicity across server hops.
- Attach a per-server session lock (`JobId` + timestamp) inside saved profile metadata and reconcile cleanly on `Players.PlayerRemoving` and `game:BindToClose` before instance shutdown.
- Cache active player profiles in memory during the session and batch writes on periodic autosave intervals plus disconnect instead of calling `UpdateAsync` on every single coin pickup.
- Reserve a safe `BindToClose` flush window (within Roblox's 30-second shutdown cap) using parallel `task.spawn` saves tracked by a completion counter.
- Keep `Studio` test runs isolated with a versioned DataStore key prefix so playtest edits never corrupt live production player schemas.
