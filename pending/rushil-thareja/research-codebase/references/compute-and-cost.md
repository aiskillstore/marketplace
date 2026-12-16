# Compute and cost

Adapt this into the project's `docs/compute_and_experiments.md`. Dollar limits and allowed hardware
are the user's call: ask, write them down, and date every price.

## 1. Approval rules

**Paid per-token APIs** (OpenAI, Anthropic, OpenRouter, ...): before any run of any size, show a cost
table, ask one question, wait for an explicit yes. The only exemption is a single test call to confirm
a model works.

**GPU platforms** (Modal, etc.): an estimate under the user's threshold (e.g. $10) on allowed hardware is
stated in one line, then run. Above the threshold, or on larger GPUs, multi-GPU containers, more than N
parallel containers, training/fine-tuning, or any always-on/deployed endpoint: table, ask, wait.

- There is no one-line-estimate shortcut for per-token APIs: even a $0.50 run gets the table and a yes.
- A paid smoke test is itself a run: small table (estimate marked "guess"), yes, then smoke, then the
  full table based on it.
- "Just run it" or "it's only a dollar" said before a table exists is not approval of a table.
- Provider choice: use the project's existing client for that model; else go direct to the model's
  maker. Either way pin the provider, and put it in the table.
- The threshold counts the **whole experiment**, including cold starts, downloads and a 30% margin.
  Splitting a job to stay under it is not allowed. Same-day reruns add up.
- An approval covers exactly what the table showed. Model, data, size or hardware changes, or the
  estimate rises >20% → ask again. Measured cost >20% over plan partway through → pause and ask.
- No one to approve (scheduled/unattended session): prepare code, smoke plan and table, then stop.
- Customer or licensed data goes to no outside API or GPU without explicit approval for that data and
  that service. Benchmarks with non-commercial licences: measurement only.

## 2. The cost table

| Field | Example |
|---|---|
| What and why | Score pages for 150 questions, to compare rankers |
| Where | OpenRouter, model X pinned to provider Y |
| Size | 150 questions × ~50 calls × ~3,500 input tokens |
| Unit price | $0.10/M input, $0.50/M output (looked up today) |
| Estimate | $2.60 |
| Hard cap | Stop at $4.00 (enforced in code) |
| Time | ~20 min |
| Data sent out | Benchmark text only; no customer data |
| Based on | Smoke test of 5 questions: 48 calls each, 3,400 tokens/call |
| Outputs | `experiments/2026-11-23-name/` |

Then one question: approve / approve a smaller version / don't run. Use the question tool if present.
Base the estimate on a measured smoke test; say "guess" if it isn't. After the run, report actual vs estimate.

Formulas: API = calls × (in_tok × in_price + out_tok × out_price) / 1e6 (+ fees; note cache read/write
multipliers and batch discounts). GPU = (gpu + cores × cpu + GiB × mem) $/h × hours × containers × 1.3.

## 3. Code checklist for anything that spends money

Every item lives in code, not habit:
- [ ] **Cost meter with hard cap** (`templates/costs.py`): add each call's cost from the response's usage
      data; raise `BudgetExceededError` at the cap.
- [ ] **Balance check** before a batch where the provider offers one.
- [ ] **HTTP 402 / out of credit → `OutOfCreditError`, stop and report.** Never retry it, never switch keys.
- [ ] **Timeouts** per call, **≤3 retries** with jittered exponential back-off, only on 429/5xx.
- [ ] **Bounded concurrency**: one shared `httpx.AsyncClient`, an `asyncio.Semaphore` (start ~8 in flight).
- [ ] **Response cache** (`templates/response_cache.py`): append-only JSONL keyed by model + hash of the
      canonical request body. Embeddings keyed by (model, revision, text hash).
- [ ] **Resumable**: write results per batch, skip done items on restart. Assume preemption.
- [ ] **Reproducible**: pinned model version and provider (no fallbacks), fixed seeds, raw scores logged.
- [ ] **Data rules**: provider data-collection off where offered; no customer data unless approved.
- [ ] **Spend log**: write `spend.json` (calls, tokens, cost per stage) into the run folder.
- [ ] Request bodies for unusual endpoints copied from a known-good client, not written from memory.

Async call skeleton:
```python
async def call(client, sem, url, body, meter, cache, tries=3):
    key = request_key(body["model"], body)
    if (hit := cache.get(key)) is not None:
        return hit
    async with sem:
        for attempt in range(tries):
            r = await client.post(url, json=body, timeout=10)
            if r.status_code == 402:
                raise OutOfCreditError("out of credit: stop and report")
            if r.status_code in (429, 500, 502, 503, 504):
                await asyncio.sleep(0.5 * 2**attempt + random.random() * 0.25)
                continue
            r.raise_for_status()
            data = r.json()
            meter.add(cost_of(data["usage"]))
            cache.put(key, data)
            return data
    raise ProviderError(f"gave up after {tries} tries")
```

## 4. GPU jobs (Modal-style)

- Run with `modal run` (add `--detach` for long jobs); never `deploy` an experiment.
- Explicit GPU string (`A100-40GB`, not `A100`), a `timeout`, `max_containers` ≤ the allowed cap,
  `scaledown_window` short, `min_containers=0`. API names change between versions: check current docs.
- Load weights once per container (`@app.cls` + `@modal.enter()`), weights on a volume (`HF_HOME`).
- Fan out with `.map()` over **batches**, not single items. Sort texts by length, batch by token count.
- Skip ids already written to the output volume; copy results off the volume when done.
- Afterwards: `modal app list`, stop anything you started, note what stays on volumes.
- Never run experiments on a production machine.

## 5. Never pay twice

- Cache every paid response and embedding; the most common waste is re-embedding a corpus.
- Log raw probabilities/scores so threshold sweeps and new rankers are offline.
- One paid scoring pass over a superset, then compute the whole grid from cache.
- Batch APIs (often 50% off) for anything not latency-sensitive; prompt caching for shared prefixes.
- Output tokens cost several times input: keep outputs short and structured.

For login nodes and scheduled GPU jobs, follow [the cluster guide](cluster.md). Include it in the project compute guide when adapting these references.
