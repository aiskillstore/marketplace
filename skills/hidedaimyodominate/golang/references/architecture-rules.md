# Go (Golang) — Detailed Architecture Guide (Go 1.23+ / net/http, context.Context, errgroup Bounded Concurrency & slog)

## 1. Context Deadlines, Bounded errgroup Fanout & Zero Goroutine Leaks

- Pass `ctx context.Context` as the first parameter of every I/O function and derive per-call deadlines with `context.WithTimeout` paired immediately with `defer cancel()`.
- Bound parallel fanout goroutines with `errgroup.WithContext(ctx)` and `g.SetLimit(n)` so burst traffic cannot spawn tens of thousands of concurrent RPCs.
- Never fire background goroutines without an explicit ownership lifecycle and cancellation channel; always verify `ctx.Err()` before starting expensive work.
- Configure explicit `http.Server` timeouts (`ReadHeaderTimeout`, `ReadTimeout`, `WriteTimeout`, `IdleTimeout`) and never use `http.ListenAndServe` or `http.DefaultClient` in production.
- Close and drain HTTP response bodies (`io.Copy(io.Discard, io.LimitReader(resp.Body, 4096)); resp.Body.Close()`) so persistent TCP connections return cleanly to `http.Transport`.
- Run `go test -race -count=1 ./...` in every CI pipeline and add goroutine-leak assertions (`goleak`) on concurrent packages.
- Handle `SIGTERM`/`SIGINT` via `signal.NotifyContext` and invoke `srv.Shutdown(drainCtx)` with a bounded deadline shorter than Kubernetes `terminationGracePeriodSeconds`.

## 2. Error Wrapping Semantics, Structured slog & Small Interfaces

- Wrap errors with actionable operation context via `fmt.Errorf("fetch balance %s: %w", id, err)` and inspect sentinel/typed failures exclusively through `errors.Is` and `errors.As`.
- Define narrow consumer-side interfaces (1-3 methods) where needed instead of exporting bloated producer-side service interfaces.
- Use `log/slog` with structured key-value attributes (`slog.String`, `slog.Int`, `slog.Duration`) and avoid `fmt.Sprintf` log formatting on hot paths.
- Preallocate slices with known lengths (`make([]T, len(in))`) so concurrent indexed writes avoid mutex contention and repeated reallocations.
- Differentiate `context.Canceled` (client disconnect) from `context.DeadlineExceeded` (backend timeout) in metrics and HTTP status mapping (`499`/`504`).
- Guard request body decoding with `http.MaxBytesReader(w, r.Body, limit)` and `dec.DisallowUnknownFields()` when strict JSON contracts are required.
- Run `go vet ./...`, `staticcheck`, and `govulncheck ./...` as mandatory build gates prior to container image publishing.
