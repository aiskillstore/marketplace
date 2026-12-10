# Celery gameplay guide

> Current gameplay parameters can change after deployment. Numeric examples below are initial candidate defaults unless explicitly stated otherwise. Read live quotes and parameter getters before a new request; inspect the saved request version and fee terms when verifying settlement. The deployed code and administrator permissions must be verified separately.

For the default AI route and Binance Agentic Wallet setup, start with [quickstart.md](quickstart.md). Agents use CLI / MCP and direct chain operations; UI pages are for human players.

This guide explains the available game modes, costs, potential rewards and risks. Examples use the initial candidate rules; live settings can change. Before acting, confirm the current configuration and fees with `inspect`. See [operations.json](operations.json) for command inputs and [economy.json](economy.json) for funds and formulas.

"Max upside" is a rule ceiling, not a forecast. In `queued-block` mode each request sets an earliest future block and the keeper normally settles the result for the original player. Block producers can influence the hash; in selected-block mode an authorized recorder can influence the outcome by choosing when to record. Settlement depends on the deployed implementation and keeper availability. See [security.md](security.md).

Current `CeleryRandom` restricts randomness reservations to allowed gameplay contracts. Legacy deployments allow anyone to record, recover or trigger the queue. The planned restricted upgrade allows the configured keeper to record or trigger, with the queue also authorized to record; only the queue can finish queued requests. Wheel spins are FIFO; other games may settle independently. Neither the queue nor a keeper can supply the result. The owner controls the allowlist for new reservations. Inspect the actual deployment and permissions.

Governance can replace the shared source and queue only after their pending jobs drain. Request IDs continue across replacements; the published `randomHistory` lists earlier sources. Historical verification uses the source and queue that handled the original request, not just the current addresses.

**CELERY supply.** The launch starts without pre-minted CELERY. Fusion and recycling issue it through an authorized contract. The initial current-supply cap is 10 billion CELERY; burns reduce current supply and make room for later issuance. `inspect.celerySupply` reports the current supply, live cap, cumulative minting and cumulative burns. Governance can change the cap, but not below current supply. If available capacity is insufficient, recycling reverts without consuming the card; a submitted fusion remains pending with its cards locked until enough capacity is available and the original result can settle.

## 1. Daily draw (mint)

**How it works.** Every draw pays BNB and queues a mint that depends on settlement processing. Each UTC day has task slots shared across packs; extra credits may be bought with CELERY or claimed from invitations and are used after available task slots. All sources share one balance, expire at the next UTC midnight after delivery and bypass the round's free-slot wallet limit. NFTs have a random quality, position (0–7), base value, affixes and set tag; each pack's initial T distribution can change. Read live allowance and `initialSetWeights(packTier)`.

