# Anchor — Detailed Architecture Guide (Rust / Anchor (Solana Programs, PDAs & SPL Token-2022 CPI))

## 1. Canonical PDA Derivation, Account Constraints & Type Safety

- Derive every Program Derived Address with domain-separated `seeds = [...]` and canonical `bump`, persisting the bump in account state (`EscrowState.bump`) so subsequent instructions validate `bump = escrow.bump` without re-deriving.
- Bind every relational invariant declaratively inside `#[derive(Accounts)]` via `has_one`, `constraint = ... @ ErrorCode`, `token::mint`, and `token::authority`; never accept untrusted `AccountInfo` without explicit owner and discriminator checks.
- Compute exact account byte sizes with `#[derive(InitSpace)]` plus the 8-byte Anchor discriminator (`8 + EscrowState::INIT_SPACE`) so rent-exemption allocations never truncate or over-allocate.
- Use `anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface, transfer_checked}` instead of legacy `token`-only types so programs support both classic SPL Token and Token-2022 mints cleanly.
- Guard every instruction taking duplicate mutable accounts with explicit key inequality constraints to prevent self-transfer accounting corruption.

## 2. Checked Arithmetic, CPI Hygiene & Atomic Rent Closure

- Use `checked_add`, `checked_sub`, `checked_mul`, and `checked_div` with explicit `#[error_code]` variants for every balance or fee calculation, and enable `overflow-checks = true` in Cargo release profiles.
- Invoke SPL transfers exclusively via `transfer_checked` passing `mint.decimals` so client-supplied decimal mismatches fail on-chain before moving lamports or tokens.
- Close emptied vault token accounts via `close_account` CPI and close Anchor state accounts with `close = maker` so rent lamports return atomically and discriminators are zeroed against revival attacks.
- Emit compact Anchor events (`emit!(...)`) on state transitions so indexers track deposits, fills, and cancellations without brittle log-string scraping.
- Test every instruction against local validator / Bankrun suites covering wrong-mint, wrong-signer, zero-amount, and post-close revival attempts.
