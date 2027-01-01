---
name: websockets
description: "Production WebSockets server engineering covering strict Origin/ticket upgrade authentication, ping/pong dead-peer eviction, `bufferedAmount` backpressure guards, and clean `1001` shutdown drains."
license: MIT
metadata:
  category: "Real-Time Bidirectional Protocols"
  version: "2.4.0"
---

# WebSockets

Production WebSockets server engineering covering strict Origin/ticket upgrade authentication, ping/pong dead-peer eviction, `bufferedAmount` backpressure guards, and clean `1001` shutdown drains.

## When to Use

Apply this skill when working on tasks involving:

- Hardening RFC 6455 WebSockets HTTP upgrade handshakes with strict `Origin` allowlists and short-lived auth tickets
- Detecting half-open TCP mobile/NAT connections with deterministic server-side `ping`/`pong` liveness sweeps
- Preventing slow-consumer OOM crashes by enforcing per-socket `bufferedAmount` caps and `maxPayload` frame limits
- Enforcing per-connection inbound message rate limits and structured close codes (`1001`, `1008`, `1009`)
- Managing room subscriptions and clean socket deregistration without memory leaks across reconnect storms
- Implementing staggered jittered client reconnection and graceful `1001 Going Away` rolling deploy drains

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-websockets.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/websockets/scripts/check-websockets.mjs --json || node .claude/skills/websockets/scripts/check-websockets.mjs --json || node .cursor/skills/websockets/scripts/check-websockets.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/websockets/scripts/check-websockets.mjs`, `.claude/skills/websockets/scripts/check-websockets.mjs`, or `.cursor/skills/websockets/scripts/check-websockets.mjs`.)*

## Architecture & Implementation Rules

### 1. Upgrade Handshake Security, Origin Allowlists & Frame Size Limits
- Validate the HTTP `Origin` header against an explicit allowlist during `upgrade` to stop Cross-Site WebSockets Hijacking (CSWSH), because browsers do not enforce CORS on WebSockets upgrades.
- Authenticate WebSockets upgrades using short-lived, single-use opaque tickets or validated session cookies during the HTTP upgrade before allocating socket state; never put long-lived bearer JWTs in query strings that leak into access logs.
- Configure strict `maxPayload` frame ceilings (e.g., `65536` bytes) and reject oversized or schema-invalid messages immediately with close code `1009` (Message Too Big) or `1008` (Policy Violation).
- Apply a per-connection sliding-window or leaky-bucket message rate limiter so a single noisy client cannot starve broadcast fanout loops.

### 2. Ping/Pong Liveness Sweeps, Backpressure Eviction & Graceful Drain
- Run a server-side heartbeat interval that sends WebSockets `ping` frames and forcefully terminates (`terminate()`) any peer that fails to respond with `pong` within one heartbeat cycle.
- Check `socket.bufferedAmount` before every `send()`; if a slow consumer exceeds `maxBufferedBytes`, skip queuing more frames and close the stalled socket (`1008`) to protect process memory.
- Unregister sockets from every room `Set` inside both `close` and `error` listeners so disconnected clients never retain references in memory.
- During `SIGTERM` rolling deploys, stop accepting new upgrades, broadcast or issue close frame `1001` (`Going Away`), and stagger client reconnect backoff with jitter to prevent thundering herds.

### 3. Reference Pattern (`src/realtime/wsConnectionHub.ts`)

```typescript
export interface WsSocketLike {
  readonly readyState: number;
  readonly bufferedAmount: number;
  send(data: string): void;
  ping(): void;
  close(code: number, reason: string): void;
  terminate(): void;
}

export interface HubConfig {
  readonly allowedOrigins: ReadonlySet<string>;
  readonly maxPayload: number;
  readonly maxBufferedBytes: number;
  readonly maxMsgsPerWindow: number;
}

interface PeerState { readonly socket: WsSocketLike; readonly rooms: Set<string>; alive: boolean; windowCount: number; }

