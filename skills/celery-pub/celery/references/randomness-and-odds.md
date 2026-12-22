# Draws, probabilities and fairness

> Current gameplay parameters can change after deployment. Numeric examples below are initial candidate defaults unless explicitly stated otherwise. Read live quotes and parameter getters before a new request; inspect the saved request version and fee terms when verifying settlement. The deployed code and administrator permissions must be verified separately.

This document describes the repository's current **candidate** contracts and queued-block mode. It is not proof of a mainnet deployment, independent audit, unbiased randomness, or a promise of profit. Deployments can have different rules, rounds, wheel tables and administrators. Check their actual contracts and configuration before playing. All percentages below describe the configured selection under an ideal uniform-hash assumption; actual block hashes can be influenced, and modulo reduction has a very small mathematical bias.

## One request, then automatic settlement

Settlement requires a working queue and may remain pending; queued requests cannot be refunded or rerolled.

1. You authorize a draw, reforge, quality or T upgrade, random fusion, or (if enabled) wheel spin. The game records the request, beneficiary and relevant fees or locks. A draw records its quantity, round version and quality weights. Its round's pack tier selects the T-weight table. A transaction receipt for this request is **not** a completed result.
2. The game calls `CeleryRandom.reserve()`. The request receives an ID and sets its earliest eligible block to `targetBlock = requestBlock + 1`, before that block exists. The queue records the responsible game and finish function. `EntropyRequested` and `Enqueued` make the request visible.
3. The earliest settlement is `requestBlock + 2`. Verify the Random proxy implementation and its verified source at the relevant blocks. On the first eligible attempt the queue saves the preceding block number and hash for that request. Check `selectedEntropy(id)` and `EntropyBlockSelected`. If the game callback fails, a later attempt uses the same selection. The queue calls the original game's finish for the original beneficiary; no extra player signature is needed.
4. Check the queue's `Completed` **and** the game's result, transfers and fees. A successful batch transaction can contain `AttemptFailed`, `EntropyUnavailable` or a partial result. A pending request cannot be cancelled, refunded or rerolled in this mode.

The keeper triggers the settlement queue, which records the selected hash. Requests remain eligible even after 256 blocks. The keeper normally pays gas and processes ready requests in batches; its availability is not guaranteed.

The built-in games read their current random source from the shared upgrade manager. If the manager is unavailable or has not been bound, new requests and settlement cannot proceed; they do not silently switch back to an earlier source. The current replacement flow carries over the request counter only. Query the original random source for requests made before a replacement.

Draws use a shared daily BNB discount sequence. Normally they consume a task slot or a purchased credit. Each Standard request waives at most one card price. Priority is holder, streak, invitation and finally the once-per-address automatic waiver. Claimed rewards supply their own draw outside normal daily and round wallet limits. Only the automatic waiver consumes a normal slot or extra credit. The adjustable global daily cap (initially 100) applies only to claiming task 40. A claim takes a place even if unused. Once full, no more holder rewards can be claimed that UTC day. Existing rewards, streak and invitation claims and automatic waivers are unaffected. Every draw advances the discount sequence. Keeper and network gas still cost BNB. Invitation rewards never expire. Purchased credits expire at the next UTC midnight. A draw submitted before midnight can still settle afterward. Invitation rewards never increase the CELERY purchase-price tier. Prices, pack holding thresholds, task eligibility and remaining supply are checked at submission; a request covers at most twenty cards. Review the quote and maximum extra-credit use before signing. Once minted, the current owner can recycle an unlocked card at the early rate during its saved window and the later rate afterwards; it can be traded during the window. Cards without a draw window use the later rate immediately. Recycling consumes the NFT, is not a refund of the draw payment, and excludes affixes. Both rates are adjustable and must be quoted.

## How a result is computed

For a recorded request, `seedOf(id)` computes the following, with Solidity `abi.encode` and Keccak-256; a zero result is replaced by one:

```text
keccak256(abi.encode(chainId, randomAddress, consumerAddress, requestId, entropyBlock, recordedBlockHash))
```

The encoded types are `uint256, address, address, uint256, uint64, bytes32`. `entropyBlock` is the saved block for this request. Cards and other outcomes use this seed with request IDs, item indices and separate numeric domains. For a card trait the rules use `keccak256(abi.encode(seed, requestId, itemIndex, domain, subIndex))`; `GameRules` generates traits directly using the request’s saved configuration version from `GameRulesState`. Multiple cards in one draw share a seed but use distinct item indices. Domain separation does not turn block-based entropy into VRF or prevent recorder or block producer influence.

## Card draws

Read `rulesState.getConfig()` for the current ranges, weights and set bonuses. Use `rulesState.getConfigAt(version)` to check the configuration saved for a request. The Agent checks that `rules.configStore()` points to `rulesState` and that `rulesState.rules()` points back to `rules`. On an older deployment whose manifest includes `rulesEngine`, the Agent reads current configuration and quality-upgrade T weights from `rules`.


