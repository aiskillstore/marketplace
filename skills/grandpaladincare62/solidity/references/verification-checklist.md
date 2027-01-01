# Solidity — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Exact pragma (`pragma solidity 0.8.28;`) is pinned with zero floating version carets.
- [ ] `DOMAIN_SEPARATOR()` binds `block.chainid` and `address(this)` and dynamically recomputes after chain forks.
- [ ] Every `ecrecover` path validates `v`, lower-half `s <= SECP256K1N_HALF`, non-zero signer, deadline, and monotonic nonce increment.
- [ ] External value transfers follow pull-payment CEI (`claimable[msg.sender] = 0` before `.call{value: amount}("")`) with custom errors.
- [ ] Foundry config pins optimizer runs, `solc_version`, and fuzz/invariant run counts in `foundry.toml`.

## 2. Runtime & Reliability Verification

- [ ] Foundry reentrancy attacker fixture targeting `withdraw()` fails to drain more than its single credited balance.
- [ ] Replaying an already-executed `releaseWithSig` signature or presenting a malleable high-`s` variant reverts with `InvalidSignature()`.
- [ ] Stateful Foundry invariant tests confirm `address(escrow).balance >= escrow.totalClaimable()` across randomized release and withdrawal sequences.
