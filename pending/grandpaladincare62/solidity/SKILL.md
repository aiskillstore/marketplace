---
name: solidity
description: "Production Solidity 0.8.28 smart-contract engineering enforcing Checks-Effects-Interactions, EIP-712 chain-bound signatures with monotonic nonces, pull-over-push ETH payouts, and Foundry fuzz/invariant verification."
license: MIT
metadata:
  category: "Web3 And Blockchain"
  version: "2.4.0"
---

# Solidity

Production Solidity 0.8.28 smart-contract engineering enforcing Checks-Effects-Interactions, EIP-712 chain-bound signatures with monotonic nonces, pull-over-push ETH payouts, and Foundry fuzz/invariant verification.

## When to Use

Apply this skill when working on tasks involving:

- Writing gas-optimized Solidity 0.8.28 contracts with custom errors, immutable bindings, and NatSpec docs
- Eliminating reentrancy and push-DoS vulnerabilities via Checks-Effects-Interactions and pull-payment withdrawals
- Implementing EIP-712 typed-data signature verification (`DOMAIN_SEPARATOR`, `block.chainid`, per-signer `nonces`)
- Auditing smart contracts for signature malleability (`s`-range check), zero-address `ecrecover`, and replay flaws
- Structuring Foundry (`forge test`) stateless fuzz and stateful invariant suites covering accounting conservation
- Pinning exact pragma compiler versions and explicit storage layouts to keep proxy or immutable deployments deterministic

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-solidity.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/solidity/scripts/check-solidity.mjs --json || node .claude/skills/solidity/scripts/check-solidity.mjs --json || node .cursor/skills/solidity/scripts/check-solidity.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/solidity/scripts/check-solidity.mjs`, `.claude/skills/solidity/scripts/check-solidity.mjs`, or `.cursor/skills/solidity/scripts/check-solidity.mjs`.)*

## Architecture & Implementation Rules

### 1. Checks-Effects-Interactions, Pull Payouts & Gas-Safe Errors
- Pin an exact compiler pragma (`pragma solidity 0.8.28;`) without floating carets so bytecode, optimizer settings, and formal verification artifacts reproduce bit-for-bit across CI and auditors.
- Apply Checks-Effects-Interactions strictly on every state-mutating external function: validate inputs and zero `claimable[msg.sender]` before executing any external `.call{value: amount}("")`.
- Favor pull-over-push settlement (`claimable[recipient] += amount` followed by explicit recipient `withdraw()`) so a reverting malicious receiver contract can never DoS multi-party settlement loops.
- Declare Solidity `error` custom errors instead of verbose `require(..., "string")` messages and replace deprecated `.transfer()` / `.send()` (2300-gas stipend) with checked low-level `.call{value: ...}("")`.

### 2. EIP-712 Replay Protection, Signature Malleability & Foundry Invariants
- Compute EIP-712 `DOMAIN_SEPARATOR` incorporating `block.chainid` and `address(this)` (recomputing dynamically if `block.chainid` changes post-fork) so signatures can never replay across chains or sibling deployments.
- Increment a per-signer `nonces[signer]++` prior to crediting state and enforce `block.timestamp <= deadline` on every off-chain approval payload.
- Guard raw `ecrecover` calls by enforcing lower-half `s` (`uint256(s) <= SECP256K1N_HALF`), `v == 27 || v == 28`, and rejecting `recovered == address(0)` to close signature-malleability and uninitialized-signer attacks.
- Verify conservation invariants (`address(this).balance >= totalClaimable`) with Foundry fuzzing (`runs = 10_000`) and Slither static analysis before deploying to testnet or mainnet.

### 3. Reference Pattern (`contracts/EscrowMilestoneSettlement.sol`)

```solidity
// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

