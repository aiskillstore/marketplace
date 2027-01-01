# Spring Boot — Detailed Architecture Guide (Spring Boot 3.4 / Constructor Injection, @Transactional Boundaries & RFC 9457 ProblemDetail)

## 1. Constructor Injection, Tight @Transactional Scope & Hibernate Hygiene

- Inject all Spring beans via `private final` constructor parameters so dependencies are immutable, circular references fail fast at boot, and unit tests run without a Spring context.
- Keep `@Transactional` methods strictly confined to database operations; never call remote HTTP APIs, message brokers, or sleep timers while holding a JDBC transaction open.
- Set `spring.jpa.open-in-view=false` in `application.yml` and annotate read-only query services with `@Transactional(readOnly = true)` to avoid hidden lazy queries during JSON serialization.
- Never rely on internal `this.otherTransactionalMethod()` self-invocation because Spring AOP proxies only intercept external calls across bean boundaries.
- Bind typed configuration through `@ConfigurationProperties` Java `record` classes annotated with `@Validated` so missing production properties fail startup immediately.
- Use `TransactionTemplate` when a workflow requires pre-commit validation, an external HTTP call outside any transaction, and a narrow post-call persistence write.
- Configure HikariCP `maximum-pool-size`, `connection-timeout`, and explicit query timeouts aligned with PostgreSQL `max_connections`.

## 2. RFC 9457 ProblemDetail Contracts, Bean Validation & Actuator Hardening

- Enable `spring.mvc.problemdetails.enabled=true` and centralize domain exception translation in a `@RestControllerAdvice` returning RFC 9457 `ProblemDetail` payloads without leaking stack traces.
- Expose immutable Java `record` DTOs at `@RestController` boundaries with Jakarta Bean Validation annotations; never bind JPA `@Entity` classes directly to HTTP payloads.
- Restrict management endpoints via `management.endpoints.web.exposure.include=health,info,prometheus` on an internal management port and enable Kubernetes liveness/readiness probes.
- Configure `server.shutdown=graceful` with `spring.lifecycle.timeout-per-shutdown-phase=25s` so in-flight HTTP requests drain before Tomcat/Undertow stops.
- Register `@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)` for domain events so outbox publishers never emit messages for rolled-back rows.
- Verify `@WebMvcTest` controller slices and `@DataJpaTest` repository slices alongside Testcontainers integration tests for real PostgreSQL locking behavior.
- Configure `RestClient` with explicit connect and read timeouts (`SimpleClientHttpRequestFactory` or Apache HttpClient5) rather than relying on infinite defaults.
