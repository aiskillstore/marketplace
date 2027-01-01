---
name: dotnet
description: "Production .NET 9 ASP.NET Core backend hosting covering fail-fast `ValidateOnStart` options, typed `IHttpClientFactory` resilience pipelines, `TypedResults` minimal APIs, and health probes."
license: MIT
metadata:
  category: ".NET Backend Platform"
  version: "2.4.0"
---

# .NET

Production .NET 9 ASP.NET Core backend hosting covering fail-fast `ValidateOnStart` options, typed `IHttpClientFactory` resilience pipelines, `TypedResults` minimal APIs, and health probes.

## When to Use

Apply this skill when working on tasks involving:

- Configuring .NET 9 ASP.NET Core dependency injection with fail-fast `ValidateDataAnnotations().ValidateOnStart()` options
- Registering typed `IHttpClientFactory` clients with `AddStandardResilienceHandler()` to prevent socket exhaustion
- Building AOT-friendly Minimal API endpoints returning strongly typed `Results<Ok<T>, ValidationProblem>` via `TypedResults`
- Enabling RFC 9457 `AddProblemDetails()` + `UseExceptionHandler()` middleware across ASP.NET Core services
- Separating `/health/live` and `/health/ready` health checks with explicit tags and `CancellationToken` propagation
- Preventing captive-dependency bugs (Scoped services injected into Singletons) via `ValidateScopes` in DI containers

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-dotnet.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/dotnet/scripts/check-dotnet.mjs --json || node .claude/skills/dotnet/scripts/check-dotnet.mjs --json || node .cursor/skills/dotnet/scripts/check-dotnet.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/dotnet/scripts/check-dotnet.mjs`, `.claude/skills/dotnet/scripts/check-dotnet.mjs`, or `.cursor/skills/dotnet/scripts/check-dotnet.mjs`.)*

## Architecture & Implementation Rules

### 1. Fail-Fast Configuration, DI Lifetime Safety & Resilient HttpClient Pools
- Bind every strongly typed configuration class via `AddOptions<T>().BindConfiguration(...).ValidateDataAnnotations().ValidateOnStart()` so malformed config aborts boot immediately.
- Always allocate outbound HTTP clients through `AddHttpClient<TInterface, TImpl>()` paired with `AddStandardResilienceHandler()`; never instantiate `new HttpClient()` per request.
- Keep DI service lifetimes strictly acyclic (`Transient`/`Scoped` never injected into `Singleton`) and enforce `ValidateScopes = true` + `ValidateOnBuild = true` in non-production and CI builds.
- Pass `CancellationToken` through every Minimal API endpoint, EF Core query, and `HttpClient` call so client disconnects abort downstream work immediately.

### 2. TypedResults Minimal APIs, ProblemDetails & Dual Health Check Probes
- Return explicit `Results<Ok<T>, NotFound, ValidationProblem>` union types via `TypedResults` so OpenAPI metadata and HTTP status codes stay verified at compile time.
- Register `builder.Services.AddProblemDetails()` alongside `app.UseExceptionHandler()` and `app.UseStatusCodePages()` so unhandled faults emit uniform `application/problem+json`.
- Map `/health/live` with `Predicate = _ => false` (process responsiveness only) and `/health/ready` filtered by `"ready"` dependency tags so transient downstream blips never trigger crash loops.
- Prefer `System.Text.Json` source-generated `JsonSerializerContext` for hot-path payloads to eliminate reflection startup latency and enable Native AOT trimming.

### 3. Reference Pattern (`src/Orders.Api/Hosting/ServiceRegistration.cs`)

```csharp
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.Extensions.Options;

namespace Orders.Api.Hosting;

public sealed class PaymentGatewayOptions
{
    public const string SectionName = "PaymentGateway";

    [Required, Url]
    public required string BaseAddress { get; init; }

    [Range(1, 30)]
    public int TimeoutSeconds { get; init; } = 5;
}

public sealed record ChargeStatusResponse(string ChargeId, string State);

public interface IPaymentGateway
{
    Task<ChargeStatusResponse?> GetChargeAsync(string chargeId, CancellationToken ct);
}

public sealed class PaymentGatewayClient(HttpClient http) : IPaymentGateway
{
    public Task<ChargeStatusResponse?> GetChargeAsync(string chargeId, CancellationToken ct) =>
        http.GetFromJsonAsync<ChargeStatusResponse>($"/v1/charges/{Uri.EscapeDataString(chargeId)}", ct);
}

public static class ServiceRegistration
{
    public static WebApplicationBuilder AddOrderPlatform(this WebApplicationBuilder builder)
    {
        builder.Services.AddProblemDetails();
        builder.Services.AddHealthChecks();
        builder.Services
            .AddOptions<PaymentGatewayOptions>()
            .BindConfiguration(PaymentGatewayOptions.SectionName)
            .ValidateDataAnnotations()
            .ValidateOnStart();

        builder.Services
            .AddHttpClient<IPaymentGateway, PaymentGatewayClient>((sp, client) =>
            {
                var opts = sp.GetRequiredService<IOptions<PaymentGatewayOptions>>().Value;
                client.BaseAddress = new Uri(opts.BaseAddress);
                client.Timeout = TimeSpan.FromSeconds(opts.TimeoutSeconds);
            })
            .AddStandardResilienceHandler();
        return builder;
    }

    public static void MapOrderEndpoints(this WebApplication app)
    {
        app.UseExceptionHandler();
        app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false });
        app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = check => check.Tags.Contains("ready") });
        app.MapGet("/v1/charges/{chargeId}", async Task<Results<Ok<ChargeStatusResponse>, NotFound>> (
            string chargeId, IPaymentGateway gateway, CancellationToken ct) =>
            await gateway.GetChargeAsync(chargeId, ct) is { } charge
                ? TypedResults.Ok(charge)
                : TypedResults.NotFound());
    }
}
```

## .NET Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing .NET modules, use the bundled read-only workspace inspector to inspect `Directory.Build.props`, `global.json`, `appsettings.json`, target `*.cs` files, and .NET architectural gates (`validateOnStartOptionsAndProblemDetails`, `typedHttpClientWithStandardResilience`, `separatedHealthProbesAndTypedResults`, `noNewHttpClientPerRequestInDotnetHygiene`) before modifying files:

```console
node .agents/skills/dotnet/scripts/check-dotnet.mjs --json
```

*(If loaded from `.cursor/skills/dotnet` or `.claude/skills/dotnet`, run the corresponding `scripts/check-dotnet.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`dotnet9ProjectConfigReady`, `targetFilesFound`, `validateOnStartOptionsAndProblemDetails`, `typedHttpClientWithStandardResilience`, `separatedHealthProbesAndTypedResults`, `noNewHttpClientPerRequestInDotnetHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `dotnet9ProjectConfigReady`, `targetFilesFound`, `validateOnStartOptionsAndProblemDetails`, `typedHttpClientWithStandardResilience`, `separatedHealthProbesAndTypedResults`, or `noNewHttpClientPerRequestInDotnetHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved .NET manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect `Directory.Build.props`, `Program.cs` service registrations, DI lifetimes, and `appsettings.json` bindings before modifying ASP.NET Core endpoints. Run `node .agents/skills/dotnet/scripts/check-dotnet.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/dotnet/scripts/check-dotnet.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
