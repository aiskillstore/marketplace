# Solana — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every privileged instruction explicitly checks `is_signer`, `is_writable`, and `account.owner == program_id`.
- [ ] All PDA derivations verify canonical bumps via `Pubkey::find_program_address` with unique domain-separator prefixes.
- [ ] Every balance update uses `checked_add`/`checked_sub` and `Cargo.toml` sets `overflow-checks = true` for release builds.
- [ ] SPL CPI calls assert the exact `token_program.key` and use `transfer_checked` with validated mint decimals.
- [ ] State account borrows (`try_borrow_mut_data`) are explicitly dropped prior to invoking any CPI.

## 2. Runtime & Reliability Verification

- [ ] Adversarial `litesvm`/`solana-program-test` cases reject missing signers, spoofed token program IDs, and non-canonical PDA bumps.
- [ ] Instruction simulation completes cleanly within explicit compute-unit budgets with zero BPF stack overflow warnings.
- [ ] Zero-amount withdrawals and balance underflows return deterministic `ProgramError` variants without mutating state.