**Settlement and results.** A draw sets the earliest future block; the keeper normally mints its cards, but a request can remain pending. On Random implementations supporting `supportsSelectedEntropy()`, an unrecorded request uses the latest completed eligible block at first recording; an authorized recorder can choose that time and potentially influence the outcome. Older implementations use the fixed target and missed hashes need historical-header recovery. Already recorded seeds do not change. The fee settles at mint and queued requests cannot refund. Validators may also influence the hash. See [the direct-chain flow](quickstart.md#queued-draws-chain-operations).

For current CEL fee percentages, read Gateway `currentFeePolicy(source)`. For an already queued Reforge, Upgrade or Fusion request, read that module's `requestFeePolicyVersion(id)`, then Gateway `feePolicyAt(source, version)`; later policy changes do not change the request's saved version. CEL sources are 1 for Reforge, 2 for Upgrade and 4 for Fusion.

Treasury saves the BNB draw fee's native Celery Gateway version and recipient terms with its escrow. Settlement uses those saved terms: initially the entire fee is Treasury income; the owner can configure a secondary recipient for new requests. Its BNB share is a separate claimable liability held by Celery Gateway, not an invitation reward.

**Packs and costs.** Initial Standard / Advanced / Premium regular prices are $0.60 / $1.20 / $2.50 paid in BNB, with 1,000,000 cards in each first-round supply. Across all packs, task draws and extra draws from all sources, the first three initially cost 50%, the fourth 75%, and the fifth and later draws full price. The first twelve rates are configurable; draw 13 onward always costs the regular price. CELERY buys extra credits separately, initially 200 each for purchases 1–3, 400 for 4–7, 800 for 8–12 and 1,600 from the 13th onward in each UTC day. Invitation rewards do not count as purchases and therefore do not increase this CELERY price tier. Prices, breakpoints and allocation can change; read the current quote. Advanced and Premium initially require 1,000 / 10,000 CELERY held at draw submission, not locked. Buying credits may reduce that balance.

**Keeper settlement fee.** Every queued draw, reforge, quality or T upgrade, fusion and wheel request pays a separate BNB fee to the configured keeper in the request transaction. The on-chain quote uses estimated gas units, the request's effective gas price and a configurable buffer; wheel batches are quoted as batches. The UI and Agent show the quote and a maximum; excess BNB sent with the transaction is returned immediately. The amount sent to the keeper is a fixed prepayment, not a later exact-gas refund. The wallet also pays network gas for the request transaction; any permitted manual settlement costs its caller gas. Read the live queue policy before signing.

**Daily tasks.** Initially, nine built-ins include holding at least five NFTs, completing three reforges, successfully listing three distinct cards and settling five wheel spins. The Rules owner can adjust these thresholds and the bonus threshold for the next UTC day; inspect the current day values. Repeated listing of the same token by the same player on the same UTC day counts once; each settled batch spin counts. Claim up to seven qualifying task credits; initially, claiming any seven tasks, including Agent ID and registered tasks that do not grant credits, unlocks four more shared slots; both the threshold and bonus count are configurable. Agent ID also grants a task credit plus two shared slots. The default task maximum is 3 base + 7 task + 2 Agent ID + 4 additional base + 4 bonus = 20, subject to the round's free-slot limit. Bought and invitation credits are additional and still require BNB; purchases have no daily business cap. Progress resets at UTC midnight. A base draw counts only if it settles on its request day; other actions count on their completion or settlement day. A task notification failure emits `TaskProgressFailed` and does not block draw, market, wheel, fusion, reforge or upgrade; missed task progress is not retried or compensated.

For draw, fusion, reforge and upgrade, insufficient gas before the task notification instead reverts the settlement call without `TaskProgressFailed`. A queue batch can succeed while emitting `AttemptFailed` for that still-pending job; retry its settlement only after checking the gas budget.


| Pack | Bronze | Silver | Gold | Platinum | Diamond |
|---|---:|---:|---:|---:|---:|
| Standard | 60% | 25% | 10% | 4% | 1% |
| Advanced | 25% | 40% | 22% | 10.5% | 2.5% |
| Premium | 0% | 20% | 41% | 31% | 8% |

These are the default pack odds; read each round's live `qualityWeights` and the current Rules configuration for affix quality probabilities. The fee is paid in BNB, converted from USD by an on-chain oracle at the moment of the request (a small buffer is sent and the excess is refunded); if the price feed is stale the draw is refused and nothing is charged. Separately purchased draw credits are charged in CELERY immediately.

**Income.** The current owner can recycle any unlocked card for a configured share of its stored base CELERY. Direct draws initially use the early rate (80%) until the saved draw window ends; after it, including after a trade, they use the later rate (50%). Cards without a draw window, including quality-upgrade outputs, use the later rate immediately. Rates can change; obtain a fresh quote. Recycling destroys the card and excludes affixes and sets. Pending operations block it; reforging does not extend the window. Listings, offers and transfers are blocked during the window. Burning a listed card invalidates the listing; existing offers remain escrowed until canceled.

**Initial example.** A Diamond NFT initially has a base value of 384-768 CELERY, and a card with three +50% affixes scores 2,592 CELERY. Base and affix ranges, capacity weights and round quality odds can all change; read the applicable on-chain configuration.

**Risk.** Most draws are Bronze at the default odds, and a draw may be worth less than you paid.

## 2. Fusion (merge)

**How it works.** Fuse eight NFTs of the same quality that cover all eight positions. Each NFT's score is `max(0, base + whole-CELERY affixes) x each percentage affix`. The scores are summed, then each set tag that reaches 3, 5 or 8 pieces multiplies the total by its highest reached bonus. The eight NFTs are burned and new CELERY is minted to you.

**Income.** The CELERY minted by fusion is a main way new CELERY enters the game. Initially 1% of the output is charged as a fusion fee, split equally between the wheel and Treasury by Celery Gateway. Each request saves its fee and policy version. Invitation rewards are independent of fusion.

**Initial example.** Eight Diamond NFTs scoring 2,592 each, all carrying T10 with the initial +203% bonus, would total 62,830.08 CELERY before random spread. Base ranges and set bonuses can change; pack weights can also be adjusted to include higher T tiers. Read `previewMergeRange` for the current estimate and range.

**Risk.** CELERY has no guaranteed fiat price, so the value of fusion output can move.

## 3. Reforge

**How it works.** Reroll unprotected affixes and battle attributes of one NFT in one request. Protecting ATK and one existing affix, or ATK and the element, is valid: each is one protected battle stat plus one other protected item. For ATK, DEF and SPD the current contract accepts zero, one or all three protected stats, but rejects exactly two (such as ATK and DEF). At least one item must reroll. Quality, base value, position, capacity and set tag never change. Read the current shared limit from `rules.maxReforges()`; it initially permits five uses and can be changed to 0–255.

**Costs.** The first three protected items across both groups are initially free. The first extra item costs the quality's protection fee times the reforge step; each later extra item initially costs twice the previous one. For example, a first Silver reforge adds 6 CELERY for four protected items, 18 for five, or 42 for six. Each item rounds up to the smallest CELERY unit (10⁻¹⁸ CELERY). Pay the affix and battle base fees only for groups that reroll. Positive-only multiplies the affix base fee, not protection. `reforge.freeProtectionCount()`, `reforge.protectionGrowthBps()` and the base, protection, step and multiplier settings can change; uses after the fifth reuse the fifth step. Use the unified protection mask for both groups. Read a live Reforge quote before approving. The fee stays escrowed while the queued request waits; on settlement the saved shares apply: initially 90% burns, 5% funds the wheel and 5% goes to Treasury. Queued requests cannot refund.

**Income.** A better affix set raises the NFT's fusion score and market value. Reforge itself pays nothing.

**Example at initial parameters.** A reroll can reach +50% on each percentage affix; positive-only mode never generates a negative new word. Diamond reforge fees and the possible score range change when the owner updates the rules or fee multipliers, so read the live configuration and quote.

**Risk.** A reroll can come out identical or worse, and positive-only mode does not guarantee a higher score.

## 4. Upgrade

**How it works.** Choose three NFTs with the same quality and the same position. When the result settles they are burned and you receive one NFT in that position. The probability of skipping a quality is configurable; read `upgrade.qualityOutcomes`. Its other traits reroll, with T capped at5. Diamond cannot be upgraded. Upgrades also complete the daily upgrade task.

**Costs.** Read the live `upgrade.feeByQuality` and Celery Gateway policy for Upgrade. The three NFTs and fee remain locked while pending; settlement uses the saved fee and shares, initially 90% burn, 5% wheel and 5% Treasury. Queued requests cannot refund.

**Income.** Higher-quality NFTs have higher base values, so they can score more in fusion or sell for more.

**Max upside.** Platinum to Diamond turns three NFTs into one with a 384-768 CELERY base and the same 2,592 CELERY single-NFT ceiling.

**Risk.** The new NFT can score less than the three you burned, and the fee is not refunded after completion.

### Upgrade T while retaining a card

Keep one main and provide two distinct same-quality, same-current-T materials. Positions may differ or repeat. Success raises main T by1, maximum T10, and independently adds15–20% of base ATK/DEF/SPD; failure keeps the main at its original T. Both outcomes consume the two materials and full fee. Independent growth uses the same request seed in separate random domains and is permanent; each increment is an additive percentage of the base attribute, not the current grown value. Power follows the grown total and matchup weights are normalized from the grown attributes. See [the exact formula and RPC getters](quickstart.md#nft-branches-and-ladder-preparation). TokenId, position, quality, base CELERY, affixes, base genes, reroll usage and original early-rate boundary stay unchanged.

Initial T2–T10 success rates are 95/90/85/80/70/60/50/40/30%, with no pity; the success rates, fee ratio, growth bounds and burn rate can change. Read the current quote and the request's saved terms. Both outcomes count for the upgrade task. Queued attempts cannot be refunded; settlement depends on processing and may be delayed. See [the Agent workflow](quickstart.md#cultivate-t-while-keeping-the-main-card).

## 5. NFT market

**How it works.** List an NFT for BNB or CELERY, or make an offer. Listing and accepting an offer each need one market transaction and no separate NFT approval. A listing authorizes the specified sale until expiry or explicit cancellation; revoking NFT approval does not cancel it. NFT transfers remain restricted to the exact buyer and card during the bound market's checked settlement. BNB is sent as native value through Celery Gateway; CELERY payments use its reusable approval. Buyer and seller each pay a fee based on their own CEL wallet balance: initially 5% below 1,000 CEL, 2% at 1,000 CEL, and 1% at 10,000 CEL. Buyer pays the price plus buyer fee; seller receives the price minus seller fee. An order saves its tier schedule, Gateway distribution and creator's maximum fee. Both parties are checked at settlement before payment or receipt. A batch uses pre-payment balances for all entries. An offer escrows the price plus the smaller of the buyer's approved maximum and the saved schedule's base-tier fee; cancellation refunds both, and settlement returns unused fee. For CEL offers only this offer's own escrow is added back to the buyer's balance. A fee exceeding the confirmed cap prevents settlement until the order is updated. A rejected BNB payout or offer refund becomes claimable through `claimNative`. Locked or changed NFTs cannot be settled against old orders.

If the market is replaced, listings and offers at the retired market cannot be filled. Each prior offer remains identified by its original market address and offer ID; anyone can cancel it to refund its buyer. The trusted deployment's `marketHistory` lists prior markets. Use the same listed `marketAddress` when inspecting and preparing the refund; an undeliverable BNB refund becomes the buyer's Treasury claim.

Replacing a market does not revoke previous NFT approvals or CELERY allowances granted to it. Check and revoke unwanted old approvals in the wallet; refund outstanding offers separately. An upgradeable old market may change behavior while an approval remains active.

The order also saves the corresponding CEL or BNB fee-distribution version. The BNB market fee initially goes entirely to Treasury; the owner can set a secondary recipient and share for later orders. The configured recipient can prepare `claimGatewayNative` to claim its entire Celery Gateway balance; this is separate from a seller's rejected-payout or refund claim using Treasury `claimNative`.

**Income.** Sell NFTs you drew, reforged or upgraded, or buy underpriced NFTs to fill gaps for fusion. Sale proceeds are the price minus the seller fee determined at settlement from the order's saved schedule; account for your acquisition costs and gas as well.

**Max upside.** The protocol sets no price cap: the seller chooses the price. The ceiling is whatever a buyer will pay, so no number can be guaranteed.

**Risk.** NFTs may not sell, and prices can fall.

## 6. Invites and draw credits

Register an invite code with an existing inviter's code or as a root. The choice is permanent. An invitee counts once after they bind and complete a draw. With the initial configuration, each eligible invitee earns the inviter one draw credit; the administrator can change the number of invitees and credits per group. Each new group starts with the terms saved when its first qualifying invitee bound, and retains them until completed. Check `rewardTermsAtBinding` for a bound invitee; when no group is active the displayed group target is the current setting, and an older binding may start a group under older terms.

Unclaimed rewards accumulate across days. `claimInviteCredits` claims all pending credits for the current UTC day; they expire at the next UTC midnight and every draw still requires BNB. A draw that completed before binding does not qualify. If a completion notification failed, anyone can prepare `syncInvitee` for the invitee wallet; each wallet can qualify only once. There is no CEL fusion commission.

The invitation module is an upgradeable proxy governed by the Mint owner. Verify `mint.invites()` and `invites.mint()` against the deployment. Upgrading the same proxy preserves its state, but code changes can change reward behavior. The canonical proxy keeps qualification and reward state; the Mint binds it once, while implementation upgrades preserve the ledger. A wallet address alone does not prove a distinct human.

## 7. Prize wheel (optional)

Only deployments that include a wheel contract (`wheel` in the deployment file) have this page at `/wheel`.

**How it works.** The wheel opens automatically when its pool first reaches the activation threshold (initially 10,000 CELERY; the target pool is separately 5,000 CELERY); it remains open if the pool falls later. Reuse sufficient CELERY allowance, or explicitly confirm an unlimited allowance to Celery Gateway (revocable in the wallet), then submit `spin(stake,configVersion,feePolicyVersion)` or `spinBatch(stake,count,configVersion,feePolicyVersion)` for 2–100 spins. If either confirmed version changes before inclusion, re-inspect and decide again. Batch stake is per spin and the total deducted is stake × count. Each request enters the wheel FIFO and settles independently; its payout uses the pool at that exact settlement, after preceding spins have changed the pool. Current-pool payout previews may therefore change. The candidate table includes 0x–2x in finer steps and larger prizes up to 1,000x; gross prize = stake x multiplier x `min(1, pool / targetPool)`, capped at half the pool. Initially 5% of each stake goes to Treasury, nothing is directly burned, and the remaining 95% joins the pool. The fee is included in the submitted stake; the multiplier is applied to the full stake, not the remainder. Queued spins cannot be cancelled or refunded. `inspect` reports the current and target blocks for pending queued requests.

Large batches may approach the chain or wallet transaction gas limit. If a wallet cannot submit the quoted batch, request fewer spins per transaction and confirm each one explicitly; do not silently split or retry a signed request.

The 5% is the initial stake fee, rounded up; Celery Gateway source 5 initially allocates that fee 0% burn / 0% retained by the wheel / 100% Treasury. The Treasury owner can change the stake fee and the source-5 split separately. A spin or batch saves both versions at submission; later parameter changes affect new requests, while the pool remains live. Any retained fee share stays in the wheel rather than becoming a Gateway funding reserve. Actual burn is determined by the saved Gateway policy. Read `currentWheelFeePolicy()` for new requests and `requestFeePolicyVersion(id)` and `feePolicyAt(5,version)` for a pending spin.

A 0x outcome pays no CEL. Individual outcomes, pool changes and gas affect the result; verify settled requests and payouts on chain.

**Limits.** Max bet = 0.5 x pool / 1000, so even the top multiplier cannot take more than half of the pool. Min stake is set per deployment. Read `maxBet`, `maxPrize`, `preview(stake)` and `baseReward(stake)` live before spinning.

**Income.** Hits of 20x or more are listed on the big-win board (top 20) and in the recent big wins list (latest 100, each with its transaction). The separate `wheelStatistics` contract stores the board and hit counts. If `wheel.statisticsProcessed()` is below `wheel.totalSpins()`, results have settled but statistics are still catching up; anyone can call `wheel.retryStatistics(maxCount)` to restore them in settlement order. If the statistics contract cannot be read, Agent inspection reports it as unavailable; preparing gameplay actions remains possible.

**Max upside.** The top segment is 1000x, a ceiling reachable only while the pool is at or above its target; the largest possible prize at any moment is `maxPrize()`, never more than half of the pool.

**Risk.** Outcomes vary; read the live odds, fees and pool before playing. Agents use `prepare spin`; queued-block then settles through the FIFO queue with its saved configuration and the live pool. `plan` never suggests a spin unless you pass an explicit `wheelStakeUnits` and a CELERY budget.

## Notes for agents

- Quote every number live: this guide describes the candidate configuration, and an existing deployment keeps its own rules.
- Never describe the Twitter task as verified; it is self-attested.
- Drawing, fusion, reforge, upgrade, market trading and pool actions are open to ordinary wallets. Agent ID is optional for the separate daily task and does not prove AI signing.
- Do not promise profit. Present max upside together with the risk line for each section.

## Reforge battle attributes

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

The CELERY market sells escrowed CELERY in exchange for BNB. One unit is exactly 1,000 CELERY; orders can be partially filled only in whole units. Initially each side pays 5% of the quoted BNB price: at a price of 1 BNB per unit, the buyer pays 1.05 BNB, the seller receives 0.95 BNB and 0.1 BNB goes directly to the current treasury vault. NFT-market CEL holding discounts do not apply here. Each fee is rounded up to the nearest wei per fill. The admin may change fee rates for future orders; each order keeps its own price and rates.

Use `inspect` with `includeCelMarket:true` to read paginated orders and this wallet's open orders and deferred BNB proceeds, including retired markets. Sorted results cover only the returned page; prices can change between pages. Prepare `listCelery`, `buyCelery`, `cancelCelery` or `claimCeleryProceeds`; inspect all amounts, exact fee rates, the contract and allowance before signing. Listing requires a separate exact CELERY approval to the token market, not Gateway's gameplay allowance. Reprepare and verify the approval receipt before listing. Cancellation returns unsold CELERY; a seller whose address cannot receive BNB can claim deferred proceeds to a chosen wallet. The website defaults to the connected wallet and permits a different address; confirm the full destination and amount. The claim fixes that amount; if the balance changes, inspect and confirm again. Retired markets keep both exit paths.
