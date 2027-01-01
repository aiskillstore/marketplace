# .NET — Detailed Architecture Guide (.NET 9 / ASP.NET Core Minimal APIs, ValidateOnStart IOptions, IHttpClientFactory & TypedResults)

## 1. Fail-Fast Configuration, DI Lifetime Safety & Resilient HttpClient Pools

- Bind every strongly typed configuration class via `AddOptions<T>().BindConfiguration(...).ValidateDataAnnotations().ValidateOnStart()` so malformed config aborts boot immediately.
- Always allocate outbound HTTP clients through `AddHttpClient<TInterface, TImpl>()` paired with `AddStandardResilienceHandler()`; never instantiate `new HttpClient()` per request.
- Keep DI service lifetimes strictly acyclic (`Transient`/`Scoped` never injected into `Singleton`) and enforce `ValidateScopes = true` + `ValidateOnBuild = true` in non-production and CI builds.
- Pass `CancellationToken` through every Minimal API endpoint, EF Core query, and `HttpClient` call so client disconnects abort downstream work immediately.
- Avoid configuring `IOptionsMonitor` callbacks that perform blocking I/O on reload; snapshot immutable validated config records instead.
- Tune Kestrel `Limits.MaxRequestBodySize`, `KeepAliveTimeout`, and `RequestHeadersTimeout` explicitly to defend against slowloris and memory exhaustion.
- Wire OpenTelemetry (`AddOpenTelemetry().WithTracing().WithMetrics()`) with OTLP export so ASP.NET Core requests and HttpClient calls share W3C traceparent context.

## 2. TypedResults Minimal APIs, ProblemDetails & Dual Health Check Probes

- Return explicit `Results<Ok<T>, NotFound, ValidationProblem>` union types via `TypedResults` so OpenAPI metadata and HTTP status codes stay verified at compile time.
- Register `builder.Services.AddProblemDetails()` alongside `app.UseExceptionHandler()` and `app.UseStatusCodePages()` so unhandled faults emit uniform `application/problem+json`.
- Map `/health/live` with `Predicate = _ => false` (process responsiveness only) and `/health/ready` filtered by `"ready"` dependency tags so transient downstream blips never trigger crash loops.
- Prefer `System.Text.Json` source-generated `JsonSerializerContext` for hot-path payloads to eliminate reflection startup latency and enable Native AOT trimming.
- Use `RouteGroupBuilder` (`app.MapGroup("/v1/payments")`) with shared authorization policies, rate limiters (`RequireRateLimiting`), and endpoint filters.
- Pin `global.json` SDK versions and treat nullable + analyzer warnings as errors (`<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`) in `Directory.Build.props`.
- Validate end-to-end Minimal API contracts with `WebApplicationFactory<Program>` integration tests against real middleware pipelines.