- **Quality.** Read the selected `mint.getRound(roundId).qualityWeights` before requesting. They are basis points out of 10,000; the request saves its own weights, so later round edits do not change those saved weights. A round can use, for example, Bronze / Silver / Gold / Platinum / Diamond weights of 60% / 25% / 10% / 4% / 1%; this is an example, not a guarantee that every round or draw tier uses it.
- **Position.** Root, Stem, Leaf, Heart, Seed, Bloom, Crown and Core are selected from eight positions: nominally 12.5% each.
- **Base value.** The selected quality's configured minimum and maximum are inclusive; values use 0.01 CELERY increments. Current candidate ranges are Bronze 24–48, Silver 48–96, Gold 96–192, Platinum 192–384 and Diamond 384–768 CELERY.
- **Affix count and quality.** Candidate weights for one / two / three slots are 70% / 25% / 5%. Each affix's own quality is selected using `rulesState.affixWeights()`, separate from card quality; candidate Bronze-to-Diamond weights are 60% / 25% / 10% / 4% / 1%. Kinds are chosen without replacement from eight kinds, so a card cannot repeat a kind. In the initial rules, each affix is nominally 10% negative, 10% positive whole-CELERY, and 80% positive percentage; negative values can be whole-CELERY or percentage. Read the configured ranges and exact implementation for amounts.
- **T / set tag.** Each pack can have its own weights across T1–T10. Read `rules.initialSetWeights(packTier)` for the current weights in basis points. The table shows the launch defaults.

| Draw tier | T1 | T2 | T3 | T4 | T5 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Standard | 65% | 30% | 5% | 0% | 0% |
| Advanced | 24% | 45% | 27% | 4% | 0% |
| Premium | 0% | 15% | 45% | 32% | 8% |

T6–T10 each start at 0% for all packs. For a pending or settled draw, use the request's saved rules version with `rulesState.initialSetWeightsAt(version, packTier)`. Quality upgrades cap the new T roll at T5.

Card quality, T tag and affix quality use separate tables. Battle genes also depend on the card's traits. Use `rules.initialTierGrowth(genes, tier)` to preview current growth and `rules.initialTierGrowthAt(genes, tier, version)` to check the original roll with the request's saved version and original genes.

## Other random outcomes

| Operation | Published selection and verification |
| --- | --- |
| Affix reforge | Protected slots stay fixed. Other affixes use the rule weights and unique-kind selection above. Positive-only mode changes negative rolls to positive values; it does not guarantee a better score. Read the saved request, original locked traits, mode and `ReforgeTerms.rulesVersion`. For a unified request, use only the low three mask bits for affixes: if all slots are protected, they remain unchanged; otherwise call `rules.rerollModeAt` with the saved version. |
| Battle attribute reforge | The request's protection mask determines which displayed ATK, DEF, SPD and element may change. Existing base power, accumulated T growth, protected values and the current ATK + DEF + SPD total remain fixed. Inspect the saved Reforge request, its recorded seed, the original locked card and attribute-module `GenesReforged` / `BattleStatOffsetsSet` events; the actual calculation is in Reforge, not a separate Rules reroll endpoint. It shares the reforge usage limit. |
| Quality upgrade | Three same-quality, same-position cards are consumed at settlement. For Bronze, Silver or Gold, the nominal outcome is 99.5% one quality higher and 0.5% two higher; Platinum always becomes Diamond. Read `upgrade.DOUBLE_UPGRADE_BPS()` for the live two-step chance below Platinum and `UpgradeTerms.bonusBps` for saved odds. The output's other traits are generated anew; its T is capped at T5. Candidate output T1–T5 weights are 25% / 20% / 16% / 12% / 27%; read `rulesState.upgradeSetWeights()` for the deployed values. |
| T upgrade | One main and two materials are locked; both materials and the fee are consumed on either outcome. Initial chances of reaching T8, T9 and T10 are 55%, 50% and 40% respectively. The main survives, rising one T on success and retaining its T on failure. There is no pity. Successful battle-stat growth uses a domain separate from the success roll and a distinct subindex for each stat. Read `upgrade.tierSuccessBps` and the request's saved `successBps` and Rules version; `growthBounds(version)` provides its saved range. The NFT attribute module stores the actual growth. |
| Random fusion | Eight eligible cards are consumed and CELERY is issued. The fixed seed selects an integer factor from `10000 - spreadBps` through `10000 + spreadBps`, inclusive, in one-basis-point steps; the factor applies to the saved base estimate. Read `fusion.spreadBps`, the net estimate and bounds from `previewMergeDetails`, the saved request `spreadBps` and `FusionRandomSettled`. |
| Wheel, if deployed | `wheel.preview(stake)` returns the deployed multiplier table, probability weights in parts per billion and current illustrative payouts. The seed selects a multiplier from that table. The actual payout uses the **pool at settlement**, scaled by `min(1, pool / targetPool)` and capped by `gammaBps` of the pool. A quote can change while waiting; a high multiplier is not a guarantee of that multiple of the stake. Read `SpinSettled` and the actual pool. |

Candidate values are configuration examples, not guarantees of outcomes or earnings. Read the exact round, deployed rules and live quote. The candidate wheel defaults to a 5,000 CEL target and a separate 10,000 CEL threshold for new spins and a 0.1 CEL minimum; actual deployment parameters can differ.

