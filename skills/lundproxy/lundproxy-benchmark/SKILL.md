---
name: lundproxy-benchmark
description: "Measure or interpret LundProxy sequential latency samples, median and p95, or a small authorized file transfer. Use for proxy performance checks, not a throughput guarantee, stress test or concurrency test."
---

# Measure a short sample

Interpret supplied results first. Run a probe only when the user requests it on their configured proxy. Check the requested scope: these are **sequential** connections, not a test of simultaneous tunnels. Do not multiply calls to simulate load, change the target or bypass offline settings.

Choose the available LundProxy MCP tool `benchmark` or the CLI, not both:

| Measurement | MCP arguments | Equivalent CLI |
| --- | --- | --- |
| Three connections to ipify | `{"samples":3,"timeout":10000}` | `lundproxy benchmark --samples 3 --timeout 10000 --json` |
| One authorized file | `{"samples":1,"download":true}` | `lundproxy benchmark --samples 1 --download --json` |

- Use 1–5 samples per run and a deadline of 250–60000 ms per probe. Latency checks use the proxy and can reveal the exit IP. Never include a proxy URL, password or file URL in inputs.
- Only use download mode on explicit request with an operator-approved, already configured `LUNDPROXY_BENCHMARK_URL`. Start with one transfer. Require a direct HTTPS file, nonempty, non-HTML, uncompressed, at most 10 MiB and with an accurate Content-Length. No redirects. If missing, describe the requirements and stop.
- If the live tool is unavailable, state what is missing. Do not retry failed samples. A 407, cancellation or file validation error can end the run early.

Report `requested`, `attempted` and `succeeded` separately, then `p50Ms` and `p95Ms` for successful probes only. Inspect `results` for failures even if some probes passed. If no probe succeeded, report the error instead of zero latency. Avoid treating p95 from a few samples as a service guarantee.

For a file sample, report `meanMbps`, byte count and elapsed time. Setup time is included. This is not a measurement of sustained bandwidth or maximum worker count.
