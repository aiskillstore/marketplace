# Turso — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Embedded replicas configure explicit `localPath`, TLS `syncUrl` (`libsql://` or `https://`), `authToken`, and bounded `syncInterval`.
- [ ] Every worker process owns an isolated local replica file path and enables `encryptionKey` on shared host storage.
- [ ] All SQL statements pass inputs strictly via named or positional `args` placeholders with zero string interpolation.
- [ ] Multi-statement writes execute atomically via `client.batch(..., 'write')` or `try/catch/finally` guarded `client.transaction('write')`.
- [ ] Graceful shutdown hooks invoke `client.close()` after draining active requests.

## 2. Runtime & Reliability Verification

- [ ] Cold boot runs `bootstrap()` (`await client.sync()`) successfully and serves local reads without remote RTTs.
- [ ] Quota-exceeding `recordUsageAtomic` calls roll back the entire batch atomically so no orphan `usage_events` row persists.
- [ ] Read-your-writes test confirms `ensureReadFreshness(minFrameNo)` surfaces immediately committed writes from the primary.
