# Solana — Detailed Architecture Guide (Rust / Solana Program SDK, PDA Derivation, Compute Budgets & SPL Token-2022)

## 1. Exhaustive Account Validation, Canonical PDAs & Checked Arithmetic

- Verify `account.is_signer`, `account.is_writable`, `account.owner == expected_program_id`, and `account.key == &expected_pda` explicitly on every instruction account; never assume caller-supplied accounts belong to your program.
- Derive Program Derived Addresses with `Pubkey::find_program_address` (or verify stored canonical bumps via `create_program_address`) and include domain-separator prefixes plus user pubkeys in seeds to prevent cross-vault collisions.
- Perform every lamport and vault balance mutation with `checked_add`, `checked_sub`, and `checked_mul` (returning `ProgramError::ArithmeticOverflow`) and enable `overflow-checks = true` in release `Cargo.toml` profiles.
- Verify the target CPI program account key (`*token_program.key == spl_token_2022::id()`) before calling `invoke` or `invoke_signed` to eliminate arbitrary-program substitution attacks.
- Prepend an 8-byte type discriminator to every custom state account and assert it on deserialization so an attacker cannot pass one account struct type in place of another owned by the same program.
- When closing an account, zero out all account data bytes, reassign its owner or set a closed discriminator, and transfer lamports to the destination in the same instruction to block same-transaction revival attacks.
- Validate `mint`, `decimals`, and `owner` on token accounts and prefer `transfer_checked` over legacy `transfer` so decimal mismatches and spoofed mints fail on-chain.

## 2. Compute Budget Discipline, Transaction Reliability & Rent Hygiene

- Simulate transactions against RPC (`simulateTransaction`) to measure exact compute unit consumption and prepend tight `SetComputeUnitLimit` + dynamic `SetComputeUnitPrice` instructions before broadcast.
- Keep instruction account structs flat and avoid heap-heavy `Vec`/`String` allocations inside on-chain BPF code to stay comfortably inside the 32 KiB heap and 4 KiB stack frame limits.
- Query `getLatestBlockhash` with `confirmed` commitment, persist `lastValidBlockHeight`, and rebroadcast the identical signed transaction until confirmed or blockheight expiry rather than re-signing duplicate transfers.
- Fund newly created state accounts strictly at or above `Rent::get()?.minimum_balance(space)` so accounts remain permanently rent-exempt across epochs.
- Use Versioned Transactions (`v0`) with Address Lookup Tables (ALTs) when multi-CPI swaps or batch settlements exceed the legacy 1232-byte MTU packet ceiling.
- Guard client-side RPC pipelines against dropped WebSocket subscriptions by pairing `signatureSubscribe` with bounded `getSignatureStatuses` polling fallback.
- Test every program instruction under `solana-program-test` / `litesvm` with explicit adversarial fixtures for spoofed signers, wrong token programs, duplicate mutable accounts, and `u64::MAX` overflows.
