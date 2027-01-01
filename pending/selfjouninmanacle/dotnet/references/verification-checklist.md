# .NET — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] All configuration options bind with `ValidateDataAnnotations().ValidateOnStart()` so missing settings fail startup immediately.
- [ ] Every external HTTP integration uses typed `AddHttpClient<TInterface, TImpl>()` with `AddStandardResilienceHandler()` and explicit timeouts.
- [ ] `AddProblemDetails()` and `UseExceptionHandler()` are registered so unhandled exceptions return RFC 9457 JSON without stack traces.
- [ ] Minimal API endpoints accept `CancellationToken` and return strongly typed `Results<...>` via `TypedResults`.
- [ ] Liveness (`/health/live`, zero dependency predicates) and readiness (`/health/ready`, `ready`-tagged checks) probes are mapped separately.

## 2. Runtime & Reliability Verification

- [ ] `dotnet build --warnaserror` and `WebApplicationFactory<Program>` integration tests pass with DI `ValidateScopes` and `ValidateOnBuild` enabled.
- [ ] Booting with an invalid or missing `PaymentGateway:BaseAddress` throws `OptionsValidationException` immediately on startup.
- [ ] Cancelling an in-flight client HTTP request cancels the underlying `IPaymentGateway` `HttpClient` task promptly.