export class WsConnectionHub {
  private readonly peers = new Map<string, PeerState>();
  private readonly rooms = new Map<string, Set<string>>();
  constructor(private readonly cfg: HubConfig) {}

  validateUpgradeOrigin(originHeader: string | undefined): boolean {
    return typeof originHeader === 'string' && this.cfg.allowedOrigins.has(originHeader);
  }
  register(peerId: string, socket: WsSocketLike, initialRoom: string): void {
    this.peers.set(peerId, { socket, rooms: new Set([initialRoom]), alive: true, windowCount: 0 });
    const members = this.rooms.get(initialRoom) ?? new Set<string>();
    members.add(peerId);
    this.rooms.set(initialRoom, members);
  }
  markPong(peerId: string): void { const peer = this.peers.get(peerId); if (peer) peer.alive = true; }
  handleInbound(peerId: string, rawPayload: string): boolean {
    const peer = this.peers.get(peerId);
    if (!peer) return false;
    if (Buffer.byteLength(rawPayload, 'utf8') > this.cfg.maxPayload) { peer.socket.close(1009, 'payload_too_large'); this.remove(peerId); return false; }
    peer.windowCount += 1;
    if (peer.windowCount > this.cfg.maxMsgsPerWindow) { peer.socket.close(1008, 'rate_limit_exceeded'); this.remove(peerId); return false; }
    return true;
  }
  broadcastRoom(room: string, frame: string): number {
    let delivered = 0;
    for (const peerId of Array.from(this.rooms.get(room) ?? [])) {
      const peer = this.peers.get(peerId);
      if (!peer || peer.socket.readyState !== 1) { this.remove(peerId); continue; }
      if (peer.socket.bufferedAmount > this.cfg.maxBufferedBytes) { peer.socket.close(1008, 'slow_consumer_backpressure'); this.remove(peerId); continue; }
      peer.socket.send(frame); delivered += 1;
    }
    return delivered;
  }
  sweepHeartbeats(): number {
    let evicted = 0;
    for (const [peerId, peer] of Array.from(this.peers.entries())) {
      peer.windowCount = 0;
      if (!peer.alive) { peer.socket.terminate(); this.remove(peerId); evicted += 1; continue; }
      peer.alive = false; peer.socket.ping();
    }
    return evicted;
  }
  remove(peerId: string): void {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    for (const room of peer.rooms) { const m = this.rooms.get(room); m?.delete(peerId); if (m?.size === 0) this.rooms.delete(room); }
    this.peers.delete(peerId);
  }
}
```

## WebSockets Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing WebSockets modules, use the bundled read-only workspace inspector to inspect `package.json`, `tsconfig.json`, target `*.ts, *.js, *.mjs` files, and WebSockets architectural gates (`originAllowlistAndMaxPayload1009`, `bufferedAmountBackpressureEviction`, `pingPongHeartbeatSweepAndEmptyRoomCleanup`, `noWildcardOriginAcceptInWebSocketUpgradeHygiene`) before modifying files:

```console
node .agents/skills/websockets/scripts/check-websockets.mjs --json
```

*(If loaded from `.cursor/skills/websockets` or `.claude/skills/websockets`, run the corresponding `scripts/check-websockets.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`websocketsHubConfigReady`, `targetFilesFound`, `originAllowlistAndMaxPayload1009`, `bufferedAmountBackpressureEviction`, `pingPongHeartbeatSweepAndEmptyRoomCleanup`, `noWildcardOriginAcceptInWebSocketUpgradeHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `websocketsHubConfigReady`, `targetFilesFound`, `originAllowlistAndMaxPayload1009`, `bufferedAmountBackpressureEviction`, `pingPongHeartbeatSweepAndEmptyRoomCleanup`, or `noWildcardOriginAcceptInWebSocketUpgradeHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved WebSockets manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect WebSockets upgrade handlers, `Origin` validation, reverse-proxy idle timeouts, and room fanout maps before adding real-time channels. Run `node .agents/skills/websockets/scripts/check-websockets.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/websockets/scripts/check-websockets.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
