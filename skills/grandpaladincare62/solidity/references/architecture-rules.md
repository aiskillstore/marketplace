# Solidity — Detailed Architecture Guide (Solidity 0.8.28 / CEI Reentrancy Hardening, EIP-712 Permits, Custom Errors & Pull Payments)

## 1. Checks-Effects-Interactions, Pull Payouts & Gas-Safe Errors

- Pin an exact compiler pragma (`pragma solidity 0.8.28;`) without floating carets so bytecode, optimizer settings, and formal verification artifacts reproduce bit-for-bit across CI and auditors.
- Apply Checks-Effects-Interactions strictly on every state-mutating external function: validate inputs and zero `claimable[msg.sender]` before executing any external `.call{value: amount}("")`.
- Favor pull-over-push settlement (`claimable[recipient] += amount` followed by explicit recipient `withdraw()`) so a reverting malicious receiver contract can never DoS multi-party settlement loops.
- Declare Solidity `error` custom errors instead of verbose `require(..., "string")` messages and replace deprecated `.transfer()` / `.send()` (2300-gas stipend) with checked low-level `.call{value: ...}("")`.
- Mark deployment-fixed parameters (`escrowAdmin`, `DOMAIN_SEPARATOR` components) as `immutable` to read from bytecode rather than cold `SLOAD` slots (~2,100 gas saved per read).
- Pack related narrow storage slots (`uint64 deadline`, `bool settled`) intentionally and avoid unbounded array loops inside on-chain settlement functions.
- Emit indexed events on every state transition (funding, milestone approval, withdrawal) so off-chain indexers reconstruct contract balances without archive-node tracing.

## 2. EIP-712 Replay Protection, Signature Malleability & Foundry Invariants

- Compute EIP-712 `DOMAIN_SEPARATOR` incorporating `block.chainid` and `address(this)` (recomputing dynamically if `block.chainid` changes post-fork) so signatures can never replay across chains or sibling deployments.
- Increment a per-signer `nonces[signer]++` prior to crediting state and enforce `block.timestamp <= deadline` on every off-chain approval payload.
- Guard raw `ecrecover` calls by enforcing lower-half `s` (`uint256(s) <= SECP256K1N_HALF`), `v == 27 || v == 28`, and rejecting `recovered == address(0)` to close signature-malleability and uninitialized-signer attacks.
- Verify conservation invariants (`address(this).balance >= totalClaimable`) with Foundry fuzzing (`runs = 10_000`) and Slither static analysis before deploying to testnet or mainnet.
- Wrap ERC-20 token transfers with `SafeERC20` when interacting with non-standard tokens (missing boolean return values or fee-on-transfer mechanics) and measure actual balance deltas.
- Gate privileged administrative changes behind a timelock + multisig rather than a single EOA key, and document trust assumptions cleanly using NatSpec `@notice` and `@dev` tags.
- Keep `unchecked { ... }` blocks narrowly scoped strictly to proven non-overflowing loop counters after explicit bounds checks.
