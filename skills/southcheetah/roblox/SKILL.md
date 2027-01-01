---
name: roblox
description: "Production Roblox Luau server engineering enforcing `--!strict` typing, server-authoritative `RemoteEvent` validation, per-player rate limiting, and atomic `DataStoreService:UpdateAsync` saves."
license: MIT
metadata:
  category: "Game Development & Luau"
  version: "2.4.0"
---

# Roblox

Production Roblox Luau server engineering enforcing `--!strict` typing, server-authoritative `RemoteEvent` validation, per-player rate limiting, and atomic `DataStoreService:UpdateAsync` saves.

## When to Use

Apply this skill when working on tasks involving:

- Writing `--!strict` server-authoritative Roblox Luau gameplay services that never trust client state
- Validating `RemoteEvent.OnServerEvent` arguments against runtime type, NaN, range, and rate-limit exploits
- Persisting player inventories safely with `DataStoreService:UpdateAsync`, session locks, and `game:BindToClose`
- Preventing currency duplication bugs, memory leaks on `PlayerRemoving`, and DataStore request-budget throttling

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-roblox.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/roblox/scripts/check-roblox.mjs --json || node .claude/skills/roblox/scripts/check-roblox.mjs --json || node .cursor/skills/roblox/scripts/check-roblox.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/roblox/scripts/check-roblox.mjs`, `.claude/skills/roblox/scripts/check-roblox.mjs`, or `.cursor/skills/roblox/scripts/check-roblox.mjs`.)*

## Architecture & Implementation Rules

### 1. Zero-Trust RemoteEvent Validation & Server Authority
- Treat every `RemoteEvent.OnServerEvent` parameter from clients as hostile: explicitly check `typeof(...)`, reject `NaN` (`val ~= val`), verify finite integer bounds (`math.floor(qty) == qty`), and validate catalog ownership server-side.
- Throttle every player remote endpoint with a server-side per-`UserId` cooldown map and clean up entries on `Players.PlayerRemoving` so exploiters cannot flood server CPU or DataStore queues.
- Annotate all server and shared modules with `--!strict` Luau mode and never accept prices, damage values, or item grants directly from client payloads.

### 2. Atomic DataStore UpdateAsync Persistence & Shutdown Hygiene
- Persist mutable player profiles strictly via `DataStore:UpdateAsync` inside `pcall` retries with exponential backoff rather than blind `SetAsync`, preserving version monotonicity across server hops.
- Attach a per-server session lock (`JobId` + timestamp) inside saved profile metadata and reconcile cleanly on `Players.PlayerRemoving` and `game:BindToClose` before instance shutdown.
- Cache active player profiles in memory during the session and batch writes on periodic autosave intervals plus disconnect instead of calling `UpdateAsync` on every single coin pickup.

### 3. Reference Pattern (`src/server/Services/InventoryAuthorityService.luau`)

```lua
--!strict
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

export type PlayerProfile = {
	Version: number,
	Coins: number,
	Items: { [string]: number },
	LastServerJobId: string,
}

local CATALOG_PRICES: { [string]: number } = { health_potion = 50, iron_pickaxe = 250 }
local profileStore = DataStoreService:GetDataStore("PlayerProfiles_v2")
local purchaseRemote = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild("PurchaseItem") :: RemoteEvent
local profiles: { [number]: PlayerProfile } = {}
local lastRequestAt: { [number]: number } = {}

local function isValidQuantity(value: unknown): boolean
	return typeof(value) == "number" and value == value and value >= 1 and value <= 10 and math.floor(value) == value
end

local function saveProfile(userId: number, snapshot: PlayerProfile): boolean
	local key = "player_" .. tostring(userId)
	local ok = pcall(function()
		profileStore:UpdateAsync(key, function(current: PlayerProfile?): PlayerProfile
			return {
				Version = if current then current.Version + 1 else 1,
				Coins = snapshot.Coins,
				Items = table.clone(snapshot.Items),
				LastServerJobId = game.JobId,
			}
		end)
	end)
	return ok
end

purchaseRemote.OnServerEvent:Connect(function(player: Player, itemId: unknown, rawQty: unknown)
	local now = os.clock()
	if (now - (lastRequestAt[player.UserId] or 0)) < 0.35 then return end
	lastRequestAt[player.UserId] = now
	if typeof(itemId) ~= "string" or not isValidQuantity(rawQty) then return end

	local price = CATALOG_PRICES[itemId]
	local profile = profiles[player.UserId]
	if not price or not profile then return end
	local qty = rawQty :: number
	if profile.Coins < price * qty then return end
	profile.Coins -= price * qty
	profile.Items[itemId] = (profile.Items[itemId] or 0) + qty
end)

Players.PlayerRemoving:Connect(function(player: Player)
	local snapshot = profiles[player.UserId]
	profiles[player.UserId] = nil
	lastRequestAt[player.UserId] = nil
	if snapshot then saveProfile(player.UserId, snapshot) end
end)

game:BindToClose(function()
	for userId, snapshot in pairs(profiles) do
		saveProfile(userId, snapshot)
	end
end)
```

## Roblox Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Roblox modules, use the bundled read-only workspace inspector to inspect `default.project.json`, `selene.toml`, `.luaurc`, target `*.luau, *.lua` files, and Roblox architectural gates (`strictLuauDirectiveAndInputValidation`, `serverAuthoritativeCatalogPricing`, `pcallUpdateAsyncAndBindToCloseFlush`, `noClientTrustedPriceOrSetAsyncOverwriteHygiene`) before modifying files:

```console
node .agents/skills/roblox/scripts/check-roblox.mjs --json
```

*(If loaded from `.cursor/skills/roblox` or `.claude/skills/roblox`, run the corresponding `scripts/check-roblox.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`robloxRojoProjectConfigReady`, `targetFilesFound`, `strictLuauDirectiveAndInputValidation`, `serverAuthoritativeCatalogPricing`, `pcallUpdateAsyncAndBindToCloseFlush`, `noClientTrustedPriceOrSetAsyncOverwriteHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `robloxRojoProjectConfigReady`, `targetFilesFound`, `strictLuauDirectiveAndInputValidation`, `serverAuthoritativeCatalogPricing`, `pcallUpdateAsyncAndBindToCloseFlush`, or `noClientTrustedPriceOrSetAsyncOverwriteHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Roblox manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Audit `RemoteEvent` handlers, `--!strict` type contracts, catalog server authority, and `DataStoreService:UpdateAsync` save lifecycles before adding gameplay mechanics. Run `node .agents/skills/roblox/scripts/check-roblox.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/roblox/scripts/check-roblox.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
