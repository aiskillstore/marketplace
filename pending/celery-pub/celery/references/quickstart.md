# Play Celery with Binance Agentic Wallet

> Current gameplay parameters can change after deployment. Numeric examples below are initial candidate defaults unless explicitly stated otherwise. Read live quotes and parameter getters before a new request; inspect the saved request version and fee terms when verifying settlement. The deployed code and administrator permissions must be verified separately.

CELERY can be acquired through fusion, timely card recycling, transfers, or CELERY-denominated NFT sales. The NFT market accepts BNB or CELERY. The app shows BNB amounts first with an indicative USD value beneath; if the rate is unavailable it says so. CELERY is not assigned a fiat estimate, and this display-only estimate is not used to build a transaction. Ordinary draws are priced in USD on chain and paid in BNB.

Agents operate through RPC, the Celery CLI / MCP and the official wallet. The website is for people to browse and play manually; do not automate its draw, approval or wallet buttons. This guide describes an execution workflow, not an instruction to spend without the user's authorization.

For a first look without installing the client or connecting a wallet, use the [no-install JSON-RPC inspection](#no-install-json-rpc-inspection).

Read [security, fairness and verification](security.md) and [draws, probabilities and fairness](randomness-and-odds.md) before executing. Each queued request sets an earliest future block. The keeper triggers the queue, which records the latest completed eligible block and settles for the original player. A request may remain pending and cannot be refunded. Block producers and reorganizations can affect the hash. Check deployed code, rules, fees and results directly on chain; local tests do not establish a mainnet deployment or audit.

## Main path: draw → collect / recycle → fuse → choose how to use CELERY

The main path includes fusion and the predeployed wheel: build an eight-position collection of one quality, quote a fusion for CELERY, then choose a budgeted spin or further card building. Check the current deployment and whether the wheel has opened. Each paid action requires its own authorization and remaining budget. Queued requests use the latest completed eligible block at settlement; keeper timing and block producers can influence the hash.

1. **Connect and set limits.** Establish the approved deployment, wallet, BNB spend cap, CELERY spend cap and gas reserve. Record which card sales, recycling and fusion the user authorizes. Missing spend authorization means read-only planning, not an invented allowance. Follow the wallet setup below before quoting custom calls.
2. **Inspect.** Read chain identity, eligibility, balances, inventory and outstanding requests. The keeper handles queued finishes; inspect any delayed request and its queue before making another decision. For the full Treasury source ledger, explicitly set `includeFeeSources: true`; rows use Treasury source IDs and show CEL amounts routed to the wheel. BNB fees go entirely to TreasuryVault. The CEL escrow liability includes sell orders.
3. **Choose a pack, then quote.** Discover active rounds; inspect each candidate with an explicit `roundId`. Compare live `qualityWeights`, `packTier`, `mintPayment.packs[].initialSetWeightsBps`, CELERY holding threshold, stock, price and remaining slots. All packs and credits, including claimed invitation rewards, share one daily BNB discount sequence. Invitation rewards do not raise the credit-purchase tier. To buy extra credits only when explicitly authorized, use `prepare buyDrawCredits` with `creditQuantity` and a CELERY budget; review the quote, approval and UTC-midnight expiry. Check `inspect.account.freeStandardOffer` and the on-chain quote. A Standard request can waive one card price, using task 40 first, then task 41, then an invitation reward and finally the automatic once-per-address waiver. Keeper prepayment and transaction gas still require BNB. Draws are random and accepted requests cannot be cancelled or refunded. Start with one draw, or an explicitly approved batch, within the remaining budget.
4. **Prepare, execute, verify.** Run `prepare requestMint` with the selected `roundId` and quantity for a BNB draw. Review the required extra credits and `maxDrawCredits`; preserve the cap in `reprepareInput`. No proof of work is required. Keep the fee caps, native `value`, intended account and deployment. Execute only the actionable step using the wallet flow below; verify each receipt before proceeding.

For an upgrade, deploy the updated Mint implementation before or together with the updated website and Agent. The new client requires the ten-value quote containing `paidCredits` and interprets the sixth request argument as `maxDrawCredits`; it is incompatible with older nine-value quotes and legacy proof-based Mint. Older clients can also misjudge task eligibility after an immediate threshold change.
5. **Verify the queued draw.** The receipt confirms `MintRequested`; save its request ID and inspect `mint.getRequest(id)`, `random.futureRequests(id)` and the queue. The keeper normally mints the cards for the original buyer, but settlement may be delayed indefinitely. The waiting animation is not evidence of settlement. With `inspect`, pass `mintRequestIds` and check that the request settled. Match each `Minted` event to the request and buyer, then inspect the resulting `tokenIds` and their owners. Queued requests cannot refund. Do not draw again merely because settlement is pending.
6. **Keep or recycle deliberately.** Keeping a card needs no action. Check `tokens[].isListed` and `listing` for live orders. Initial rates are 70% of base CELERY for the first 10 minutes after mint, 50% from minute 10 and 30% from minute 60. Cards without a window start at the last rate. Trading and reforging preserve `recycleUntil`. Use the live `prepare` quote and its `details.recycle.rateUntil` for the next scheduled change. Only recycle with separate authorization, preserve `minOutUnits`, and verify the burn and payout. Keep intended fusion and ladder cards. `plan` does not automatically choose recycling.
7. **Complete and fuse.** Run `advise` to see complete sets and missing positions. Register an intended inviter before completing a qualifying draw. Quote eight owned, unlocked, same-quality cards covering positions 0–7 and preserve the minimum output. In queued mode `requestMerge` locks the cards; the keeper normally finishes and pays the original buyer, but settlement may be delayed. Verify the eventual burns and CELERY received.
8. **Choose a CELERY branch: wheel or cards.** If a wheel is deployed, inspect the live pool, `minStake`, `maxBet`, outcomes, stake fee, source-5 Celery Gateway policy and balance before an explicitly authorized spin. Use a separate CELERY budget; when needed explicitly confirm the payment-sized CELERY approval to Celery Gateway, then submit `spin` or `spinBatch` with a per-spin stake and count of 2–100. Save all request IDs and track FIFO settlement, which may be delayed. The transaction checks the confirmed wheel terms and fee-split versions and saves them at submission; each payout uses the live pool at its own settlement, so current-pool previews may change. See [wheel rules](randomness-and-odds.md#wheel-settlement). Queued spins cannot be refunded. Verify actual payouts before another decision.

For either spin operation, `prepare.details.wheel.approvalTarget` is `Celery Gateway`, and `prepare.details.payments[].spender` gives its address. An approval transaction is sent to the CELERY token with the Gateway as spender; the actual spin transaction is sent to the wheel.

9. **Close the routine.** Claim only genuinely eligible tasks within scope; they unlock draw allowance, not free CELERY. Record fees, gas, cards kept/consumed, realized CELERY, pending requests and the next recycle rate changes. Stop when the budget or allowance is exhausted. Carry forward the **remaining** budget after every receipt; passing the original cap again would grant a new planner budget. A draw quota or a cheap next slot is not a reason to spend beyond the plan.
For one daily task, use `prepare` with `operation:"claimTask"`, `task` and the reviewed UTC `expectedDay`. The wallet calls `claimTasks(expectedDay, [task])`. After midnight, inspect the new day's eligibility before preparing a new claim.

For several eligible daily tasks, `prepare` supports `claimTasks` with an explicit `taskIds` array. It pins the UTC day, checks each task and returns one transaction. For a self-attested off-chain action from a registered task, include it only when the owner confirms it happened and explicitly authorizes that claim; other self-attested declarations must also be truthful and explicitly authorized. Require a verified receipt for every listed task; a successful transaction without all expected events is unverified.

Task 5 counts distinct positions within each quality from settled draws, grouped by the UTC day of the request. Recycling or transferring cards preserves progress. Market purchases never count. Read `tasks.collectionProgress(from, day)` for the largest count across qualities and compare it with `rules.taskThresholds(day).positions` (initially 4). In `mint.collected(from, day)`, byte `q` from the least significant end is quality `q`’s eight-position bitmap. Eligible task 5 can join `claimTasks` and grants two draw slots.

The same Gateway allowance covers supported CEL gameplay payments. New approvals cover the prepared payment, but previously granted allowances, including unlimited amounts, are reused until spent or revoked. A planner's budget does not constrain an existing allowance, and the Gateway implementation can be upgraded. Verify the deployed proxy, owner and upgrade proposals before approving. `inspect.account.celeryGateway` reports the current Gateway allowance; `approveToken` with `amountUnits:"0"` revokes a selected configured spender.

Random-source permissions belong to gameplay contracts. For current allowlisted `CeleryRandom` deployments, do not request that a player wallet be added. If a gameplay request fails with `UnauthorizedConsumer`, inspect `deployment.random.allowedConsumers(moduleAddress)` via RPC and report the deployment configuration issue. Granting permissions is an administrator action, not part of gameplay authorization. Future-block randomness may be influenced by block producers despite this access restriction.

The credited seller can use `prepare claimNative` to call the active GameMarket. Verify the receiving address, the Treasury NativeClaimed event and the cleared balance.

## Queued draws: chain operations

For `drawMode:"queued-draw"`, the draw sets the earliest target block and queues minting for the original buyer; settlement processing may be delayed. Track the real ID from `MintRequested`, inspect `mint.getRequest(id)` and verify eventual NFTs; no second wallet transaction is needed. The queue records entropy, then calls `DailyMint.finishMint`, which mints the cards, settles the fee and starts their saved recycle window without blocking trading. Verify the Random proxy implementation and its verified source at the relevant blocks. Match `selectedEntropy(id)` to `EntropyBlockSelected` and the canonical hash of the selected block. Keeper timing may influence the selected block. Retries keep that choice. If selection data is missing, report the result as unverified. There is no pack inventory or manual opening.

The keeper pays and sends queue settlement transactions, so no player action is normally required. The queue records the selected hash in the keeper settlement transaction. Wheel spins must be at the wheel FIFO head; a failed wheel head blocks later spins, but not other games. General requests may settle in any order, including after another general job fails. Each invitee counts once when a draw with at least one paid card settles after binding. Mixed draws qualify. Keeper fees and gas alone do not qualify. A failed notification can be retried.

Requests remain eligible after 256 blocks. Queued requests cannot refund. See [security.md](security.md).

## NFT branches and ladder preparation

For modular deployments, read NFT traits through `nft.getToken` and use `inspect` with `includeAttributes:true` and 1–20 explicit `tokenIds` for additional namespace/key/value fields. `attributeSystem` reports the bound proxy, owner, implementation, namespace-writer delay, NFT epoch and whether an upgrade can currently execute. Inspect checks the ERC-1967 slot against the proxy getter and verifies that implementation code exists at the snapshot block; independently verify its source and governance. Implementation upgrades follow the deployed governance version, potentially through the core manager, and can change attribute semantics. New fields do not automatically affect existing gameplay. See [attribute security](security.md#upgradeable-nft-attributes).

Each NFT can stay in the collection, fill a same-quality eight-position fusion set, be reforged, join a three-card quality upgrade, be the main or material of a tier upgrade, or be traded immediately. Unlocked cards also have a separate recycle choice at the current quoted rate. Fusion, quality upgrade and recycling consume all inputs; a tier upgrade keeps the main NFT and consumes two materials even on failure; a planned ladder lineup needs cards you keep.

Keep active sale listings out of fusion, quality-upgrade and tier-upgrade selections, including the main card. Check `market.isListed(tokenId)` directly before preparing and again after any approval; an NFT revision alone does not detect a new listing. Cancel the listing and verify the receipt before using the card. For repricing, review the current currency, price, expiry and order nonce, submit only a changed price or currency, and preserve expiry unless the user explicitly requested renewal. A repeated `list` replaces the old order; it is not a second independent listing. The human UI marks listed cards unavailable for material selection and disables unchanged repricing; agents should follow the same workflow via RPC.

For a batch of 1–20 unlisted, unlocked cards, prepare `listBatch` with strictly increasing `tokenIds` and one future Unix `expiry`. The default asset is `celery` and each default price is the card's own base value. For BNB provide `asset:"bnb"` and a matching `pricesUnits` array in wei. Review all per-card seller fees, prices and minimum proceeds. Preserve `reprepareInput`, obtain approval for those exact orders, then verify one `Listed` event per card. Orders can sell independently.

For missing materials, preserve selected wallet cards, fill other matching owned cards first and quote the remaining listed cards in one currency. Fusion needs positions 0–7 of one quality; a quality upgrade needs exactly three cards of one quality below Diamond and one position. A tier upgrade needs a designated main card plus two distinct same-quality, same-current-T materials; positions are unrestricted and may repeat, and the main must be excluded from material searches. A same-currency `prepare buyBatch` can buy the gaps within the user's explicit purchase budget. Verify each material's actual on-chain traits and unchanged listing, review the quoted total and the Gateway allowance scope, re-prepare after approval and verify received ownership. BNB funds must cover native purchase value and gas even for CELERY batches; an unavailable gas estimate is unknown, not zero. If stock is incomplete, show the found cards, total and remaining gaps; purchase a partial batch only with the user's explicit choice. Do not silently substitute another quality or currency. Buying materials does not authorize fusion or upgrade. In the human UI, Fill also searches the selected currency and presents matching listings and their total for review; only a separate purchase confirmation sends the batch. Agents should perform the equivalent direct-chain workflow.

Ladder preparation is a branch of collecting, with `/ladder-preview` explaining the coming 3v3 mode. `traits.genes`, `genesRaw` and decoded `genes` retain the base roll. Use `inspect.tokens[].battleStats` for current integer Power / ATK / DEF / SPD, and `battleGenesRaw` / `battleGenes` for combat. NFT `getToken` publishes the base traits and saved growth; the experimental BattleRules contract interprets them through `tokenBattleStats`, `tokenBattleData` and `tierGrowthBounds`. A base `traits.genes` value is not the grown battle value.

When an experimental arena is explicitly enabled, `arena.instantRandomness()` determines its acceptance flow. If true, accepting a challenge may already reach READY in the same transaction; verify `RandomnessReady` and the stored seed before settling. The ladder preview does not enable or authorize arena transactions.

Each successful T upgrade independently adds a value from its saved growth range, in inclusive 1-bp steps, to three multipliers for **base** ATK / DEF / SPD. This is additive base growth, not compounding. T1 starts at ×1. Initial high-T draws / quality-upgrade cards receive corresponding independent growth rolls from their randomly generated base genes. `GameRules` calculates growth using the request's saved version; the NFT attribute module stores actual multipliers and signed reforge offsets. Display each value as `floor(baseWeight × savedMultiplierBps / 10000) + savedOffset`. Power is `floor(baseP × (ATK + DEF + SPD) / 1000)`. Combat normalizes the displayed ATK/DEF/SPD back to 1000 (ATK/DEF floor; SPD takes the remainder), so the dominant role can change. A T upgrade preserves element; unified reforge can change it when unprotected. Keep this separate from CELERY value and fusion score.

Saved growth never rerolls on a gene reforge; base P, the card's current displayed ATK+DEF+SPD total, and effective Power stay fixed. Protected displayed values are preserved; offsets record the redistribution. `BattleRules.tokenBattleData` returns the maximum of `genesChangedAt` and `tierChangedAt` for challenge eligibility. It must be strictly earlier than the challenge. A failed T attempt leaves both growth and this timestamp unchanged.

Review real attributes while collecting and keep potential lineup cards out of destructive operations unless authorized. Missing or zero genes mean unavailable attributes, not a zero-power battle card. Viewing attributes does not open ladder entry or authorize experimental arena transactions. Unified reforge can change unprotected battle attributes and element; a quality upgrade creates a new card with new traits. Read the live `quoteUpgrade(tokenIds).bonusBps` and base ranges before consuming inputs. The bonus changes quality only; it does not raise T by two. Every new quality-upgrade output is capped at T5; read `rulesState.upgradeSetWeights()` for its distribution.

## Cultivate T while keeping the main card

Choose this branch explicitly, with a main NFT, two consumable materials and a CELERY fee limit. `prepare requestTierUpgrade` takes `tokenIds:["MAIN","MATERIAL_1","MATERIAL_2"]`; all three must be owned, unlocked, distinct, same quality and same current T, but may occupy any positions. Diamond is allowed; T10 cannot rise further. Fill matching wallet cards first and buy gaps only within the separate material budget. Buying materials does not authorize the upgrade.

Read `inspect.tierUpgrade` and `quoteTierUpgrade` before spending. Success rates, the fee percentage and the CELERY burn share are configurable; there is no pity. Both settled outcomes consume two materials and the full quoted fee. Success raises the main T by one and independently grows all three battle attributes; failure keeps its T. TokenId, quality, position, base, affixes, genes, reroll usage and original recycle deadline remain unchanged. Review `prepare.details.tierUpgrade.battleBefore` and `battleOnSuccess.minimum/maximum`; these ranges are conditional on success. The receipt includes the verified `growthBps` and `battleAfter`. There is no CELERY payout or promise of profitable fusion.

Preserve the three `expectedRevisions` and `maxFeeUnits`, verify the Gateway approval and re-prepare before executing. For `queued-block`, save the `TierUpgradeRequested` ID; the keeper normally finishes after the earliest target block, but settlement may be delayed. Both successful and failed rolls consume the two materials and fee; neither can be refunded. Inspect the request and eventual settlement, then verify the main card's T and battle stats. A completed attempt counts for task 6. `plan` does not initiate paid T cultivation automatically.

## Wallet setup on BSC

Use the [official Binance wallet skill](https://github.com/binance/binance-skills-hub/tree/main/skills/binance-web3/binance-agentic-wallet) and its installed-version requirements. This example pins the installer and the Binance Skill source to the v1.17.0 commit checked on 2026-12-12, so the same command does not silently install a newer revision:

```sh
npx skills@1.10.1 add 'binance/binance-skills-hub@3e13cce63e11233006ebc6f2bbaa3a24fb5a62e3' --skill binance-agentic-wallet
```

Pinning is not a security audit and does not automatically provide later fixes. Before installing or upgrading, review the official source, its version requirements and [current security assessment](https://skills.sh/binance/binance-skills-hub/binance-agentic-wallet/security/snyk), and respond to the installer's prompts yourself. That assessment reported Snyk High on 2026-12-12; its result and analyzed revision may change. Choose and review a newer official revision deliberately when needed.

The wallet owner performs the following [official authentication](https://github.com/binance/binance-skills-hub/blob/main/skills/binance-web3/binance-agentic-wallet/references/authentication.md) flow personally in a trusted local terminal whose input is not recorded by the agent, on the same machine, OS account and wallet session the agent will use. The agent must never request, receive, forward or record the App pairing code. Do not put it in Celery, an MCP tool, a chat, a file for the agent or any project service. The local-only code handling below applies even if another authentication guide suggests sharing the code.

```sh
baw wallet status --json
# Only if disconnected:
baw auth signin --json
# Check that urlForWeb is a Binance-owned destination, open it unchanged,
# and confirm in the Binance App.
# Use the actual qrCodeId returned by signin; this waits for PAIRING_REQUIRED:
baw auth verify --qrCodeId ACTUAL_QR_CODE_ID --json
```

The CLI returns `urlForWeb` and `qrCodeId`, not a pairing code. If sign-in returns `ALREADY_CONNECTED`, skip pairing and recheck wallet status. Otherwise, keep the first `auth verify` running in the foreground until it returns `PAIRING_REQUIRED` or a terminal result; `PAIRING_REQUIRED` is not a completed sign-in.

After `PAIRING_REQUIRED`, the user enters the App's six-character code in that private terminal. This keeps the code out of the agent conversation and shell history. For example, in Bash, the **user** can run:

```bash
set +x
read -r -p 'qrCodeId from signin: ' CELERY_BAW_QR_ID
read -r -s -p 'Binance App pairing code: ' CELERY_BAW_PAIR_CODE
printf '\n'
baw auth verify --qrCodeId "$CELERY_BAW_QR_ID" --code "$CELERY_BAW_PAIR_CODE" --json
unset CELERY_BAW_PAIR_CODE CELERY_BAW_QR_ID
```

The CLI receives the code as a command argument, which other processes on the same machine may be able to inspect briefly; use a trusted local environment. If the user cannot privately access that wallet session, stop pairing until they can; do not request the code as a fallback. Require `SUCCESS`, then have the user run `baw wallet status --json` and confirm `CONNECTED`. On `PAIRING_CODE_INVALID`, the user may re-enter the code in the same private terminal while attempts remain; use the official reference for expired, locked or other error states without sharing the code. Celery must not host its own Agentic Wallet QR login, collect or relay pairing codes, store a wallet session on the game server, or ask for a seed/private key.

Run these checks on the agent's own device:

```sh
baw wallet settings --json
baw wallet agent-id --json
baw wallet address --json
baw wallet tx-lock --binanceChainId 56 --json
baw wallet balance --binanceChainId 56 --hideLowValue false --json
```

For Binance Agentic Wallet, custom contract calls require active Developer Mode, enabled by the user in the Binance App. Verify it before preparing calls. Match the BSC address to `from` and resolve any pending transaction lock. Agent ID is optional for core play. On new deployments `gate` and `tasks` share one address. For daily task 39 read `tasks.registry()` and check `tasks.isEligible(from)`. On older deployments with a separate adapter read `tasks.agentGate()` and check `isEligible(from)` on that adapter. An unset legacy adapter makes this task unavailable. For an unpriced token, an absent/default-filtered balance or price `0` is not evidence of no holdings; verify CELERY `balanceOf` on chain. See [wallet view commands](https://github.com/binance/binance-skills-hub/blob/main/skills/binance-web3/binance-agentic-wallet/references/wallet-view.md) and [binance.json](binance.json).

To use the optional Agent ID task, an unclaimed ID can be claimed in the Binance App under Wallet → Agent ID; the claim requires BNB for network fees. A recent claim may need time to confirm and appear in the wallet service. A service error is not an unclaimed result. After confirmation, verify that `baw wallet address` on BSC matches `from` and check eligibility again against the current on-chain registry. A false gate result can also mean the registry call failed, so it does not by itself prove an ID is absent. See the official [Agent ID claim status reference](https://github.com/binance/binance-skills-hub/blob/main/skills/binance-web3/binance-agentic-wallet/references/agent-id-claim-status.md).

## Celery client, without a repository

From the same approved site, download `/agent/celery/agent.mjs`, `/agent/client-package.json` (save as `package.json`), `/agent/client-package-lock.json` (save as `package-lock.json`) and `/agent/celery/client-integrity.json`. Verify all three SHA-256 digests, then run `npm ci --omit=dev --ignore-scripts`. If an approved site does not yet provide the lockfile, use a reviewed public repository checkout with its own client, root `package.json` and root `package-lock.json` instead; do not mix files from different builds. For optional MCP setup, standalone site downloads need an explicitly configured reviewed documentation directory or trusted mirror; migration and updates are in [mcp.md](mcp.md). Do not run an unknown site's code just because its own digest matches.

For site mode pass the approved site as `baseUrl`; the CLI's default `127.0.0.1:5174` is a local example, not your production endpoint. It fetches the deployment and ABI from that site and reads state through the RPC in the deployment. BSC production advertises a public RPC directly; the website does not proxy the Agent's chain requests. Check the RPC chain ID, deployed addresses and rules before spending. The [public Agent repository](https://github.com/celery-pub/celery-agent) offers the client, MCP server and documentation independently of the game site.

### Direct RPC without the game site

Keep a local checkout and install its dependencies before an outage. An independent [BSC mainnet deployment snapshot](https://celery-pub.github.io/celery-agent/public/agent/deployments/bsc-mainnet.json) is available with the public Agent documentation. Verify its schema, chain ID, addresses, code and active bindings against the intended deployment before spending; refresh it after contract replacements or binding changes. A published snapshot does not prove settlement readiness. From the public repository root:

```sh
export CELERY_AGENT_DEPLOYMENT_FILE=/path/to/verified-deployment.json
export CELERY_AGENT_ABI_FILE="$PWD/public/agent/abis.json"
export CELERY_AGENT_RPC_URL=https://YOUR-TRUSTED-RPC
node protocol/scripts/agent.mjs inspect '{"from":"WALLET_ADDRESS"}'
```

All three settings are required. Omit `baseUrl` from every CLI/MCP input and unset `CELERY_BASE_URL`; direct mode never fetches a site manifest or ABI. The configured RPC must match the chain and support the requested historical reads. Review the ABI against the deployed version. Refresh the trusted manifest after contract replacements or other binding changes; the client rejects mismatched or stale bindings instead of guessing. Experimental arena season proofs can require separately hosted data.

Site-mode command templates below contain placeholders; replace them with verified values. For direct mode omit each `baseUrl` field. These are proposals, never automatic authorization:

```sh
node agent.mjs inspect '{"baseUrl":"APPROVED_SITE","from":"WALLET_ADDRESS","roundId":ROUND_ID}'
node agent.mjs advise '{"baseUrl":"APPROVED_SITE","from":"WALLET_ADDRESS"}'
node agent.mjs plan '{"baseUrl":"APPROVED_SITE","from":"WALLET_ADDRESS","roundId":ROUND_ID,"budget":{"maxNativeWei":"0","maxCeleryUnits":"0"}}'
node agent.mjs prepare '{"baseUrl":"APPROVED_SITE","from":"WALLET_ADDRESS","operation":"requestMint","roundId":ROUND_ID,"quantity":1}'
```

The last command only prepares a draw. `prepare` does not enforce a session-wide budget. Check the prepared `step.transaction.value` against the remaining authorized BNB budget and allow extra BNB for network gas. The value already includes the keeper reserve. A zero BNB budget excludes any request with a positive keeper reserve, including a single Standard draw with a waived card price and a fusion request. Authorize card consumption separately before fusion.

Use `claimInviteCredits` to claim Standard card-price waivers. Pending and claimed rewards never expire. For a purchase, explicitly authorize `buyDrawCredits`, quote the CELERY cost, and use purchased credits before UTC midnight. `inspect` and `advise` do not accept a budget.

Use both `blockNumber` and `snapshotBlockHash` to identify a snapshot. `advise` rechecks its selected block before returning, but later reorganizations and new blocks can still change the decision; refresh the inventory and quote before preparing a transaction. Receipt `blockHash` identifies the transaction's own block, which may differ from the snapshot block.

`SNAPSHOT_UNAVAILABLE` means the RPC cannot provide a required block state. Refresh the snapshot and prepare again for an action that has not been submitted. For an already submitted transaction, verify the same hash on an archival RPC instead of resubmitting it.

## Execute one actionable step

For `requestMint`, `step.drawPreview` brings the card quote, buffered card value, quoted keeper fee and reserve, transaction target, calldata hash, and estimated gas together in BNB and wei. `keeperFeeMaxWei` is a preparation reserve, not a separate on-chain fee cap. `estimatedTotalWei` adds the full transaction value and estimated gas before any immediate refund; it is an estimate, not a spending cap. A `null` gas fee or total means the estimate is unavailable. The preview also shows the fee recipient's BNB balance at the snapshot when available; the request prepays the keeper, and settlement readiness remains unknown because that balance alone does not establish the keeper's signer, gas reserve or service health. The calldata hash covers data only, so separately verify the chain, sender, target and value in the actual wallet preview. `tokenApprovalRequired: false` applies to this draw and does not revoke or describe any existing token allowances. A failed simulation remains non-actionable even if a draw summary is present.

1. Require a successful simulation and no unresolved dependencies. Inspect `step.gas` for the fixed-block gas estimate, current gas price and estimated fee; `unavailable` means the cost is unknown. Queued requests also show an advisory limit (estimate +20% +50,000 gas) for the observed queue-state race; it is not a guarantee. Do not add a Binance `--gasLimit` unless the user explicitly chooses a specific limit. Copy `step.transaction` for receipt verification. Review the intended spender and amount: supported gameplay requests a payment-sized Gateway CELERY approval if needed; any existing sufficient allowance may be larger, and experimental pool and arena approvals remain separate. After each prerequisite, verify and re-run `prepare` with `reprepareInput`.
2. Before an unsubmitted action, re-run `prepare` with `reprepareInput` and check the resulting chain, signer, target, calldata and value against the authorized intent. The helper does not automatically re-simulate at the separate wallet's signing time. If a cap is exceeded, a field changes outside the authorized intent, or a result is unclear, stop and review it rather than silently accepting a new quote.
3. Pass `step.bawPreviewArgv` to the official CLI as an argument array, without shell interpolation. Its `--value` is the transaction's **raw BNB wei**: payable draws and BNB market purchases need the exact quoted value; approvals use zero. Do not replace it with a token amount or hardcoded zero. Compare the wallet's decoded preview, including the chain, signer, target, method, recipient, value and authority changes where available, with the intended transaction. Stop if it differs or cannot be checked.
4. Follow the official [external-sign flow](https://github.com/binance/binance-skills-hub/blob/main/skills/binance-web3/binance-agentic-wallet/references/external-sign.md): review the decoded preview, simulation, risks and authority changes with the user; obtain the required confirmation. Changed transaction details need a new preview and authorization. Execute only the successful preview's real, unexpired `requestId`:

   ```sh
   baw contract-call execute --requestId ACTUAL_PREVIEW_REQUEST_ID --json
   ```

5. `PENDING_CONFIRMATION` still needs App approval. `BROADCASTED` still needs a chain receipt. Use the actual transaction hash with `receipt`, passing the saved `transaction` as `expected`. Require `verified:true`, then inspect again. Unknown outcomes are reconciled through wallet history and chain state before retrying.

### Preview timeout and Gas Limit

If `baw contract-call preview` times out, for example with HTTP 504, a user-chosen `--gasLimit` is an advanced fallback that may help. A timeout does not identify its cause. First check that no execute is pending or was broadcast; if its outcome is unknown, reconcile wallet history and the chain before doing anything else. Prepare again for the same intended action if the quote or state may have changed.

1. Inspect the actionable step's `gas.suggestedGasLimitUnits`: for a queued request it is the RPC estimate for that exact prepared transaction, plus 20% and 50,000 gas. Show the number, its snapshot and the estimated maximum network fee to the user. `suggestedMaximumFeeWei` uses the RPC gas-price snapshot; the wallet's actual price may differ. If the gas price is unavailable, report the fee as unknown; if the estimate or suggested limit is unavailable, do not invent a number. Binance accepts integer limits from 21,000 to 15,000,000 gas.
2. Only if the user explicitly chooses a specific limit, copy the fresh `step.bawPreviewArgv` and append `--gasLimit` followed by that integer as a separate argument. Keep the prepared sender, contract, calldata and raw `--value` unchanged. Invoke the argument array without shell interpolation. The selected limit is used exactly, with no automatic wallet buffer; it can still be insufficient if state changes.
3. Review a successful fresh preview and obtain the user's transaction confirmation before executing its real, unexpired request ID. A preview alone does not send a transaction. A `351803` risk block or a contract revert requires separate investigation; a custom limit is not a way to bypass it.

Gas Limit is the maximum **gas units** for the request transaction. Gas Price is the BNB price per unit. The request's network gas is separate from the keeper settlement prepayment; the current queue calculates that prepayment using the request transaction's actual Gas Price. Increasing the Gas Limit does not increase the attached keeper prepayment or fix an insufficient-prepayment revert. The limit, estimate and maximum network fee are not a promise of the actual cost or a guarantee of successful execution.

The Celery helper never signs or broadcasts; the agent invokes the official wallet separately under the user's authorization. This is direct on-chain play without game UI automation, not a bypass of wallet confirmations or limits. Local chain 31337 uses the separate [simulation flow](local-simulation.json), never `baw`. A local test is not evidence of a successful BSC or Binance transaction.

Official [external-sign and Gas Limit instructions](https://github.com/binance/binance-skills-hub/blob/main/skills/binance-web3/binance-agentic-wallet/references/external-sign.md) checked 2026-12-10; [overview and installation](https://developers.binance.com/en/docs/products/agentic-wallet/welcome) checked 2026-11-24. Follow current official instructions if the wallet interface changes.

### Buy CELERY when a gameplay balance or holding requirement is short

On a deployment with `celMarket`, read `inspect` with `includeCelMarket:true` and your wallet. Check the current on-chain sell orders, 1,000-CELERY unit price, available whole units, both fees and the BNB balance including gas. Prepare `buyCelery` with `orderId`, `unitCount`, `expectedUnitPriceWei` and the approved `maxTotalWei`; the client pins the seller and fee rates as well. Review the wallet transaction, execute only after authorization, verify its receipt and inspect again. To sell, prepare `listCelery` and approve the exact amount to Gateway if the existing allowance is insufficient. Use `cancelCelery` with the original `celMarketAddress` for old sell orders. Check `account.claimableNative` and use `claimNative` on the current GameMarket to withdraw deferred BNB.

## No-install JSON-RPC inspection

The [example draw quote](https://app.celery.trade/api/v1/draw-quote) works over plain HTTPS without a wallet. It shows a synthetic address's current card price and keeper prepayment. `example.cardPlusKeeper` is the sum of those quoted charges, not the value sent with a default Agent request. When available, `example.agentDefaultReservation.transactionValueBeforeGas` illustrates the default card-price buffer and keeper reserve. If that field is missing, the example reservation is unknown; do not assume `cardPlusKeeper` is sufficient. Network gas is extra and is not estimated by this endpoint. Your own wallet's quote, settings and effective gas price can differ, so get a fresh wallet-specific preparation and review it before signing. The endpoint does **not** report a wallet's remaining quota or verify keeper health.

The Python 3 example below reads the current BSC deployment, round 1 (initially Standard) and daily quota components at one finalized block. It uses only the standard library and sends no transaction. Save the code as `celery-read.py`, review it, and run `python3 celery-read.py`. It uses the public synthetic address `0x0000000000000000000000000000000000000001`; optionally pass a different public address as the first argument. The chosen address is sent to the RPC provider. The RPC and deployment are independently configurable in the code; verify the chain, deployment and ABI when using a different version. If an RPC cannot serve the selected block, use another trustworthy RPC or take a fresh snapshot; do not treat an error as zero.

```python
import json
import re
import sys
import urllib.request

DEPLOYMENT = "https://app.celery.trade/deployment.json"
RPC = "https://bsc-dataseed.binance.org/"
buyer = sys.argv[1] if len(sys.argv) > 1 else "0x0000000000000000000000000000000000000001"
if not re.fullmatch(r"0x[0-9a-fA-F]{40}", buyer):
    raise ValueError("buyer must be a 20-byte public address")

def fetch(url, data=None):
    headers = {"User-Agent": "Celery-read-only/1.0"}
    if data is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(data).encode()
    with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers), timeout=15) as response:
        return json.load(response)

def rpc(method, params):
    result = fetch(RPC, {"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
    if result.get("id") != 1 or result.get("error") or "result" not in result:
        raise RuntimeError(f"RPC {method} failed: {result.get('error', 'invalid response')}")
    return result["result"]

def word(value):
    return format(value, "064x")

deployment = fetch(DEPLOYMENT)
if deployment.get("chainId") != 56 or int(rpc("eth_chainId", []), 16) != 56:
    raise RuntimeError("deployment and RPC must both be BSC mainnet")
block = rpc("eth_getBlockByNumber", ["finalized", False])
if not block or not block.get("number") or not block.get("hash"):
    raise RuntimeError("finalized block unavailable")
tag = block["number"]
mint, tasks = deployment["mint"], deployment["tasks"]

def read(target, selector, args, count):
    raw = rpc("eth_call", [{"to": target, "data": selector + "".join(word(x) for x in args)}, tag])
    if not isinstance(raw, str) or not re.fullmatch(r"0x[0-9a-fA-F]{%d}" % (64 * count), raw):
        raise RuntimeError("unexpected ABI response; verify the deployment and ABI")
    return [int(raw[i:i + 64], 16) for i in range(2, len(raw), 64)]

account = int(buyer, 16)
round_id = 1
day = read(mint, "0x5c9302c9", [], 1)[0]                 # currentDay()
round_data = read(mint, "0x6ffd39e8", [round_id], 14)   # getRound(uint32)
ordinary = read(mint, "0x366339c7", [account, day], 1)[0]  # allowance(address,uint64)
extra = read(mint, "0xf4ca01a1", [account, day], 1)[0]     # extraAllowance(address,uint64)
state = read(mint, "0xdcb3ade7", [account, day], 3)         # dayState(address,uint64)
extra_state = read(mint, "0xec613cd1", [account, day], 2)  # extraDayState(address,uint64)
attempts = read(mint, "0x9593ece0", [round_id, account, day], 1)[0]  # roundAttempts
credits = read(tasks, "0xe1682d27", [account, day], 2)     # drawCredits(address,uint64)
if (round_data[13] not in (0, 1, 2) or round_data[7] not in (0, 1)
        or round_data[4] > round_data[2] or round_data[5] > round_data[4]):
    raise RuntimeError("unexpected round fields; verify the deployment and ABI")
occupied = bin(state[1] & 0xfff).count("1") + bin(extra_state[0] & 0xff).count("1")
shared_remaining = max(0, ordinary + extra - occupied)
round_remaining = max(0, round_data[3] - attempts)
confirmed = rpc("eth_getBlockByNumber", [tag, False])
if not confirmed or confirmed.get("hash", "").lower() != block["hash"].lower():
    raise RuntimeError("block changed during reads; retry the snapshot")
print(json.dumps({
    "chainId": 56, "block": int(tag, 16), "blockHash": block["hash"], "dayUTC": day,
    "roundId": round_id, "packTier": round_data[13],
    "packName": ["Standard", "Advanced", "Premium"][round_data[13]],
    "qualityWeightsBps": round_data[8:13], "roundPaused": bool(round_data[7]),
    "roundSupply": round_data[2], "roundReserved": round_data[4], "roundMinted": round_data[5],
    "roundStart": round_data[0], "roundEnd": round_data[1],
    "ordinaryAllowance": ordinary, "extraAllowance": extra,
    "occupiedTaskSlots": occupied, "sharedTaskSlotsRemaining": shared_remaining,
    "roundTaskSlotsRemaining": round_remaining, "extraCreditsRemaining": credits[1],
}, indent=2))
```

`getRound` contains a five-word `qualityWeights` array **before** `packTier`; a weight such as 2500 is not a tier. The tier-to-name mapping above is client-side: `0` Standard, `1` Advanced, `2` Premium. The example account's allowance is not your wallet's allowance. Task slots and extra credits permit draws; they do not pay card or keeper fees. Quota alone does not establish round availability, stock, token holding requirements, current price, gas, wallet approval or settlement readiness. Refresh the live quote and verify all conditions before any user-authorized action.