The initial wheel stake fee is 2% of the submitted stake, rounded up and included in that stake; the payout multiplier uses the full stake; the Celery Gateway source-5 split initially allocates that fee 0% to burn, 0% to wheel retention and 100% to Treasury. The Treasury owner can adjust the wheel fee and Gateway split independently. Each single spin or batch fixes the wheel configuration and source-5 policy versions at submission; use `requestConfigVersion(id)`, `requestFeePolicyVersion(id)` and `feePolicyAt(5,version)` to inspect the saved terms. Actual burn is determined by the saved Gateway fee split. A retained wheel share stays in the pool. The payout target is not a balance ceiling: `poolAfter = poolBefore + stake - fee + retainedShare - payout`. All settled BNB draw and market fees go to TreasuryVault.

The reference wheel table below is **not evidence that a wheel is deployed**. Its weights are from `protocol/config/wheel.json`; actual deployment parameters may differ. Multipliers apply before the live-pool scale and cap described above.

| Multiplier | Reference probability |
| ---: | ---: |
| 0× | 0.2% |
| 0.1× | 0.7% |
| 0.2× | 1% |
| 0.3× | 1.3% |
| 0.4× | 1.8% |
| 0.5× | 17.6853705% |
| 0.6× | 5% |
| 0.7× | 5.0000001% |
| 0.8× | 9% |
| 0.9× | 5% |
| 1× | 11.24% |
| 1.1× | 30% |
| 1.2× | 7.5746294% |
| 1.5× | 1% |
| 1.8× | 1% |
| 2× | 0.9965197% |
| 3× | 0.8267695% |
| 5× | 0.4133847% |
| 10× | 0.1653539% |
| 20× | 0.0620077% |
| 50× | 0.0248031% |
| 100× | 0.0082677% |
| 300× | 0.0020669% |
| 1,000× | 0.0008268% |

## Wheel settlement

Check `isOpen()` for the live condition `pool >= activationThreshold` (initially 10,000 CEL, adjustable). `activated()` records only whether the wheel has ever opened. Falling below the threshold stops new spins until the pool recovers, but does not block FIFO settlement. Each spin uses its saved configuration and the live settlement pool. The CEL payout is `min(floor(stake × multiplier × phi), floor(pool × gammaBps / 10000))`, where `phi = min(1, pool / targetPool)`. At the current 1,000× maximum multiplier and 50% pool cap, `maxBet = pool / 2000`: a 5,000 CEL pool permits 2.5 CEL per spin. The stake fee is included in the stake, and the multiplier uses the full stake.

## What can and cannot be influenced

- A block producer can influence transaction ordering, inclusion and block production. The keeper can choose when to trigger settlement after seeing candidate hashes. **This can bias outcomes** and is not Chainlink VRF.
- Once a request's hash is recorded on the canonical chain, a keeper or caller cannot choose another seed for that request. Wheel jobs must settle FIFO, yet pool changes and trigger timing can alter payouts; a failing head can block later spins. General jobs can settle out of order.
- The queue needs a caller, gas and working RPC access. A stuck consumer, token transfer restriction, unavailable historical data, or underfunded keeper can delay completion. There is no automatic refund for a stuck queued request. A chain reorganization can replace blocks, requests or results before finality; wait for appropriate confirmations and verify the canonical history again.

## Independently verify a draw

1. Verify the network, source revision and actual deployment addresses. Read `mint.coordinator()`, `random.settlementQueue()`, `settlementQueue.random()` and the consumer allowlist. On new deployments both queue and random getters return the same CeleryRandom proxy, and one `retired()` flag covers both functions. Earlier deployments may have separate addresses. Confirm the actual deployment uses queued-block mode.
2. Find `MintRequested` and `EntropyRequested` for the same request ID. Read `mint.getRequest(id)` for buyer, quantity, round ID, saved weights and state; read `random.futureRequests(id)` for the consumer and target block. Check the target equals the request transaction's block plus one.
3. Verify the Random proxy implementation and its verified source for the relevant request and recording blocks. Use `selectedEntropy(id)` and the matching `EntropyBlockSelected` event. An empty selection means no block has been recorded yet. Check that the selected block is at least the target and immediately precedes the first recording transaction, which may predate the successful settlement. Compare the saved hash with the canonical block and derive the seed using the actual block number. If the implementation or saved hash cannot be established, report the result as unknown.
4. For each zero-based card index, call `rules.generatePackAt(seed, id, index, roundId, savedQualityWeights, packTier, mint.requestRulesVersion(id))` at the relevant chain state. Compare it with the `Minted` events and NFT state at the settlement block. Later reforges, upgrades or attribute-implementation changes may change the current state; an archive RPC may be required to inspect the historical state.
5. Check the queue `Completed` event, the mint or other game result, ownership, fee settlement, burns and transfers. Recheck after your chosen confirmation depth. Read [security and on-chain verification](security.md) for broader risks and the Agent workflow.

Use the verified source and published commit for the actual deployment. Until they are available, the implementation cannot be independently checked in full; do not assume the latest repository code is the deployed version.
