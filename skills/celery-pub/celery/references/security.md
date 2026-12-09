# Safe use and on-chain verification

Verify the network, deployment addresses and contract source before preparing transactions. Inspect current balances, card ownership, orders and pending requests, then check the transaction target, amounts, fees and gas in the wallet before signing. Never share private keys, seed phrases or passwords.

CELERY gameplay uses the Gateway allowance. A reusable approval can exceed the amount of a single action; review it in the wallet and revoke it when no longer needed. The independent CELERY market uses a separate approval. Listing an NFT authorizes a sale on the listed terms until it expires or is cancelled; revoking an NFT approval does not cancel the listing.

## Queued settlement

Draws, reforges, upgrades, fusions and wheel spins commit to a future block and settle in a later transaction. The keeper normally triggers settlement; anyone can call the queue when the request is ready. Wheel jobs settle in FIFO order. A queued request cannot be refunded or rerolled. Verify its target block, status and receipt before taking another action.

Block producers can influence future block hashes. The queue also depends on a caller, gas and an available RPC; a delay or missing historical data can prevent immediate settlement. Follow [draws, probabilities and fairness](randomness-and-odds.md) and wait for appropriate chain confirmations.

## Upgradeable NFT attributes

Read traits through `nft.getToken`. For additional fields, use `inspect` with `includeAttributes:true` and explicit token IDs. A changed attribute or revision can invalidate a market listing or offer; inspect the card and quote again before submitting a transaction.

## Governance and upgrades

Core assets, rules, gameplay ledgers and the shared random queue use upgradeable proxies. CoreUpgradeManager proposals take seven days; ordinary upgrades require both settlement queues and NFT locks to drain. A separately proposed compatible repair for supported dependencies may proceed under its pause and authorization conditions. GameAttributes, Celery Gateway and GameInvites have separate upgrade governance. Upgrades can change assets, custody, rewards and the effect of existing approvals; inspect the current implementations and governance before relying on them.

The NFT's non-upgradeable ControllerGuard binds controller changes to the NFT. A matching code hash does not establish the safety of the deployment or future governance. Verify the relevant owners, bindings and delayed proposals. Changes affecting NFT attributes or rules can invalidate market revisions; outstanding offers may need cancellation to recover escrow.

## Claims and recovery

A failed BNB market payout or refund may remain available through `claimNative`; a configured secondary fee recipient uses the separate Gateway `claimGatewayNative`. Use the original recipient wallet, verify the destination and review the receipt. For a CELERY market order, cancel it through its original market address and claim any pending proceeds.

Direct CELERY transfers to gameplay contract addresses do not create an order, payment or prize-pool credit. Use the appropriate prepared operation. If an action is paused or fails, inspect the current state before retrying and do not submit a duplicate transaction while the previous result is unknown.
