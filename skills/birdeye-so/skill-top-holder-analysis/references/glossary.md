# Glossary

| Term | Meaning |
| --- | --- |
| API key | Secret from https://data.birdeye.so (Security tab). Sent as `X-API-KEY` (REST), `x-api-key` (MCP header, WebSocket query). Stored in `BIRDEYE_API_KEY`. |
| CU (compute unit) | Unit Birdeye bills per call. Each endpoint has a fixed, batch or dynamic CU rule; skills add up their calls. |
| Plan / tier | Standard (free) < Lite < Starter < Premium < Business < Enterprise. *Lowest plan* is the cheapest plan that can call an endpoint. |
| `x-chain` | Header that picks the chain (`solana`, `ethereum`, `bsc`, `base`, ...). |
| x402 | Pay-per-request alternative to an API key: the client pays in USDC per call. Needs explicit user confirmation before paying. |
| Skill | A multi-step research recipe (SKILL.md) that an agent runs through `birdeye-cli case <skill>`. |
| `--estimate-cu` | Plans the run and prints its CU without calling Birdeye. Free. |
| `--max-cu` | Refuses to run when the estimate is above this budget. |
| Holder concentration | Share of supply held by the top wallets; high concentration means a few wallets can move the price. |
| Mint / freeze authority | Solana token controls: mint can create new supply, freeze can block transfers. Present = risk signal. |
| LP (liquidity pool) | DEX pool that makes a token tradable. Thin or unlocked liquidity is a risk signal. |
| FDV | Fully diluted valuation: price × total supply. |
| Smart money | Wallets Birdeye tags for consistently profitable trading. |
| KOL | Key opinion leader wallets Birdeye tracks. |
| PnL | Profit and loss; realized (closed trades) and unrealized (open positions). |
| OHLCV | Open, high, low, close, volume candles for a time resolution. |
