# Celery gameplay guide

> Current gameplay parameters can change after deployment. Numeric examples below are initial candidate defaults unless explicitly stated otherwise. Read live quotes and parameter getters before a new request; inspect the saved request version and fee terms when verifying settlement. The deployed code and administrator permissions must be verified separately.

For the default AI route and Binance Agentic Wallet setup, start with [quickstart.md](quickstart.md). Agents use CLI / MCP and direct chain operations; UI pages are for human players.

This guide explains the available game modes, costs, potential rewards and risks. Examples use the initial candidate rules; live settings can change. Before acting, confirm the current configuration and fees with `inspect`. See [operations.json](operations.json) for command inputs and [economy.json](economy.json) for funds and formulas.

"Max upside" is a rule ceiling, not a forecast. In `queued-block` mode the keeper normally settles the result for the original player. A request sets only the earliest eligible block. When the configured keeper first processes a ready request, the queue saves the hash of the latest completed eligible block. Requests remain eligible after 256 blocks. Retries reuse the saved selection. Keeper timing, block producers and reorganizations can influence the hash. Settlement depends on keeper availability. See [security.md](security.md).

Current `CeleryRandom` restricts randomness reservations to allowed gameplay contracts. Only the configured keeper can trigger the queue, which records the latest completed eligible block and finishes queued requests. Wheel spins are FIFO; other games may settle independently. The owner controls the allowlist for new reservations. Inspect the actual deployment and permissions.

Governance can replace the shared source and queue only after their pending jobs drain. Request IDs continue across replacements; `randomHistory` is an informational list supplied by the deployment and is not independently authenticated. The Agent does not verify receipts involving a previous random source or queue: `historicalSourceProblem` explains the limitation and `verified` remains false. Inspect the original source, queue and transaction independently on an archival RPC or explorer.

**CELERY supply.** The launch starts without pre-minted CELERY. Fusion and recycling issue it through an authorized contract. The initial current-supply cap is 10 billion CELERY; burns reduce current supply and make room for later issuance. `inspect.celerySupply` reports the current supply, live cap, cumulative minting and cumulative burns. Governance can change the cap, but not below current supply. If available capacity is insufficient, recycling reverts without consuming the card; a submitted fusion remains pending with its cards locked until enough capacity is available and the original result can settle.

## 1. Daily draw (mint)

**How it works.** Card prices are quoted in BNB and each draw queues a mint that depends on settlement processing. Each Standard request waives at most one card price. Priority is holder, streak, invitation and finally the once-per-address automatic waiver. Claimed rewards supply their own draw outside normal daily and round wallet limits. Only the automatic waiver consumes a normal slot or extra credit. The adjustable global daily cap (initially 100) applies only to claiming task 40. A claim takes a place even if unused. Once full, no more holder rewards can be claimed that UTC day. Existing rewards, streak and invitation claims and automatic waivers are unaffected. Each draw advances the shared discount sequence; keeper and network gas are payable. Eligibility can change before submission. Each UTC day has task slots shared across packs. Purchased credits are used after available task slots. Purchased credits expire at the next UTC midnight and bypass the round wallet limit. Invitation rewards have their own balance and never expire. NFTs have a random quality, position (0–7), base value, affixes and set tag; each pack's initial T distribution can change. Read live allowance and `initialSetWeights(packTier)`.

