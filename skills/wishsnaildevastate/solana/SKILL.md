---
name: solana
description: "Production native Solana program engineering covering strict account-owner/signer validation, canonical PDA bump derivation, checked u64 lamport arithmetic, SPL Token2022 CPIs, and compute-unit discipline."
license: MIT
metadata:
  category: "Web3 And Blockchain"
  version: "2.4.0"
---

# Solana

Production native Solana program engineering covering strict account-owner/signer validation, canonical PDA bump derivation, checked u64 lamport arithmetic, SPL Token2022 CPIs, and compute-unit discipline.

## When to Use

Apply this skill when working on tasks involving:

- Writing native Rust Solana on-chain programs using `solana_program` account iterators and CPI invocations
- Preventing missing-signer, arbitrary-CPI, account-substitution, and PDA-seed-collision vulnerabilities
- Deriving deterministic Program Derived Addresses (`find_program_address`) with canonical bump persistence
- Executing SPL Tokens and Token2022 `transfer_checked` CPIs signed by vault PDAs via `invoke_signed`
- Optimizing Solana transaction landing with explicit `ComputeBudgetInstruction` unit limits and priority fees
- Auditing rent-exempt account allocation, zero-copy deserialization bounds, and safe account-closing zeroization

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-solana.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/solana/scripts/check-solana.mjs --json || node .claude/skills/solana/scripts/check-solana.mjs --json || node .cursor/skills/solana/scripts/check-solana.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/solana/scripts/check-solana.mjs`, `.claude/skills/solana/scripts/check-solana.mjs`, or `.cursor/skills/solana/scripts/check-solana.mjs`.)*

## Architecture & Implementation Rules

### 1. Exhaustive Account Validation, Canonical PDAs & Checked Arithmetic
- Verify `account.is_signer`, `account.is_writable`, `account.owner == expected_program_id`, and `account.key == &expected_pda` explicitly on every instruction account; never assume caller-supplied accounts belong to your program.
- Derive Program Derived Addresses with `Pubkey::find_program_address` (or verify stored canonical bumps via `create_program_address`) and include domain-separator prefixes plus user pubkeys in seeds to prevent cross-vault collisions.
- Perform every lamport and vault balance mutation with `checked_add`, `checked_sub`, and `checked_mul` (returning `ProgramError::ArithmeticOverflow`) and enable `overflow-checks = true` in release `Cargo.toml` profiles.
- Verify the target CPI program account key (`*token_program.key == spl_token_2022::id()`) before calling `invoke` or `invoke_signed` to eliminate arbitrary-program substitution attacks.

### 2. Compute Budget Discipline, Transaction Reliability & Rent Hygiene
- Simulate transactions against RPC (`simulateTransaction`) to measure exact compute unit consumption and prepend tight `SetComputeUnitLimit` + dynamic `SetComputeUnitPrice` instructions before broadcast.
- Keep instruction account structs flat and avoid heap-heavy `Vec`/`String` allocations inside on-chain BPF code to stay comfortably inside the 32 KiB heap and 4 KiB stack frame limits.
- Query `getLatestBlockhash` with `confirmed` commitment, persist `lastValidBlockHeight`, and rebroadcast the identical signed transaction until confirmed or blockheight expiry rather than re-signing duplicate transfers.
- Fund newly created state accounts strictly at or above `Rent::get()?.minimum_balance(space)` so accounts remain permanently rent-exempt across epochs.

### 3. Reference Pattern (`programs/vault-router/src/processor.rs`)

```rust
use solana_program::{
    account_info::{next_account_info, AccountInfo},
    entrypoint::ProgramResult,
    program::invoke_signed,
    program_error::ProgramError,
    pubkey::Pubkey,
};
use spl_token_2022::instruction::transfer_checked;

const VAULT_DISCRIMINATOR: [u8; 8] = *b"VAULTV01";

pub fn process_withdraw(
    program_id: &Pubkey,
    accounts: &[AccountInfo],
    amount: u64,
    decimals: u8,
) -> ProgramResult {
    if amount == 0 {
        return Err(ProgramError::InvalidInstructionData);
    }
    let iter = &mut accounts.iter();
    let authority = next_account_info(iter)?;
    let vault_state = next_account_info(iter)?;
    let vault_ata = next_account_info(iter)?;
    let recipient_ata = next_account_info(iter)?;
    let mint = next_account_info(iter)?;
    let token_program = next_account_info(iter)?;

    if !authority.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }
    if vault_state.owner != program_id || !vault_state.is_writable {
        return Err(ProgramError::IllegalOwner);
    }
    if *token_program.key != spl_token_2022::id() {
        return Err(ProgramError::IncorrectProgramId);
    }

    let (expected_pda, canonical_bump) =
        Pubkey::find_program_address(&[b"vault", authority.key.as_ref()], program_id);
    if *vault_state.key != expected_pda {
        return Err(ProgramError::InvalidSeeds);
    }

    let mut data = vault_state.try_borrow_mut_data()?;
    if data.len() < 48 || data[0..8] != VAULT_DISCRIMINATOR {
        return Err(ProgramError::InvalidAccountData);
    }
    if &data[8..40] != authority.key.as_ref() {
        return Err(ProgramError::IllegalOwner);
    }
    let tracked_balance = u64::from_le_bytes(data[40..48].try_into().map_err(|_| ProgramError::InvalidAccountData)?);
    let updated_balance = tracked_balance.checked_sub(amount).ok_or(ProgramError::InsufficientFunds)?;
    data[40..48].copy_from_slice(&updated_balance.to_le_bytes());
    drop(data);

    let ix = transfer_checked(
        token_program.key,
        vault_ata.key,
        mint.key,
        recipient_ata.key,
        vault_state.key,
        &[],
        amount,
        decimals,
    )?;
    let signer_seeds: &[&[u8]] = &[b"vault", authority.key.as_ref(), &[canonical_bump]];
    invoke_signed(&ix, &[vault_ata.clone(), mint.clone(), recipient_ata.clone(), vault_state.clone()], &[signer_seeds])
}
```

## Solana Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Solana modules, use the bundled read-only workspace inspector to inspect `Anchor.toml`, `Cargo.toml`, `Cargo.lock`, target `*.rs` files, and Solana architectural gates (`signerAndOwnerValidation`, `canonicalPdaSeedDerivation`, `checkedMathAndToken2022Cpi`, `noUncheckedSplTransferOrUnsafeHygiene`) before modifying files:

```console
node .agents/skills/solana/scripts/check-solana.mjs --json
```

*(If loaded from `.cursor/skills/solana` or `.claude/skills/solana`, run the corresponding `scripts/check-solana.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`solanaCargoAndAnchorManifestReady`, `targetFilesFound`, `signerAndOwnerValidation`, `canonicalPdaSeedDerivation`, `checkedMathAndToken2022Cpi`, `noUncheckedSplTransferOrUnsafeHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `solanaCargoAndAnchorManifestReady`, `targetFilesFound`, `signerAndOwnerValidation`, `canonicalPdaSeedDerivation`, `checkedMathAndToken2022Cpi`, or `noUncheckedSplTransferOrUnsafeHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Solana manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect on-chain account layouts, PDA seed derivations, signer/owner assertions, and CPI target program checks. Run `node .agents/skills/solana/scripts/check-solana.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/solana/scripts/check-solana.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
