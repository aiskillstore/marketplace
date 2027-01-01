# Spring Boot — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `spring.jpa.open-in-view=false`, `server.shutdown=graceful`, and `spring.mvc.problemdetails.enabled=true` are set explicitly in config.
- [ ] All services and controllers use `private final` constructor injection with zero `@Autowired` field injection.
- [ ] Outbound HTTP gateway calls execute outside `@Transactional` scopes via `TransactionTemplate` so JDBC pool connections never stall.
- [ ] Controller inputs and outputs use validated immutable `record` DTOs rather than exposing managed JPA `@Entity` objects.
- [ ] Actuator exposure is restricted to `health,info,prometheus` with liveness/readiness probes enabled and sensitive endpoints disabled.

## 2. Runtime & Reliability Verification

- [ ] `@WebMvcTest` confirms validation and domain errors serialize as `application/problem+json` with zero stack-trace leakage.
- [ ] Slow payment gateway mocks verify HikariCP active connection counts stay flat during remote authorization latency.
- [ ] Sending `SIGTERM` drains in-flight Tomcat requests cleanly within `spring.lifecycle.timeout-per-shutdown-phase` before exit.
