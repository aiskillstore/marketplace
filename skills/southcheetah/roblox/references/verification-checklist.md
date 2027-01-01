# Roblox — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every server Luau module begins with `--!strict` and validates all `OnServerEvent` inputs for type, `NaN`, integer integrity, and rate limits.
- [ ] Item pricing and inventory mutations execute solely against server-owned `CATALOG_PRICES` and in-memory `profiles`.
- [ ] Player persistence uses `DataStoreService:UpdateAsync` inside `pcall` with cleanup on `PlayerRemoving` and flush in `game:BindToClose`.

## 2. Runtime & Reliability Verification

- [ ] Exploit simulation firing negative, fractional, `NaN`, or rapid-fire `PurchaseItem` events mutates zero balances or item counts.
- [ ] Disconnecting a player releases both `profiles[userId]` and `lastRequestAt[userId]` entries and increments saved `Version`.
- [ ] Server shutdown triggers `BindToClose` persistence cleanly within Roblox's shutdown budget.
