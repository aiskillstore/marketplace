# Anchor — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every PDA uses canonical `bump` validation and `#[derive(InitSpace)]` with explicit 8-byte discriminator sizing.
- [ ] All relational constraints (`has_one`, `token::mint`, `token::authority`, `Signer`) are enforced declaratively in `#[derive(Accounts)]`.
- [ ] `Cargo.toml` `[profile.release]` sets `overflow-checks = true` and program arithmetic uses checked operations.

## 2. Runtime & Reliability Verification

- [ ] Anchor integration tests verify nominal deposit/cancel flows on both SPL Token and Token-2022 mints.
- [ ] Adversarial tests reject unauthorized signers, spoofed mints, mismatched PDAs, and zero-amount instructions.
- [ ] Post-cancel state checks confirm vault balance is zero, vault account is closed, and rent lamports returned to `maker`.
