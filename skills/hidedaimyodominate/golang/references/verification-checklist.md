# Go (Golang) — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `http.Server` configures explicit `ReadHeaderTimeout`, `ReadTimeout`, `WriteTimeout`, and `IdleTimeout` instead of `http.ListenAndServe`.
- [ ] Request body decoding wraps `r.Body` in `http.MaxBytesReader` and enforces bounded batch slice lengths before launching workers.
- [ ] Parallel fanout uses `errgroup.WithContext` with `g.SetLimit(n)` and a derived `context.WithTimeout` plus `defer cancel()`.
- [ ] Errors wrap cause context via `fmt.Errorf("...: %w", err)` and branch with `errors.Is`/`errors.As` instead of string matching.
- [ ] Structured telemetry uses `log/slog` with context-aware methods (`WarnContext`/`InfoContext`) and typed attributes.

## 2. Runtime & Reliability Verification

- [ ] `go test -race -count=1 ./...` and `go vet ./...` pass with zero data races, shadowed errors, or leaked goroutines.
- [ ] Simulating an upstream stall beyond `callTimeout` returns HTTP `504` promptly and cancels sibling `errgroup` workers.
- [ ] Sending `SIGTERM` triggers `srv.Shutdown(drainCtx)` and finishes active responses cleanly within the configured grace period.
