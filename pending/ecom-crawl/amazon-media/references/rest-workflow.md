# REST workflow

Base URL: `https://amzdownloader.com/api/v1`. Send `Authorization: Bearer YOUR_AMZDOWNLOADER_API_KEY` only to this origin.

| Method and path | Purpose | Credits |
| --- | --- | --- |
| `POST /scrapes` | Extract one product URL or return compatible cached media | 1 on success |
| `GET /scrapes/{jobId}` | Read an owned job status | 0 |
| `GET /scrapes/{jobId}/result` | Read that job's result or pending status | 0 additional |
| `GET /products/{asin}/media` | Read cached product media without scheduling work | 1 on success |
| `POST /videos/convert` | Convert a supported Amazon HTTPS playlist to MP4 | 1 on success |
| `GET /usage` | Inspect shared account credits and API usage | 0 |
| `GET /health` | Read gateway health | 0 |
| `GET /capabilities` | Read enabled marketplaces and capabilities | 0 |
| `GET /openapi.json` | Read the public contract | 0 |

Extraction input is `{url, include?, renderMode?, refresh?}`. `include` has boolean `productImages`, `variantImages`, `productVideos`, `relatedVideos` and `creatorVideos` fields. Conversion input is `{url, country?}`. Pass the optional `Idempotency-Key` header for charged operations.

HTTP `200` extraction responses contain `status: "completed"` and `data`. HTTP `202` includes an owned public `jobId`. Poll `queued` and `processing` with a bounded delay; stop on `completed`, `failed` or `expired`. Once completed, read the result. Do not create a second extraction just because the local client stopped waiting.

The product cache lookup uses optional `marketplace`, comma-separated `include` and `renderMode` query parameters. A cache miss does not schedule extraction. Source media URLs can expire independently of the cached record.

Failures and completed idempotent replays cost zero credits. Keep the original operation key when retrying a lost response. Insufficient credits returns HTTP `402`; throttling returns `429`. Preserve error codes, request IDs, media categories, warnings and source retrieval time.

Canonical documentation: https://amzdownloader.com/docs. Publishing these skill files does not by itself establish remote service availability.