**Settlement and results.** A draw sets the earliest eligible block; the keeper normally mints its cards, but a request can remain pending. A waiting animation is not proof of a result. The fee settles at mint and queued requests cannot refund. Validators and reorganizations can influence the hash. See [the direct-chain flow](quickstart.md#queued-draws-chain-operations).

**After settlement.** Match the `Minted` events to your request ID and wallet. Inspect each `tokenId` to check ownership and listing status. Keep the card, use `advise` to identify missing positions for fusion, review market orders, or quote `recycle` for a card you are willing to burn. No additional spending or sale is implied by drawing.

For current CEL fee percentages, read Gateway `currentFeePolicy(source)`. For an existing request, match the controller address and request ID to the `ReforgeTerms`, `UpgradeTerms` or `FusionTerms` event. Pass its `feePolicyVersion` to Gateway `feePolicyAt(source, version)`. Source 1 is Reforge, 2 covers both Upgrade modes and 4 is Fusion. GameTreasury settles reforge and upgrade fees from existing escrow. Fusion mints the fee directly to GameTreasury.

For draw credits, verify a single CEL transfer from the player to GameTreasury before Gateway emits `CeleryPaymentRouted` for Tasks. For NFT sales paid in CEL, Market receives the purchase payment and transfers the combined fees to GameTreasury. For wheel spins, check the payout first, then the transfer from Wheel to GameTreasury for the fee less the retained share. A fully retained fee requires no transfer.

Match Gateway's `FeeDistributed` to GameTreasury's `DirectGameFeeRecorded` for each request. Check positive amounts against CEL transfers from GameTreasury to the zero address for burns, TreasuryVault for protocol income and the wheel for external pool funding. Gateway spends the allowance without taking custody of CEL.

**Card request history.** Read `requestStatus(id)` on the original controller. For status 1 or 3, inspect the submission transaction for the matching request and terms events, plus `GameplayLockReserved` from the NFT contract. Distinguish `TierUpgradeRequested` from `UpgradeRequested` on the shared upgrade controller. For status 3, also check `CardSettled` and the corresponding result event in the same settlement transaction. When verifying a keeper batch, match all evidence within the individual job. If logs are unavailable, use an archival RPC and verify the same request again.


GameTreasury holds the BNB price until settlement, then forwards it in full to TreasuryVault. The keeper reward is separate.

**Packs and costs.** Initial Standard / Advanced / Premium regular prices are $0.60 / $1.20 / $2.50 paid in BNB, with 1,000,000 cards in each first-round supply. Across all packs, task draws and extra draws from all sources, the first three initially cost 50%, the fourth 75%, and the fifth and later draws full price. The first twelve rates are configurable; draw 13 onward always costs the regular price. CELERY buys extra credits separately, initially 200 each for purchases 1–3, 400 for 4–7, 800 for 8–12 and 1,600 from the 13th onward in each UTC day. Invitation rewards do not count as purchases and therefore do not increase this CELERY price tier. Prices, breakpoints and allocation can change; read the current quote. At submission, the initial holding requirements are 1,000 CELERY for Advanced and 3,000 CELERY for Premium. The draw leaves these balances unlocked. Buying credits may reduce that balance.

**Keeper settlement fee.** Every queued draw, reforge, quality or T upgrade, fusion and wheel request pays a separate BNB fee to the configured keeper in the request transaction. The on-chain quote uses estimated gas units, the request's effective gas price and a configurable buffer; wheel batches are quoted as batches. The UI and Agent show the quote and a maximum; excess BNB sent with the transaction is returned immediately. The amount sent to the keeper is a fixed prepayment, not a later exact-gas refund. The wallet also pays network gas for the request transaction; manual settlement still costs the caller gas. Read the live queue policy before signing.

Claim task 40 once per UTC day while holding the configured CEL balance (initially 100 CEL); its Standard card-price waiver expires at the next UTC midnight. Claim task 0 on seven consecutive UTC days to unlock task 41. Missing a day resets an incomplete streak. At seven the streak stays locked until you explicitly claim task 41, which resets progress and grants one non-expiring Standard card-price waiver. Spend it before claiming another. Tasks 40 and 41 grant separate rewards outside the ordinary allowance. Read `inspect.account.streakStatus` and `inspect.account.freeStandardOffer` for progress, balances and the next applicable waiver.

**Daily tasks.** The daily allowance starts at 6 slots (3 base + 3 extra). Built-in claims bring it to 19 without Agent ID or 20 with task 39. Each request holds at most 20 cards.

Tasks 0 (check-in), 1 (base draw settled on its UTC request day), 2 (hold 5 NFTs), 7 (list 3 different NFTs), 8 (settle 5 wheel spins) and 39 (verify Agent ID) each grant one slot. Tasks 3 (fusion), 4 (settle 2 reforges), 5 (draw 4 different positions of one quality) and 6 (settle a quality or T upgrade) each grant two. Each spin in a batch counts. Read `inspect.account.taskThresholds` for the current targets. The round wallet limit applies to these slots. Purchased credits and claimed Standard rewards can supply additional draws.

Task 2 uses the wallet’s card balance at claim time, including cards received through purchases or transfers. Task 5 counts only your own settled draws. All packs contribute, with each position counted once per quality on the UTC request day. Recycling and transfers preserve progress. Market purchases never count toward task 5. Claim before 00:00 UTC. Late settlement updates only the previous record and cannot reopen the claim.

For direct contract reads, use `DailyTasks.collectionProgress(player, day)` for the highest distinct position count in one quality, `GameRules.taskThresholds(day)` for the target in the fifth field and `DailyTasks.taskStatus(player, day, 5)` for claimability. Read free Standard eligibility from `DailyTasks.freeStandardStatus(player)`.

Fusion, reforge and upgrade progress uses the settlement day. A missed task notification emits `TaskProgressFailed` and the completed gameplay action stands.

Fusion, Reforge and both Upgrade modes report to the task contract returned by `mint.tasks()` at settlement. For draw, fusion, reforge and upgrade, insufficient gas before the task notification instead reverts the settlement call without `TaskProgressFailed`. A queue batch can succeed while emitting `AttemptFailed` for that still-pending job; retry its settlement only after checking the gas budget. A listing with insufficient gas before its task notification also reverts; verify the listing receipt before treating it as active.


| Pack | Bronze | Silver | Gold | Platinum | Diamond |
|---|---:|---:|---:|---:|---:|
| Standard | 60% | 25% | 10% | 4% | 1% |
| Advanced | 25% | 40% | 22% | 10.5% | 2.5% |
| Premium | 0% | 20% | 41% | 31% | 8% |

These are the default pack odds; read each round's live `qualityWeights` and the current Rules configuration for affix quality probabilities. DailyMint reads the Chainlink BNB/USD feed when submitting a paid draw. Check `mint.feed()` against `deployment.priceFeed`. For a price reference, read `mint.latest()` and divide the raw price by 10 to the power of `mint.feedDecimals()`. For a positive USD amount scaled to 18 decimals, `mint.quoteWei(amount)` rounds the BNB requirement up to whole wei. Use `mint.quoteMint` to include the buyer's discounts. A stale price prevents a paid draw. A free quote skips the feed. Both kinds require keeper and network gas fees. Separately purchased draw credits are charged in CELERY immediately.

**Recycling.** The current owner may recycle an unlocked card for a share of its stored base CELERY. At the initial rates, a direct draw with a base value of 100 CELERY pays 70 CELERY before minute 10, 50 CELERY from minute 10 until minute 60, and 30 CELERY from minute 60 onward. The clock starts at mint. Trading and reforging preserve the deadline. Cards without a draw window, including quality-upgrade outputs, immediately use the last rate. Recycling burns the card and invalidates listings. Affixes and sets do not change the payout.

Check `fusion.recyclePolicy()` for current rates and the length of the middle tier. The middle tier applies whenever the card has positive time left and at most `middleSeconds` remaining. `previewRecycle` returns the live amount, the full window deadline and the revision. `prepare.details.recycle.rateUntil` marks the next scheduled rate change and is null for the final tier. Review the quote again if that time passes before signing.

**Initial example.** A Diamond NFT initially has a base value of 384-768 CELERY, and a card with three +50% affixes scores 2,592 CELERY. Base and affix ranges, capacity weights and round quality odds can all change; read the applicable on-chain configuration.

**Risk.** Most draws are Bronze at the default odds, and a draw may be worth less than you paid.

## 2. Fusion (merge)

**How it works.** Fuse eight NFTs of the same quality that cover all eight positions. Each NFT's score is `max(0, base + whole-CELERY affixes) x each percentage affix`. The scores are summed, then each set tag that reaches 3, 5 or 8 pieces multiplies the total by its highest reached bonus. The eight NFTs are burned and new CELERY is minted to you.

**Income.** The CELERY minted by fusion is a main way new CELERY enters the game. Initially 1% of the output is charged as a fusion fee, split equally between the wheel and TreasuryVault by GameTreasury. Each request saves its fee and policy version. Invitation rewards are independent of fusion.

**Initial example.** Eight Diamond NFTs scoring 2,592 each, all carrying T10 with the initial +203% bonus, would total 62,830.08 CELERY before random spread. Base ranges and set bonuses can change; pack weights can also be adjusted to include higher T tiers. Read `previewMergeDetails` once for net `userOutput`, `minimum` and `maximum`.

**Risk.** CELERY has no guaranteed fiat price, so the value of fusion output can move.

## 3. Reforge

**How it works.** Reroll unprotected affixes and battle attributes of one NFT in one request. Protecting ATK and one existing affix, or ATK and the element, is valid: each is one protected battle stat plus one other protected item. For ATK, DEF and SPD the current contract accepts zero, one or all three protected stats, but rejects exactly two (such as ATK and DEF). At least one item must reroll. Quality, base value, position, capacity and set tag never change. Read the current shared limit from `rules.maxReforges()`; it initially permits five uses and can be changed to 0–255.

**Costs.** The first three protected items across both groups are initially free. The first extra item costs the quality's protection fee times the reforge step; each later extra item initially costs twice the previous one. For example, a first Silver reforge adds 6 CELERY for four protected items, 18 for five, or 42 for six. Each item rounds up to the smallest CELERY unit (10⁻¹⁸ CELERY). Pay the affix and battle base fees only for groups that reroll. Positive-only multiplies the affix base fee, not protection. `reforge.freeProtectionCount()`, `reforge.protectionGrowthBps()` and the base, protection, step and multiplier settings can change; uses after the fifth reuse the fifth step. Use the unified protection mask for both groups. Read a live Reforge quote before approving. The fee stays escrowed while the queued request waits; on settlement the saved shares apply: initially 90% burns, 5% funds the wheel and 5% goes to Treasury. Queued requests cannot refund.

**Income.** A better affix set raises the NFT's fusion score and market value. Reforge itself pays nothing.

**Example at initial parameters.** A reroll can reach +50% on each percentage affix; positive-only mode never generates a negative new word. Diamond reforge fees and the possible score range change when the owner updates the rules or fee multipliers, so read the live configuration and quote.

**Risk.** A reroll can come out identical or worse, and positive-only mode does not guarantee a higher score.

## 4. Upgrade

**How it works.** Choose three NFTs with the same quality and the same position. When the result settles they are burned and you receive one NFT in that position. The two-step chance for Bronze through Gold is `upgrade.DOUBLE_UPGRADE_BPS()`. Confirm the effective `bonusBps` in `quoteUpgrade`. Platinum always advances one step. Its other traits reroll, with T capped at5. Diamond cannot be upgraded. Upgrades also complete the daily upgrade task.

**Costs.** Initial fees are 19.29, 38.57, 77.14 and 154.28 CELERY for Bronze, Silver, Gold and Platinum inputs respectively. Read the live `upgrade.feeByQuality` and Celery Gateway policy for Upgrade. The three NFTs and fee remain locked while pending; settlement uses the saved fee and shares, initially 90% burn, 5% wheel and 5% Treasury. Queued requests cannot refund.

**Income.** Higher-quality NFTs have higher base values, so they can score more in fusion or sell for more.

**Max upside.** Platinum to Diamond turns three NFTs into one with a 384-768 CELERY base and the same 2,592 CELERY single-NFT ceiling.

**Risk.** The new NFT can score less than the three you burned, and the fee is not refunded after completion.

### Upgrade T while retaining a card

Keep one main card and provide two other cards of the same quality and current T. Positions may differ or repeat. Success raises the main card by one tier, up to T10. Each stat gains an independently rolled percentage of its base value. The initial range is 15–20%. Read `rules.growthBounds(version)` for the request's saved range. Failure leaves the main card at its original T. Both outcomes consume the two materials and the full fee.

Each growth increment is permanent. Power follows the grown total and matchup weights are normalized from the grown attributes. See [the exact formula and RPC getters](quickstart.md#nft-branches-and-ladder-preparation). Token ID, position, quality, base CELERY, affixes, base genes, reroll usage and the original recycle deadline stay unchanged.

Initial T2–T10 success rates are 95/90/85/80/70/60/55/50/40%, with no pity; the success rates, fee ratio, growth bounds and burn rate can change. Read the current quote and the request's saved terms. Both outcomes count for the upgrade task. Queued attempts cannot be refunded; settlement depends on processing and may be delayed. See [the Agent workflow](quickstart.md#cultivate-t-while-keeping-the-main-card).

## 5. NFT market

**How it works.** The seller lists an NFT at a fixed BNB or CELERY price in one transaction. No separate NFT approval is required. A listing authorizes the specified sale until expiry or explicit cancellation; revoking NFT approval does not cancel it. NFT transfers remain restricted to the exact buyer and card during the bound market's checked settlement. BNB is sent as native value through Celery Gateway; CELERY payments use its reusable approval. Buyer and seller each pay a fee based on their own CEL wallet balance: initially 3% below 1,000 CEL, 2% at 1,000 CEL, and 1% at 10,000 CEL. Buyer pays the price plus buyer fee; seller receives the price minus seller fee. An order saves its tier schedule, Gateway distribution and creator's maximum fee. Both parties are checked at settlement before payment or receipt. A batch uses pre-payment balances for all entries. A fee exceeding the confirmed cap prevents settlement until the order is updated. A rejected BNB payout becomes claimable through `GameMarket.claimNative`. Locked or changed NFTs cannot be settled against old orders.

Use `listBatch` to list up to 20 owned, unlocked cards with one expiry and asset. Order IDs strictly from smallest to largest, pairing every price and seller fee cap with its token ID. For both `list` and `listBatch`, omitted CELERY prices use `traits.baseValue` at full precision without affixes. Card Value adds flat affixes to base value, then multiplies by each percentage factor. Single-card recycling only uses base value. BNB requires an explicit price in wei per card. The batch creates all listings together or none, without replacing a live order. Cards may sell separately, and each uses its own `cancelListing`.

If the market is replaced, the retired market stops accepting purchases. Create new listings on the current market.

Replacing a market does not revoke previous NFT approvals or CELERY allowances granted to it. Check and revoke unwanted old approvals in the wallet. An upgradeable old market may change behavior while an approval remains active.

CEL orders retain their Gateway policy version. BNB orders use version 0 and pay all fees to TreasuryVault. For deferred seller proceeds, use `GameMarket.claimNative` and verify the Treasury payout.

**Income.** Sell NFTs you drew, reforged or upgraded, or buy underpriced NFTs to fill gaps for fusion. Sale proceeds are the price minus the seller fee determined at settlement from the order's saved schedule; account for your acquisition costs and gas as well.

**Max upside.** The protocol sets no price cap: the seller chooses the price. The ceiling is whatever a buyer will pay, so no number can be guaranteed.

**Risk.** NFTs may not sell, and prices can fall.

## 6. Invites and draw credits

Register an invite code with an existing inviter's code or as a root. The choice is permanent. Each invitee counts once when a draw with at least one paid card settles after binding. Mixed draws qualify. Keeper fees and gas alone do not qualify. Each eligible invitee earns the inviter one free Standard draw by default. The administrator can change the number of invitees and rewards per group. Each new group starts with the terms saved when its first qualifying invitee bound, and retains them until completed. Check `rewardTermsAtBinding` for a bound invitee; when no group is active the displayed group target is the current setting, and an older binding may start a group under older terms.

`claimInviteCredits` calls `claimAllCredits()` to collect every pending reward. Pending and claimed rewards never expire. Check `account.referral.pendingDrawCredits` before claiming. `claimedDrawCredits` is the cumulative amount claimed. `inviteFreeCredits` is the available free Standard balance. Credits already claimed under the previous rules retain their original expiry and do not convert. Each request can waive one card price. Keeper fees and gas still apply.

The contract checks `mint.lastPaidDraw(invitee) > invites.drawsAtBinding(invitee)`. The paid marker is the total completed card count at the end of the latest settlement that included a paid card. If a completion notification failed, anyone can prepare `syncInvitee` for the invitee wallet; each wallet can qualify only once. There is no CEL fusion commission.

Invitations and tasks share the upgradeable DailyTasks proxy on this deployment. Verify `mint.invites()` and `invites.mint()` against the deployment. Upgrading the same proxy preserves its state, but code changes can change reward behavior. The canonical proxy keeps qualification and reward state; the Mint binds it once, while implementation upgrades preserve the ledger. A wallet address alone does not prove a distinct human.

## 7. Prize wheel (optional)

Only deployments that include a wheel contract (`wheel` in the deployment file) have this page at `/wheel`.

**How it works.** Check `isOpen()` before each spin. New spins require the live pool to meet the adjustable `activationThreshold` (initially 10,000 CELERY). Below it, the wheel stops accepting new spins and reopens automatically when the pool recovers. Queued spins can still settle in FIFO order. The separate `targetPool` starts at 5,000 CELERY. Reuse sufficient CELERY allowance, or explicitly confirm a payment-sized allowance to Celery Gateway (revocable in the wallet), then submit `spin(stake,configVersion,feePolicyVersion)` or `spinBatch(stake,count,configVersion,feePolicyVersion)` for 2–100 spins. If either confirmed version changes before inclusion, re-inspect and decide again. Batch stake is per spin and the total deducted is stake × count. Each request enters the wheel FIFO and settles independently; its payout uses the pool at that exact settlement, after preceding spins have changed the pool. Current-pool payout previews may therefore change. The candidate table includes 0x–2x in finer steps and larger prizes up to 1,000x; gross prize = stake x multiplier x `min(1, pool / targetPool)`, capped at half the pool. Initially 2% of each stake goes to Treasury, rounded up. The remainder joins the pool with no direct burn. The fee is included in the submitted stake; the multiplier is applied to the full stake, not the remainder. Queued spins cannot be cancelled or refunded. `inspect` reports the current and target blocks for pending queued requests.

Large batches may approach the chain or wallet transaction gas limit. If a wallet cannot submit the quoted batch, request fewer spins per transaction and confirm each one explicitly; do not silently split or retry a signed request.

The initial stake fee is 2%, rounded up. Celery Gateway source 5 initially allocates that fee 0% burn / 0% retained by the wheel / 100% Treasury. The Treasury owner can change the stake fee and the source-5 split separately. A spin or batch saves both versions at submission; later parameter changes affect new requests, while the pool remains live. Any retained fee share stays in the wheel. GameTreasury burns the share specified by the saved Gateway policy. Read `currentWheelFeePolicy()` for new requests and `requestFeePolicyVersion(id)` and `feePolicyAt(5,version)` for a pending spin.

A 0x outcome pays no CEL. Individual outcomes, pool changes and gas affect the result; verify settled requests and payouts on chain.

**Limits.** Max bet = 0.5 x pool / 1000, so even the top multiplier cannot take more than half of the pool. Min stake is set per deployment. Read `maxBet`, `maxPrize`, `preview(stake)` and `baseReward(stake)` live before spinning.

**Wheel results.** The wheel records payouts and hit counts in the same settlement. The latest 100 hits at 20× or higher appear newest first. A single `spinCounts()` read reports lifetime settled spins, positive CEL payouts (including payouts below the stake), and hits at 20× or higher for this wheel. These counts span table changes. The current table shows historical counts by multiplier. The `wheel` and `wheelStatistics` keys identify one proxy. If settlement fails, the keeper retries that spin with the recorded randomness before moving to the next one.

**Max upside.** The top segment is 1000x, a ceiling reachable only while the pool is at or above its target; the largest possible prize at any moment is `maxPrize()`, never more than half of the pool.

**Risk.** Outcomes vary; read the live odds, fees and pool before playing. Agents use `prepare spin`; queued-block then settles through the FIFO queue with its saved configuration and the live pool. `plan` never suggests a spin unless you pass an explicit `wheelStakeUnits` and a CELERY budget.

## Notes for agents

- Quote every number live: this guide describes the candidate configuration, and an existing deployment keeps its own rules.
- Include task 5 in a batch when its on-chain collection progress meets the target and the claim is authorized.
- Drawing, fusion, reforge, upgrade, market trading and pool actions are open to ordinary wallets. Agent ID is optional for the separate daily task and does not prove AI signing.
- Do not promise profit. Present max upside together with the risk line for each section.

## Reforge battle attributes

`quoteUnifiedReforge(tokenId, mask, positiveOnly)` returns the CEL fee and `rulesVersion`. Pass that version as the final argument of `requestUnifiedReforge`. If the rules change before submission, review the new quote even when the fee stays the same. An accepted request keeps its saved version through settlement.

The NFT detail page and `requestUnifiedReforge` let you protect affixes, ATK, DEF, SPD and element in one list. All unchecked items reroll together, using one random request and one shared reforge use. Mask bits 0..2 protect actual affixes; 3, 4, 5 and 6 protect displayed ATK, DEF, SPD and element. For example, ATK plus the first existing affix is mask `9`, and ATK plus element is mask `72`; both protect one battle stat and one other item. ATK plus DEF is mask `24` and is rejected. Reforge preserves the card's current displayed ATK+DEF+SPD total and each protected displayed value. The current contract rejects exactly two protected battle stats: with a fixed total, the third would also be fixed. Choose zero, one or all three, and leave at least one item unprotected. The 1,000-point internal normalized weights are not a cap on displayed stats. Saved T growth multipliers and base P remain unchanged; later T upgrades can increase the total. Signed reforge offsets in the NFT state preserve the exact values and are also used by rendering and battle. Results can be identical or worse. The live `quoteUnifiedReforge` includes the base fees of rerolled groups and any protection surcharge beyond the live free count; positive-only affects the affix base and unprotected affixes only. Reforging invalidates listings and does not require an arena deployment. Use the unified reforge entry point.

## Ladder / Season (experimental, not the default play path)

The main site only offers `/ladder-preview`, a product preview. The following describes experimental contracts, not a live public season. A deployed optional arena address alone is not an instruction to enter a match.

Each player can have one OPEN, REQUESTED or READY match across all seasons. Three owned, unlocked cards form a lineup. XP is the only ranking score: tier thresholds are 600/960/1020/1080, and the corresponding fee is 5/10/15/20 CELERY per player. Only the same tier can match, within 100 XP and the 1.12 strength ratio band. Losses reduce XP immediately (floor600); promotion/demotion changes the next entry fee. Skipped seasons apply a soft reset for each missed season.

`createChallenge` reserves three cards and a fixed tier fee; `acceptChallenge` adds three cards and the same fee and requests randomness. The cards stay owned by the players. READY matches settle permissionlessly: the winner receives1.6f credit and the same-tier pool receives0.4f; a draw credits0.8f to each player and0.4f to the pool. There is no battle burn. Cancellation or an unfulfilled request (after acceptedAt + 24h + 1h grace, i.e. 25h) returns the full stake as credit. Claim credit separately; the initiator pays gas. After freezing, settlement changes funds but leaves XP/qualification unchanged.

Each14-day season has four independent pools and trees, freezes48h after ending, and uses a48h root challenge window. Qualification requires total20 games/10 distinct opponents plus10 games/6 distinct opponents in the final tier. Tier migration may remove qualification; fewer than20 qualified players or an empty tier pool causes VOID. Every qualified player gets linear weight n..1. For distributable D and W=n(n+1)/2, reward(index)=floor(D/W)*(n-index); tails roll to the current ACTIVE same tier. A claim includes `seasonId,tier,index,player,xp,proof`; anyone may submit, but only player receives money. Reconstruct proofs from the published leaves and compare with the actual root. ORDER, LEAF and EMPTY only prove fraud when the proposed tree's data is available; an arbitrary unknown hash cannot be disproved by a correct local tree.

After a battle reforge completes, `BattleRules.tokenBattleData(nft, tokenId)` returns the last battle-attribute change time (including successful T upgrades), which must be strictly older than a challenge before accepting it. There is no promised benefit or expected income from genes reforging.

The Arena contract has one pause for its new operations. Cancelling, refunding and settling continue under their usual state and ownership rules. CELERY transfers use standard ERC-20 behavior in this implementation.

### Season recovery and proposer funds

Finalization holds the proposer bond and bounty until the first successful reward claim. Anyone may claim for a player; funds go only to that player. The proposer then collects its credit with `claimCredit` (source `season`). If no reward has been claimed by `finalizedAt + claimGrace()` (7 challenge windows; normally 14 days), anyone may call `finalizeSeason` again to void the tier and roll its remaining rewards, bond and bounty into the current active season at the same tier. A successful claim permanently closes this recovery path. If nobody proposes by freeze + `proposalTimeout()` (15 challenge windows; normally 30 days), `finalizeSeason` can void that tier too.

This recovers roots with no claimable proofs; it does not prove that every leaf is publicly available. A proposer publishing one claimable leaf while withholding the rest can still defeat the no-claims recovery condition. Full tree publication and independent challenge monitoring remain required.

### CELERY token market

The same GameMarket proxy serves NFT listings and fixed-price CELERY sell orders. The latter exchange escrowed CELERY for BNB. One unit is exactly 1,000 CELERY; orders can be partially filled only in whole units. Initially each side pays 5% of the quoted BNB price: at a price of 1 BNB per unit, the buyer pays 1.05 BNB, the seller receives 0.95 BNB and 0.1 BNB goes through GameTreasury to the current treasury vault. NFT-market CEL holding discounts do not apply here. Each fee is rounded up to the nearest wei per fill. The admin may change fee rates for future orders; each order keeps its own price and rates.

Use `inspect` with `includeCelMarket:true` to read paginated orders and this wallet's open orders, including those on retired markets. The price sort applies only to the returned page. Use `listCelery` after checking the unit price and both fee rates. A buyer can fill one unit at a time, so the unit price must leave at least 1 wei after rounding the seller fee up. Use the existing Gateway allowance or approve the exact amount to Gateway and prepare again after verification. Gateway transfers the units directly into GameTreasury. Verify MarketCeleryEscrowed on listing and MarketCeleryReleased on each fill or cancellation. For a purchase, `buyCelery` calls `buyCel` with the order ID, number of units, price per unit and maximum total in wei.

To recover unsold units, use `cancelCelery` with the original `celMarketAddress`. If a seller cannot receive BNB, Treasury records a credit. Check `account.claimableNative`, verify the recipient and use `claimNative` to withdraw the full balance.
