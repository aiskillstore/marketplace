---
name: spring-boot
description: "Production Spring Boot 3.4 engineering covering constructor-only dependency injection, tight `@Transactional` boundaries free of remote I/O, RFC 9457 `ProblemDetail` advice, and Bean Validation."
license: MIT
metadata:
  category: "JVM Backend Frameworks"
  version: "2.4.0"
---

# Spring Boot

Production Spring Boot 3.4 engineering covering constructor-only dependency injection, tight `@Transactional` boundaries free of remote I/O, RFC 9457 `ProblemDetail` advice, and Bean Validation.

## When to Use

Apply this skill when working on tasks involving:

- Designing Spring Boot 3.4 layered services with immutable constructor injection instead of `@Autowired` field injection
- Scoping `@Transactional` boundaries cleanly to prevent holding JDBC connections open across outbound HTTP calls
- Returning standardized RFC 9457 `ProblemDetail` error payloads via `@RestControllerAdvice` exception handlers
- Enforcing strict Jakarta Bean Validation (`@Valid`, `@NotBlank`, `@Positive`) on immutable request `record` DTOs
- Hardening Spring Boot Actuator endpoints (`/actuator/health/liveness`, `/readiness`) and `spring.jpa.open-in-view=false`
- Preventing N+1 Hibernate lazy-loading traps and `@Transactional` self-invocation proxy bypass bugs

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-spring-boot.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/spring-boot/scripts/check-spring-boot.mjs --json || node .claude/skills/spring-boot/scripts/check-spring-boot.mjs --json || node .cursor/skills/spring-boot/scripts/check-spring-boot.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/spring-boot/scripts/check-spring-boot.mjs`, `.claude/skills/spring-boot/scripts/check-spring-boot.mjs`, or `.cursor/skills/spring-boot/scripts/check-spring-boot.mjs`.)*

## Architecture & Implementation Rules

### 1. Constructor Injection, Tight @Transactional Scope & Hibernate Hygiene
- Inject all Spring beans via `private final` constructor parameters so dependencies are immutable, circular references fail fast at boot, and unit tests run without a Spring context.
- Keep `@Transactional` methods strictly confined to database operations; never call remote HTTP APIs, message brokers, or sleep timers while holding a JDBC transaction open.
- Set `spring.jpa.open-in-view=false` in `application.yml` and annotate read-only query services with `@Transactional(readOnly = true)` to avoid hidden lazy queries during JSON serialization.
- Never rely on internal `this.otherTransactionalMethod()` self-invocation because Spring AOP proxies only intercept external calls across bean boundaries.

### 2. RFC 9457 ProblemDetail Contracts, Bean Validation & Actuator Hardening
- Enable `spring.mvc.problemdetails.enabled=true` and centralize domain exception translation in a `@RestControllerAdvice` returning RFC 9457 `ProblemDetail` payloads without leaking stack traces.
- Expose immutable Java `record` DTOs at `@RestController` boundaries with Jakarta Bean Validation annotations; never bind JPA `@Entity` classes directly to HTTP payloads.
- Restrict management endpoints via `management.endpoints.web.exposure.include=health,info,prometheus` on an internal management port and enable Kubernetes liveness/readiness probes.
- Configure `server.shutdown=graceful` with `spring.lifecycle.timeout-per-shutdown-phase=25s` so in-flight HTTP requests drain before Tomcat/Undertow stops.

### 3. Reference Pattern (`src/main/java/com/acme/orders/OrderCheckoutService.java`)

```java
package com.acme.orders;

import java.net.URI;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

@Service
public class OrderCheckoutService {
    public record CheckoutCommand(String orderId, long amountMinor, String currency) {}
    public record CheckoutReceipt(String orderId, String authCode) {}

    public interface OrderRepository {
        boolean existsById(String orderId);
        void markAuthorized(String orderId, String authCode);
    }

    public interface PaymentClient {
        String authorize(String orderId, long amountMinor, String currency);
    }

    private final OrderRepository repository;
    private final PaymentClient paymentClient;
    private final TransactionTemplate txTemplate;

    public OrderCheckoutService(OrderRepository repository, PaymentClient paymentClient, TransactionTemplate txTemplate) {
        this.repository = repository;
        this.paymentClient = paymentClient;
        this.txTemplate = txTemplate;
    }

    @Transactional(readOnly = true)
    public boolean orderExists(String orderId) {
        return repository.existsById(orderId);
    }

    public CheckoutReceipt checkout(CheckoutCommand cmd) {
        if (cmd.amountMinor() <= 0 || !orderExists(cmd.orderId())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Invalid order state");
        }
        String authCode = paymentClient.authorize(cmd.orderId(), cmd.amountMinor(), cmd.currency());
        txTemplate.executeWithoutResult(status -> repository.markAuthorized(cmd.orderId(), authCode));
        return new CheckoutReceipt(cmd.orderId(), authCode);
    }
}

@RestControllerAdvice
class ApiExceptionAdvice {
    @ExceptionHandler(ResponseStatusException.class)
    ProblemDetail handleStatus(ResponseStatusException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(ex.getStatusCode(), ex.getReason());
        pd.setTitle("Request rejected");
        pd.setType(URI.create("urn:problem:request-rejected"));
        pd.setProperty("traceId", UUID.randomUUID().toString());
        return pd;
    }
}
```

## Spring Boot Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Spring Boot modules, use the bundled read-only workspace inspector to inspect `pom.xml`, `build.gradle.kts`, `src/main/resources/application.yml`, target `*.java` files, and Spring Boot architectural gates (`constructorInjectionAndRecordDtos`, `readOnlyTransactionalAndTransactionTemplate`, `rfc9457ProblemDetailControllerAdvice`, `noFieldAutowiredInjectionInSpringBootHygiene`) before modifying files:

```console
node .agents/skills/spring-boot/scripts/check-spring-boot.mjs --json
```

*(If loaded from `.cursor/skills/spring-boot` or `.claude/skills/spring-boot`, run the corresponding `scripts/check-spring-boot.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`springBootConfigReady`, `targetFilesFound`, `constructorInjectionAndRecordDtos`, `readOnlyTransactionalAndTransactionTemplate`, `rfc9457ProblemDetailControllerAdvice`, `noFieldAutowiredInjectionInSpringBootHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `springBootConfigReady`, `targetFilesFound`, `constructorInjectionAndRecordDtos`, `readOnlyTransactionalAndTransactionTemplate`, `rfc9457ProblemDetailControllerAdvice`, or `noFieldAutowiredInjectionInSpringBootHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Spring Boot manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect `application.yml` (`open-in-view`, `server.shutdown`, HikariCP limits, Actuator exposure) and Spring bean transaction boundaries before editing controllers or services. Run `node .agents/skills/spring-boot/scripts/check-spring-boot.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/spring-boot/scripts/check-spring-boot.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