contract EscrowMilestoneSettlement {
    error InvalidSignature();
    error DeadlineExpired();
    error InvalidAmount();
    error InsufficientBacking();
    error NothingToClaim();
    error TransferFailed();

    bytes32 public constant RELEASE_TYPEHASH = keccak256("ReleaseMilestone(address recipient,uint256 amount,uint256 nonce,uint256 deadline)");
    uint256 private constant SECP256K1N_HALF = 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

    address public immutable arbiter;
    uint256 private immutable cachedChainId;
    bytes32 private immutable cachedDomainSeparator;
    uint256 public totalClaimable;
    mapping(address => uint256) public nonces;
    mapping(address => uint256) public claimable;

    event MilestoneReleased(address indexed recipient, uint256 amount, uint256 nonce);
    event Claimed(address indexed recipient, uint256 amount);

    constructor(address arbiter_) payable {
        if (arbiter_ == address(0)) revert InvalidSignature();
        arbiter = arbiter_;
        cachedChainId = block.chainid;
        cachedDomainSeparator = _buildDomainSeparator();
    }

    receive() external payable {}

    function DOMAIN_SEPARATOR() public view returns (bytes32) {
        return block.chainid == cachedChainId ? cachedDomainSeparator : _buildDomainSeparator();
    }

    function _buildDomainSeparator() private view returns (bytes32) {
        return keccak256(abi.encode(
            keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
            keccak256("EscrowMilestoneSettlement"), keccak256("1"), block.chainid, address(this)
        ));
    }

    function releaseWithSig(address recipient, uint256 amount, uint256 deadline, uint8 v, bytes32 r, bytes32 s) external {
        if (recipient == address(0) || amount == 0) revert InvalidAmount();
        if (block.timestamp > deadline) revert DeadlineExpired();
        if (totalClaimable + amount > address(this).balance) revert InsufficientBacking();
        if (uint256(s) > SECP256K1N_HALF || (v != 27 && v != 28)) revert InvalidSignature();
        uint256 currentNonce = nonces[arbiter]++;
        bytes32 structHash = keccak256(abi.encode(RELEASE_TYPEHASH, recipient, amount, currentNonce, deadline));
        address recovered = ecrecover(keccak256(abi.encodePacked("\x19\x01", DOMAIN_SEPARATOR(), structHash)), v, r, s);
        if (recovered == address(0) || recovered != arbiter) revert InvalidSignature();
        claimable[recipient] += amount;
        totalClaimable += amount;
        emit MilestoneReleased(recipient, amount, currentNonce);
    }

    function withdraw() external {
        uint256 amount = claimable[msg.sender];
        if (amount == 0) revert NothingToClaim();
        claimable[msg.sender] = 0;
        totalClaimable -= amount;
        (bool ok, ) = msg.sender.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Claimed(msg.sender, amount);
    }
}
```

## Solidity Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Solidity modules, use the bundled read-only workspace inspector to inspect `foundry.toml`, `remappings.txt`, `hardhat.config.ts`, target `*.sol` files, and Solidity architectural gates (`pinnedPragmaAndForkSafeDomainSeparator`, `secp256k1HalfMalleabilityAndNonceGuard`, `pullPaymentCeiWithdraw`, `noFloatingPragmaOrTransfer2300GasHygiene`) before modifying files:

```console
node .agents/skills/solidity/scripts/check-solidity.mjs --json
```

*(If loaded from `.cursor/skills/solidity` or `.claude/skills/solidity`, run the corresponding `scripts/check-solidity.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`foundrySolidityConfigReady`, `targetFilesFound`, `pinnedPragmaAndForkSafeDomainSeparator`, `secp256k1HalfMalleabilityAndNonceGuard`, `pullPaymentCeiWithdraw`, `noFloatingPragmaOrTransfer2300GasHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `foundrySolidityConfigReady`, `targetFilesFound`, `pinnedPragmaAndForkSafeDomainSeparator`, `secp256k1HalfMalleabilityAndNonceGuard`, `pullPaymentCeiWithdraw`, or `noFloatingPragmaOrTransfer2300GasHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Solidity manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Audit contract pragma pinning, storage layout, signature replay boundaries, and Checks-Effects-Interactions ordering before editing Solidity code. Run `node .agents/skills/solidity/scripts/check-solidity.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/solidity/scripts/check-solidity.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
