# Safe use and on-chain verification

The [public Snyk Skill report](https://skills.sh/celery-pub/celery-agent/celery/security/snyk) was HIGH / fail with five findings on 12 Dec 2026 at 11:00 UTC. The report does not identify the scanned source revision. Check the current report before installing or using the Skill.

Verify the network, deployment addresses and contract source before preparing transactions. Inspect current balances, card ownership, orders and pending requests, then check the transaction target, amounts, fees and gas in the wallet before signing. Never share private keys, seed phrases, passwords or wallet pairing codes with Celery, an agent, an MCP tool or a chat. Complete Binance wallet pairing yourself as described in [quickstart](quickstart.md).

The same-site download and its checksum share a source: matching hashes detect mismatches, not a malicious or compromised source. Independently verify the chosen repository, revision or release and any trusted digest or signature before running code, and use an isolated environment with only the access needed. A checksum published alongside an artifact is not by itself an independent signature.

CELERY gameplay uses the Gateway allowance. When it is insufficient, this client prepares an approval for the payment amount, potentially after a separate reset of an existing nonzero allowance. Verify the spender and amount in the wallet, confirm each receipt and reprepare; a changed quote may need another authorization and gas. A sufficient existing allowance is reused, including an unlimited approval from an older client or an explicit wallet action. Existing approvals do not change automatically and can outlive a planner budget or Gateway upgrade. Review and revoke any unwanted allowance separately with `approveToken` (`asset: "celery"`, `spender: "gateway"`, `amountUnits: "0"`) or in the wallet. Even a finite unspent allowance is exposed to Gateway upgrades. Use Gateway to place CEL in Treasury escrow. Prior allowances granted directly to a market can be revoked with amountUnits set to zero. Listing an NFT authorizes a sale on the listed terms until it expires or is cancelled; revoking an NFT approval does not cancel the listing.

Reprepare an unsubmitted action close to the wallet preview and compare the chain, signer, target, calldata, value, recipients and approval changes with the user's intent and decoded wallet preview. The helper's simulation is a snapshot and does not automatically run again at the separate wallet's signing time. Include the request's estimated gas and any keeper prepayment when reviewing BNB exposure, and separately review the exact cards consumed; planner currency budgets do not themselves authorize card destruction or cap a reusable allowance.

## Set or revoke a specific Gateway allowance

To set a limit explicitly, first inspect `account.celeryGateway.allowance`, obtain the wallet owner's choice of amount, and use `prepare` with `approveToken`. From the downloaded client directory in [quickstart](quickstart.md), replace both placeholders with the public wallet address and the approved nonnegative **integer in raw CELERY units**, respectively:

```bash
node agent.mjs prepare '{"baseUrl":"https://app.celery.trade","from":"YOUR_PUBLIC_WALLET_ADDRESS","operation":"approveToken","asset":"celery","spender":"gateway","amountUnits":"USER_APPROVED_RAW_UNITS"}'
```

`amountUnits` is not a BNB amount; use `"0"` to revoke the Gateway allowance. When replacing a nonzero allowance with another nonzero amount, the plan may first require an approval of zero. Review and authorize only the first actionable step, verify its successful receipt, then reprepare the same operation and repeat for any remaining step. A failed or unconfirmed approval is not permission to proceed. After approval, reprepare the intended gameplay action against a fresh quote and obtain separate authorization; a changed quote or inadequate allowance can require another finite approval. Old clients or the website's explicit unlimited option can behave differently, and sufficient old unlimited approvals remain active until separately revoked.

Before each wallet confirmation, compare the chain, signer, target, calldata, native value and token allowance changes with what the user approved. Simulation is a snapshot, not a guarantee of later execution; a planner's spending budget does not cap an existing reusable allowance.

## Queued settlement

Draws, reforges, upgrades, fusions and wheel spins set an earliest future block and settle later. The keeper triggers the queue, which records the latest completed eligible block. If the keeper is unavailable, requests wait. Wheel jobs settle in FIFO order and use the pool at settlement. A queued request cannot be refunded or rerolled. Verify its target block, status and receipt before taking another action.

Block producers can influence block hashes and reorganizations can change recent blocks. The keeper can influence the selected hash by choosing when to trigger settlement. A long delay never invalidates a request. The queue depends on the configured keeper, gas and an available RPC; delays can prevent immediate settlement. Follow [draws, probabilities and fairness](randomness-and-odds.md) and wait for appropriate chain confirmations.

## Upgradeable NFT attributes

Read traits through `nft.getToken`. For additional fields, use `inspect` with `includeAttributes:true` and explicit token IDs. A changed attribute or revision can invalidate a market listing. Inspect the card and quote again before submitting a transaction.

## Claims and recovery

Use the original seller wallet to claim deferred BNB through the active GameMarket. Review the destination, verify the Treasury payment and confirm that the credit was cleared. Cancel unsold units at the original market.

Direct CELERY transfers to gameplay contract addresses do not create an order, payment or prize-pool credit. Use the appropriate prepared operation. If an action is paused or fails, inspect the current state before retrying and do not submit a duplicate transaction while the previous result is unknown.
